import { useState } from 'react';
import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { CHARACTERS, STALE_DRAFT_MESSAGE, validateShotEdit, type ShotView } from '@studio/shared';
import { ApiError, patchShot } from '../../shared/api';
import { clearShotDraft, readShotDraft, useCommand, writeShotDraft } from '../../shared/lib';

type Props = { shot: ShotView; locked: boolean; refresh: () => Promise<void> };

// The fields start from the local draft, if any, and every change is mirrored to localStorage
// (ADR-004). Polls never touch them (ADR-002).
export function ShotEditor({ shot, locked, refresh }: Props) {
  const [initial] = useState(() => readShotDraft(shot.id));
  const [action, setAction] = useState(initial?.action ?? shot.action);
  const [lineText, setLineText] = useState(initial?.line?.text ?? shot.line?.text ?? '');
  const [stale, setStale] = useState(false);
  const { run, busy, error } = useCommand();

  const line = shot.line ? { speaker: shot.line.speaker, text: lineText } : null;
  const actionError = action.trim() === '' ? 'Action is required' : null;
  const lineIssues = validateShotEdit({ action, line }, shot);
  const lineError = lineIssues.length > 0 ? lineIssues.map((i) => i.message).join('; ') : null;
  const dirty = action !== shot.action || lineText !== (shot.line?.text ?? '');
  const baseVersion = () => readShotDraft(shot.id)?.baseVersion ?? shot.version;

  function change(next: { action: string; lineText: string }) {
    setAction(next.action);
    setLineText(next.lineText);
    const differs = next.action !== shot.action || next.lineText !== (shot.line?.text ?? '');
    if (!differs) return clearShotDraft(shot.id);
    const nextLine = shot.line ? { speaker: shot.line.speaker, text: next.lineText } : null;
    writeShotDraft(shot.id, { baseVersion: baseVersion(), action: next.action, line: nextLine });
  }
  function reset() {
    clearShotDraft(shot.id);
    setAction(shot.action);
    setLineText(shot.line?.text ?? '');
    setStale(false);
  }
  const speaker = CHARACTERS.find((c) => c.id === shot.line?.speaker)?.name ?? shot.line?.speaker;

  return (
    <Stack spacing={2}>
      <TextField
        id={`action-${shot.id}`}
        label="Action"
        multiline
        minRows={2}
        value={action}
        onChange={(e) => change({ action: e.target.value, lineText })}
        error={actionError !== null}
        helperText={actionError}
        slotProps={{ htmlInput: { readOnly: locked } }}
      />
      {line && (
        <TextField
          id={`line-${shot.id}`}
          label="Line"
          multiline
          minRows={2}
          value={lineText}
          onChange={(e) => change({ action, lineText: e.target.value })}
          error={lineError !== null}
          helperText={lineError ?? `Spoken by ${speaker}`}
          slotProps={{ htmlInput: { readOnly: locked } }}
        />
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
            <Button color="inherit" size="small" onClick={reset}>
              Discard draft
            </Button>
          }
        >
          {STALE_DRAFT_MESSAGE}
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      <Button
        variant="outlined"
        disabled={locked || busy || !dirty || actionError !== null || lineError !== null}
        onClick={() =>
          run(async () => {
            try {
              await patchShot(shot.id, { baseVersion: baseVersion(), action, line });
            } catch (e) {
              // The draft stays; Anya decides whether to discard it.
              if (e instanceof ApiError && e.status === 409 && e.message === STALE_DRAFT_MESSAGE)
                return setStale(true);
              throw e;
            }
            clearShotDraft(shot.id);
            await refresh();
          })
        }
      >
        Save changes
      </Button>
      {dirty && (
        <Button disabled={busy} onClick={reset}>
          Cancel
        </Button>
      )}
    </Stack>
  );
}
