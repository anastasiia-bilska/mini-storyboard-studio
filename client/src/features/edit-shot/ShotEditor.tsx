import { useState } from 'react';
import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { CHARACTERS, validateShotEdit, type ShotView } from '@studio/shared';
import { patchShot } from '../../shared/api';
import { useCommand } from '../../shared/lib';

type Props = { shot: ShotView; locked: boolean; refresh: () => Promise<void> };

// ponytail: the draft lives in component state, so it is lost when another shot is selected;
// task 15 moves it to localStorage (ADR-004). Polls never touch it (ADR-002).
export function ShotEditor({ shot, locked, refresh }: Props) {
  const [action, setAction] = useState(shot.action);
  const [lineText, setLineText] = useState(shot.line?.text ?? '');
  const { run, busy, error } = useCommand();

  const line = shot.line ? { speaker: shot.line.speaker, text: lineText } : null;
  const actionError = action.trim() === '' ? 'Action is required' : null;
  const lineIssues = validateShotEdit({ action, line }, shot);
  const lineError = lineIssues.length > 0 ? lineIssues.map((i) => i.message).join('; ') : null;
  const dirty = action !== shot.action || lineText !== (shot.line?.text ?? '');
  const speaker = CHARACTERS.find((c) => c.id === shot.line?.speaker)?.name ?? shot.line?.speaker;

  return (
    <Stack spacing={2}>
      <TextField
        id={`action-${shot.id}`}
        label="Action"
        multiline
        minRows={2}
        value={action}
        onChange={(e) => setAction(e.target.value)}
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
          onChange={(e) => setLineText(e.target.value)}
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
      {error && <Alert severity="error">{error}</Alert>}
      <Button
        variant="outlined"
        disabled={locked || busy || !dirty || actionError !== null || lineError !== null}
        onClick={() =>
          run(async () => {
            await patchShot(shot.id, { baseVersion: shot.version, action, line });
            await refresh();
          })
        }
      >
        Save changes
      </Button>
    </Stack>
  );
}
