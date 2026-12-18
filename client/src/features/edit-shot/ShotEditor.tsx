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
function saveHint(locked: boolean, dirty: boolean) {
  if (locked) return 'Editing is available after generation finishes';
  if (dirty) return 'Save the new text; the next takes use it';

  return 'Change the text to save it';
}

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

  const lineError =
    lineIssues.length > 0 ? lineIssues.map((issue) => issue.message).join('; ') : null;

  const same = (actionText: string, dialogueLine: typeof line) =>
    actionText === shot.action && JSON.stringify(dialogueLine) === JSON.stringify(shot.line);

  const dirty = !same(action, line);
  const baseVersion = () => readShotDraft(shot.id)?.baseVersion ?? shot.version;

  function change(next: { action?: string; speakerId?: string | null; lineText?: string }) {
    const nextAction = next.action ?? action;
    const nextSpeaker = next.speakerId === undefined ? speakerId : next.speakerId;
    const nextText = next.lineText ?? lineText;

    setAction(nextAction);
    setSpeakerId(nextSpeaker);
    setLineText(nextText);
    const nextLine = nextSpeaker ? { speaker: nextSpeaker, text: nextText } : null;

    if (same(nextAction, nextLine)) return clearShotDraft(shot.id);
    writeShotDraft(shot.id, { baseVersion: baseVersion(), action: nextAction, line: nextLine });
  }

  function reset() {
    clearShotDraft(shot.id);
    setAction(shot.action);
    setSpeakerId(shot.line?.speaker ?? null);
    setLineText(shot.line?.text ?? '');
    setStale(false);
  }

  const nameOf = (id: string) => CHARACTERS.find((character) => character.id === id)?.name ?? id;

  return (
    <Stack spacing={2}>
      <TextField
        id={`action-${shot.id}`}
        label="Action"
        multiline
        minRows={2}
        value={action}
        onChange={(event) => change({ action: event.target.value })}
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
            onChange={(event) => change({ speakerId: event.target.value })}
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
            onChange={(event) => change({ lineText: event.target.value })}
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
        <Hint title={saveHint(locked, dirty)}>
          <Button
            variant="contained"
            loading={busy}
            disabled={locked || busy || !dirty || actionError !== null || lineError !== null}
            onClick={() =>
              run(async () => {
                try {
                  await patchShot(shot.id, { baseVersion: baseVersion(), action, line });
                } catch (error) {
                  // The draft stays; Anya decides whether to discard it.
                  if (
                    error instanceof ApiError &&
                    error.status === 409 &&
                    error.message === STALE_DRAFT_MESSAGE
                  )
                    return setStale(true);
                  throw error;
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
