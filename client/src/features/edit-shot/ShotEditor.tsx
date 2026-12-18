import { useState } from 'react';
import { Alert, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import {
  CHARACTERS,
  STALE_DRAFT_MESSAGE,
  countWords,
  maxWords,
  validateShotEdit,
  type ShotView,
} from '@studio/shared';
import { ApiError, patchShot } from '../../shared/api';
import { clearShotDraft, readShotDraft, useCommand, writeShotDraft } from '../../shared/lib';
import { Hint } from '../../shared/ui';

type Props = {
  shot: ShotView;
  locked: boolean;
  refresh: () => Promise<void>;
  // Leaves edit mode: after a save, or on Cancel (which also drops the draft).
  onClose?: () => void;
};

// The fields start from the local draft, if any, and every change is mirrored to localStorage
// (ADR-004). Polls never touch them (ADR-002).
export function ShotEditor({ shot, locked, refresh, onClose }: Props) {
  const [initial] = useState(() => readShotDraft(shot.id));
  const [action, setAction] = useState(initial?.action ?? shot.action);
  const start = initial ? initial.line : shot.line;
  // null = the shot has no dialogue; Anya can add a line or remove one.
  const [speakerId, setSpeakerId] = useState<string | null>(start?.speaker ?? null);
  const [lineText, setLineText] = useState(start?.text ?? '');
  const [stale, setStale] = useState(false);
  const { run, busy, error } = useCommand();

  const line = speakerId ? { speaker: speakerId, text: lineText } : null;
  const actionError = action.trim() === '' ? 'Action is required' : null;
  const lineIssues = validateShotEdit({ action, line }, shot);
  const lineError = lineIssues.length > 0 ? lineIssues.map((i) => i.message).join('; ') : null;
  const same = (a: string, l: typeof line) =>
    a === shot.action && JSON.stringify(l) === JSON.stringify(shot.line);
  const dirty = !same(action, line);
  const baseVersion = () => readShotDraft(shot.id)?.baseVersion ?? shot.version;

  function change(next: { action?: string; speakerId?: string | null; lineText?: string }) {
    const a = next.action ?? action;
    const sp = next.speakerId === undefined ? speakerId : next.speakerId;
    const t = next.lineText ?? lineText;
    setAction(a);
    setSpeakerId(sp);
    setLineText(t);
    const nextLine = sp ? { speaker: sp, text: t } : null;
    if (same(a, nextLine)) return clearShotDraft(shot.id);
    writeShotDraft(shot.id, { baseVersion: baseVersion(), action: a, line: nextLine });
  }
  function reset() {
    clearShotDraft(shot.id);
    setAction(shot.action);
    setSpeakerId(shot.line?.speaker ?? null);
    setLineText(shot.line?.text ?? '');
    setStale(false);
  }
  const nameOf = (id: string) => CHARACTERS.find((c) => c.id === id)?.name ?? id;

  return (
    <Stack spacing={2}>
      <TextField
        id={`action-${shot.id}`}
        label="Action"
        multiline
        minRows={2}
        value={action}
        onChange={(e) => change({ action: e.target.value })}
        error={actionError !== null}
        helperText={actionError}
        slotProps={{ htmlInput: { readOnly: locked } }}
      />
      {line ? (
        <>
          {/* The speaker comes from the shot's cast: the server checks the same rule. */}
          <TextField
            select
            id={`speaker-${shot.id}`}
            label="Speaker"
            value={line.speaker}
            onChange={(e) => change({ speakerId: e.target.value })}
            disabled={locked}
          >
            {shot.characters.map((id) => (
              <MenuItem key={id} value={id}>
                {nameOf(id)}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            id={`line-${shot.id}`}
            label="Line"
            multiline
            minRows={2}
            value={lineText}
            onChange={(e) => change({ lineText: e.target.value })}
            error={lineError !== null}
            helperText={
              lineError ??
              `${nameOf(line.speaker)} · ${countWords(lineText)} / ${maxWords(shot.duration)} words`
            }
            slotProps={{ htmlInput: { readOnly: locked } }}
          />
          <Hint title="The shot will have no dialogue">
            <Button
              size="small"
              disabled={locked}
              onClick={() => change({ speakerId: null, lineText: '' })}
              sx={{ alignSelf: 'flex-start' }}
            >
              Remove dialogue
            </Button>
          </Hint>
        </>
      ) : (
        <Hint
          title={
            shot.characters.length > 0
              ? 'Give one of the cast a line in this shot'
              : 'Nobody from the cast is in this shot'
          }
        >
          <Button
            size="small"
            disabled={locked || shot.characters.length === 0}
            onClick={() => change({ speakerId: shot.characters[0] })}
          >
            Add dialogue
          </Button>
        </Hint>
      )}
      {locked && (
        <Typography variant="caption" color="text.secondary">
          Editing is available after generation finishes
        </Typography>
      )}
      {stale && (
        <Alert
          severity="error"
          action={
            <Hint title="Drop your local changes and load the saved shot">
              <Button color="inherit" size="small" onClick={reset}>
                Discard draft
              </Button>
            </Hint>
          }
        >
          {STALE_DRAFT_MESSAGE}
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {/* Save first, then Cancel, as in the design (06-edit). */}
      <Stack direction="row" spacing={1}>
        <Hint
          title={
            locked
              ? 'Editing is available after generation finishes'
              : dirty
                ? 'Save the new text; the next takes use it'
                : 'Change the text to save it'
          }
        >
          <Button
            variant="contained"
            loading={busy}
            disabled={locked || busy || !dirty || actionError !== null || lineError !== null}
            onClick={() =>
              run(async () => {
                try {
                  await patchShot(shot.id, { baseVersion: baseVersion(), action, line });
                } catch (e) {
                  // The draft stays; Anya decides whether to discard it.
                  if (
                    e instanceof ApiError &&
                    e.status === 409 &&
                    e.message === STALE_DRAFT_MESSAGE
                  )
                    return setStale(true);
                  throw e;
                }
                clearShotDraft(shot.id);
                await refresh();
                onClose?.();
              })
            }
          >
            Save changes
          </Button>
        </Hint>
        {(dirty || onClose) && (
          <Hint title={dirty ? 'Drop your unsaved changes' : 'Back to the shot details'}>
            <Button
              disabled={busy}
              onClick={() => {
                reset();
                onClose?.();
              }}
            >
              Cancel
            </Button>
          </Hint>
        )}
      </Stack>
    </Stack>
  );
}
