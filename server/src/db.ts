import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  CHARACTERS,
  type Attempt,
  type Character,
  type DialogueCheck,
  type LlmShot,
  type Shot,
  type SplitRecord,
  type Take,
  type TakeStatus,
} from '@studio/shared';

// The only module that touches SQLite (ADR-011).
const SCHEMA = `
CREATE TABLE IF NOT EXISTS characters (id TEXT PRIMARY KEY, name TEXT NOT NULL, look TEXT NOT NULL, outfit TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS scenes (
  id TEXT PRIMARY KEY, text TEXT NOT NULL, created_at INTEGER NOT NULL,
  split_status TEXT NOT NULL, attempts TEXT NOT NULL DEFAULT '[]', split_failure TEXT,
  current_attempt INTEGER NOT NULL DEFAULT 0, dialogue_check TEXT
);
CREATE TABLE IF NOT EXISTS shots (
  id TEXT PRIMARY KEY, scene_id TEXT NOT NULL REFERENCES scenes(id), n INTEGER NOT NULL,
  duration REAL NOT NULL, characters TEXT NOT NULL, extras TEXT NOT NULL, action TEXT NOT NULL, line TEXT,
  version INTEGER NOT NULL DEFAULT 1, approved_take_id TEXT,
  title TEXT, shot_type TEXT, setting TEXT
);
CREATE TABLE IF NOT EXISTS takes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, shot_id TEXT NOT NULL REFERENCES shots(id),
  shot_version INTEGER NOT NULL, status TEXT NOT NULL, image_url TEXT, error TEXT,
  queued_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER
);`;

type Row = Record<string, unknown>;
export type SplitSource = { model: string; promptVersion: string };
export type SplitOutcome = {
  status: 'done' | 'failed';
  failure: string | null;
  attempts: Attempt[];
  model: string | null;
  promptVersion: string | null;
  shots: number;
  editedShots: number;
};
export type TakePatch = Partial<
  Pick<Take, 'status' | 'imageUrl' | 'error' | 'startedAt' | 'finishedAt'>
>;

const toShot = (row: Row): Shot => ({
  id: row.id as string,
  sceneId: row.scene_id as string,
  n: row.n as number,
  duration: row.duration as number,
  characters: JSON.parse(row.characters as string),
  extras: JSON.parse(row.extras as string),
  action: row.action as string,
  line: row.line === null ? null : JSON.parse(row.line as string),
  version: row.version as number,
  approvedTakeId: (row.approved_take_id as string | null) ?? null,
  title: (row.title as string | null) ?? null,
  shotType: (row.shot_type as string | null) ?? null,
  setting: (row.setting as string | null) ?? null,
});

const toTake = (row: Row): Take => ({
  id: row.id as string,
  shotId: row.shot_id as string,
  shotVersion: row.shot_version as number,
  status: row.status as TakeStatus,
  imageUrl: (row.image_url as string | null) ?? null,
  error: (row.error as string | null) ?? null,
  queuedAt: row.queued_at as number,
  startedAt: (row.started_at as number | null) ?? null,
  finishedAt: (row.finished_at as number | null) ?? null,
  shotText: row.shot_text ? JSON.parse(row.shot_text as string) : null,
});

export function openDb(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  const sql = new DatabaseSync(path);

  sql.exec(SCHEMA);

  const seed = sql.prepare(
    'INSERT OR IGNORE INTO characters (id, name, look, outfit) VALUES (?, ?, ?, ?)',
  );

  for (const character of CHARACTERS)
    seed.run(character.id, character.name, character.look, character.outfit);

  // A name Anya gave the scene; null = derived from its text. Added later, so older files get it here.
  const addColumn = (table: string, column: string) => {
    const cols = (sql.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
      (column) => column.name,
    );

    if (!cols.includes(column)) sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT`);
  };

  addColumn('scenes', 'title');
  // The shot's text a take was made from, as JSON {action, line}; null on takes made before it was kept.
  addColumn('takes', 'shot_text');
  // Which model and prompt made the split, for stats (ADR-033); null on scenes split before it was kept.
  addColumn('scenes', 'model');
  addColumn('scenes', 'prompt_version');

  // Not re-entrant on purpose: a nested call would silently join the outer transaction.
  let open = false;

  const tx = <T>(fn: () => T): T => {
    if (open) throw new Error('Nested transaction');
    open = true;
    sql.exec('BEGIN');

    try {
      const result = fn();

      sql.exec('COMMIT');

      return result;
    } catch (err) {
      sql.exec('ROLLBACK');
      throw err;
    } finally {
      open = false;
    }
  };

  const db = {
    tx,

    createScene(text: string, now: number, source?: SplitSource): string {
      const id = randomUUID();

      sql
        .prepare(
          "INSERT INTO scenes (id, text, created_at, split_status, model, prompt_version) VALUES (?, ?, ?, 'running', ?, ?)",
        )
        .run(id, text, now, source?.model ?? null, source?.promptVersion ?? null);

      return id;
    },

    /** Every finished split with its model, prompt and how many of its shots were edited since (ADR-033). */
    listSplitOutcomes(): SplitOutcome[] {
      const rows = sql
        .prepare(
          `SELECT s.split_status AS status, s.split_failure AS failure, s.attempts, s.model,
             s.prompt_version AS promptVersion, COUNT(sh.id) AS shots,
             COUNT(CASE WHEN sh.version > 1 THEN 1 END) AS editedShots
           FROM scenes s LEFT JOIN shots sh ON sh.scene_id = s.id
           WHERE s.split_status != 'running'
           GROUP BY s.id ORDER BY s.created_at, s.rowid`,
        )
        .all();

      return rows.map((row) => ({
        status: row.status as SplitOutcome['status'],
        failure: (row.failure as string | null) ?? null,
        attempts: JSON.parse(row.attempts as string),
        model: (row.model as string | null) ?? null,
        promptVersion: (row.promptVersion as string | null) ?? null,
        shots: row.shots as number,
        editedShots: row.editedShots as number,
      }));
    },

    setSplit(sceneId: string, split: SplitRecord) {
      sql
        .prepare(
          'UPDATE scenes SET split_status = ?, attempts = ?, split_failure = ?, current_attempt = ?, dialogue_check = ? WHERE id = ?',
        )
        .run(
          split.status,
          JSON.stringify(split.attempts),
          split.failure,
          split.currentAttempt,
          split.dialogueCheck ?? null,
          sceneId,
        );
    },

    isSplitRunning(): boolean {
      return (
        sql.prepare("SELECT 1 FROM scenes WHERE split_status = 'running' LIMIT 1").get() !==
        undefined
      );
    },

    failRunningSplits(failure: string) {
      sql
        .prepare(
          "UPDATE scenes SET split_status = 'failed', split_failure = ? WHERE split_status = 'running'",
        )
        .run(failure);
    },

    getScene(id: string): { id: string; text: string; split: SplitRecord } | null {
      const row = sql.prepare('SELECT * FROM scenes WHERE id = ?').get(id);

      if (!row) return null;

      const split: SplitRecord = {
        status: row.split_status as SplitRecord['status'],
        attempts: JSON.parse(row.attempts as string),
        failure: (row.split_failure as string | null) ?? null,
        currentAttempt: row.current_attempt as number,
      };

      if (row.dialogue_check) split.dialogueCheck = row.dialogue_check as DialogueCheck;

      return { id: row.id as string, text: row.text as string, split };
    },

    listScenes(): {
      id: string;
      text: string;
      title: string | null;
      createdAt: number;
      shots: number;
      approved: number;
    }[] {
      return sql
        .prepare(
          `SELECT s.id, s.text, s.title, s.created_at AS createdAt, COUNT(sh.id) AS shots, COUNT(sh.approved_take_id) AS approved
           FROM scenes s LEFT JOIN shots sh ON sh.scene_id = s.id
           GROUP BY s.id ORDER BY s.created_at DESC, s.rowid DESC`,
        )
        .all() as {
        id: string;
        text: string;
        title: string | null;
        createdAt: number;
        shots: number;
        approved: number;
      }[];
    },

    insertShots(sceneId: string, shots: LlmShot[]) {
      const insert = sql.prepare(
        'INSERT INTO shots (id, scene_id, n, duration, characters, extras, action, line, title, shot_type, setting) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );

      // Numbered by position: the model's `n` can repeat or skip.
      // No transaction of its own: the caller wraps it in tx() together with the split status.
      shots.forEach((shot, index) => {
        insert.run(
          randomUUID(),
          sceneId,
          index + 1,
          shot.duration,
          JSON.stringify(shot.characters),
          JSON.stringify(shot.extras),
          shot.action,
          shot.line === null ? null : JSON.stringify(shot.line),
          shot.title?.trim() || null,
          shot.shot_type ?? null,
          shot.setting?.trim() || null,
        );
      });
    },

    listCharacters(): Character[] {
      return sql
        .prepare('SELECT id, name, look, outfit FROM characters ORDER BY rowid')
        .all() as Character[];
    },

    listShots(sceneId: string): Shot[] {
      return sql
        .prepare('SELECT * FROM shots WHERE scene_id = ? ORDER BY n')
        .all(sceneId)
        .map(toShot);
    },

    getShot(id: string): Shot | null {
      const row = sql.prepare('SELECT * FROM shots WHERE id = ?').get(id);

      return row ? toShot(row) : null;
    },

    /** Takes of one shot, oldest first (FIFO by seq). */
    listTakes(shotId: string): Take[] {
      return sql
        .prepare('SELECT * FROM takes WHERE shot_id = ? ORDER BY seq')
        .all(shotId)
        .map(toTake);
    },

    getTake(id: string): Take | null {
      const row = sql.prepare('SELECT * FROM takes WHERE id = ?').get(id);

      return row ? toTake(row) : null;
    },

    /** Takes of all scenes with this status, in queue order (seq). */
    listTakesByStatus(status: TakeStatus): Take[] {
      return sql
        .prepare('SELECT * FROM takes WHERE status = ? ORDER BY seq')
        .all(status)
        .map(toTake);
    },

    insertTake(shotId: string, shotVersion: number, now: number): Take {
      const id = randomUUID();

      sql
        // Keeps the shot's text with the take, so a take made before an edit still shows its own text.
        .prepare(
          `INSERT INTO takes (id, shot_id, shot_version, status, queued_at, shot_text)
           SELECT ?, ?, ?, 'queued', ?, json_object('action', action, 'line', json(line))
           FROM shots WHERE id = ?`,
        )
        .run(id, shotId, shotVersion, now, shotId);

      return toTake(sql.prepare('SELECT * FROM takes WHERE id = ?').get(id)!);
    },

    setTakeStatus(takeId: string, patch: TakePatch) {
      const cols = {
        status: 'status',
        imageUrl: 'image_url',
        error: 'error',
        startedAt: 'started_at',
        finishedAt: 'finished_at',
      } as const;

      const keys = Object.keys(patch) as (keyof TakePatch)[];

      if (keys.length === 0) return;

      sql
        .prepare(
          `UPDATE takes SET ${keys.map((key) => `${cols[key]} = ?`).join(', ')} WHERE id = ?`,
        )
        .run(...keys.map((key) => patch[key] ?? null), takeId);
    },

    updateShot(id: string, fields: { action: string; line: LlmShot['line']; version: number }) {
      sql
        .prepare(
          'UPDATE shots SET action = ?, line = ?, version = ?, approved_take_id = NULL WHERE id = ?',
        )
        .run(
          fields.action,
          fields.line === null ? null : JSON.stringify(fields.line),
          fields.version,
          id,
        );
    },

    renameScene(id: string, title: string | null) {
      sql.prepare('UPDATE scenes SET title = ? WHERE id = ?').run(title, id);
    },

    setShotNumber(id: string, position: number) {
      sql.prepare('UPDATE shots SET n = ? WHERE id = ?').run(position, id);
    },

    setApproval(shotId: string, takeId: string | null) {
      sql.prepare('UPDATE shots SET approved_take_id = ? WHERE id = ?').run(takeId, shotId);
    },

    close() {
      sql.close();
    },
  };

  return db;
}

export type Db = ReturnType<typeof openDb>;
