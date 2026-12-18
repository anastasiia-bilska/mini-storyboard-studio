import Fastify from 'fastify';
import { z } from 'zod';
import type { Attempt } from '@studio/shared';
import {
  approve,
  editShot,
  getSnapshot,
  hasActiveTake,
  removeApproval,
  renameScene,
  reorderShots,
  shotStatus,
  type Result,
} from './board';
import type { Db } from './db';
import type { LlmClient } from './llm/gemini';
import { PROMPT_VERSION } from './llm/prompt';
import { splitScene } from './split';

const SceneBody = z.object({
  text: z.string().trim().min(1, 'Scene text is empty').max(20_000, 'Scene text is too long'),
});

const GenerateBody = z.object({
  shotIds: z.array(z.string()).max(100),
  mode: z.enum(['all', 'one', 'retry']),
});

const EditBody = z.object({
  baseVersion: z.int(),
  action: z.string().max(2_000),
  // Not the model's schema: an empty line gets the readable message from validateShotEdit.
  line: z.object({ speaker: z.string(), text: z.string().max(500) }).nullable(),
});

const ApproveBody = z.object({ takeId: z.string() });
const RenameBody = z.object({ title: z.string().trim().max(80, 'Scene name is too long') });
const OrderBody = z.object({ shotIds: z.array(z.string()).max(100) });
// A repeated `?scene=` arrives as an array; it is a 400, not a SQLite error.
const BoardQuery = z.object({ scene: z.string().optional() });

// One split at a time: a double click or a second tab must not pay for the same tokens twice.
const SPLIT_BUSY = { message: 'A scene is still being split — wait for it' };

const NO_API_KEY = {
  code: 'NO_API_KEY',
  message: 'Add GEMINI_API_KEY to .env and restart the server',
};

export function buildApp(deps: {
  db: Db;
  llm: LlmClient | null;
  /** Stored with every split for stats (ADR-033). */
  model: string;
  generation: { enqueue(takeId: string): void };
  now?: () => number;
}) {
  const { db, llm, generation } = deps;
  const now = deps.now ?? Date.now;
  const app = Fastify();

  // Fastify's own 4xx (bad JSON, wrong content type) keep their message; a 5xx never shows internals.
  app.setErrorHandler((err: { statusCode?: number; message: string }, _req, res) => {
    if (err.statusCode && err.statusCode < 500)
      return res.code(err.statusCode).send({ message: err.message });
    console.error('request failed', err);

    return res.code(500).send({ message: 'Something went wrong on the server' });
  });

  const parse = <T>(schema: z.ZodType<T>, body: unknown): T | { error: string } => {
    const result = schema.safeParse(body);

    return result.success
      ? result.data
      : { error: result.error.issues.map((issue) => issue.message).join('; ') };
  };

  const reply = (
    res: { code(status: number): { send(body: unknown): unknown } },
    result: Result,
  ) =>
    result.ok
      ? res.code(200).send({ ok: true })
      : res.code(result.code).send({ message: result.message });

  /** Runs in the background; progress and the outcome are written to the scene (polled by the board). */
  function runSplit(sceneId: string, sceneText: string, client: LlmClient) {
    let made: Attempt[] = [];

    const progress = (attempts: Attempt[], currentAttempt: number) => {
      made = attempts;
      db.setSplit(sceneId, { status: 'running', attempts, failure: null, currentAttempt });
    };

    progress([], 1);

    splitScene({ llm: client, now }, { sceneText, characters: db.listCharacters() }, progress)
      .then((result) => {
        if (!result.ok) {
          db.setSplit(sceneId, {
            status: 'failed',
            attempts: result.attempts,
            failure: result.failure,
            currentAttempt: result.attempts.length,
          });

          return;
        }

        db.tx(() => {
          db.insertShots(sceneId, result.shots);

          db.setSplit(sceneId, {
            status: 'done',
            attempts: result.attempts,
            failure: null,
            currentAttempt: result.attempts.length,
            dialogueCheck: result.dialogueCheck,
          });
        });
      })
      .catch((err) => {
        // Keep the attempts already paid for (ADR-019); internals go to the log, not to Anya.
        console.error('split failed', err);

        db.setSplit(sceneId, {
          status: 'failed',
          attempts: made,
          failure: 'Split failed unexpectedly — try again',
          currentAttempt: made.length,
        });
      });
  }

  app.get('/api/board', async (req, res) => {
    const query = parse(BoardQuery, req.query);

    if ('error' in query) return res.code(400).send({ message: query.error });

    return getSnapshot(db, query.scene ?? null, llm !== null);
  });

  app.post('/api/scenes', async (req, res) => {
    if (!llm) return res.code(503).send(NO_API_KEY);
    const body = parse(SceneBody, req.body);

    if ('error' in body) return res.code(400).send({ message: body.error });
    if (db.isSplitRunning()) return res.code(409).send(SPLIT_BUSY);

    const sceneId = db.createScene(body.text, now(), {
      model: deps.model,
      promptVersion: PROMPT_VERSION,
    });

    runSplit(sceneId, body.text, llm);

    return res.code(202).send({ sceneId });
  });

  app.post<{ Params: { id: string } }>('/api/scenes/:id/split', async (req, res) => {
    if (!llm) return res.code(503).send(NO_API_KEY);
    const scene = db.getScene(req.params.id);

    if (!scene) return res.code(404).send({ message: 'Scene not found' });
    if (scene.split.status !== 'failed')
      return res.code(409).send({ message: 'Only a failed split can be tried again' });
    if (db.isSplitRunning()) return res.code(409).send(SPLIT_BUSY);
    runSplit(scene.id, scene.text, llm);

    return res.code(202).send({ sceneId: scene.id });
  });

  app.post('/api/generate', async (req, res) => {
    const body = parse(GenerateBody, req.body);

    if ('error' in body) return res.code(400).send({ message: body.error });

    // Synchronous check-and-insert: a double click cannot queue a shot twice.
    const takeIds = db.tx(() =>
      body.shotIds.flatMap((shotId) => {
        const shot = db.getShot(shotId);

        if (!shot) return [];
        const takes = db.listTakes(shotId);

        if (hasActiveTake(takes)) return [];
        // "Generate all" skips shots that already have a take of the current version (ADR-027).
        // An approved shot is finished, even when its approved take is from before an edit (ADR-031).
        if (
          body.mode === 'all' &&
          (shot.approvedTakeId !== null || takes.some((take) => take.shotVersion === shot.version))
        )
          return [];
        // "Retry failed" takes only shots whose current take failed; an edited shot needs "Generate all".
        if (body.mode === 'retry' && shotStatus(takes, shot.version) !== 'error') return [];

        return [db.insertTake(shotId, shot.version, now()).id];
      }),
    );

    takeIds.forEach((id) => generation.enqueue(id));

    return { enqueued: takeIds.length };
  });

  app.patch<{ Params: { id: string } }>('/api/scenes/:id', async (req, res) => {
    const body = parse(RenameBody, req.body);

    if ('error' in body) return res.code(400).send({ message: body.error });

    return reply(res, renameScene(db, req.params.id, body.title));
  });

  app.put<{ Params: { id: string } }>('/api/scenes/:id/order', async (req, res) => {
    const body = parse(OrderBody, req.body);

    if ('error' in body) return res.code(400).send({ message: body.error });

    return reply(res, reorderShots(db, req.params.id, body.shotIds));
  });

  app.patch<{ Params: { id: string } }>('/api/shots/:id', async (req, res) => {
    const body = parse(EditBody, req.body);

    if ('error' in body) return res.code(400).send({ message: body.error });

    return reply(res, editShot(db, req.params.id, body));
  });

  app.post<{ Params: { id: string } }>('/api/shots/:id/approve', async (req, res) => {
    const body = parse(ApproveBody, req.body);

    if ('error' in body) return res.code(400).send({ message: body.error });

    return reply(res, approve(db, req.params.id, body.takeId));
  });

  app.delete<{ Params: { id: string } }>('/api/shots/:id/approve', async (req, res) =>
    reply(res, removeApproval(db, req.params.id)),
  );

  return app;
}
