import { Alert, Button } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { isShotActive } from '../../entities/shot';
import { generate } from '../../shared/api';
import { useCommand, useDraftedShotIds } from '../../shared/lib';
import { Hint, SparklesIcon } from '../../shared/ui';

// first: the shot has an empty take for its new text; the button is the main action then.
type Props = { shot: ShotView; refresh: () => Promise<void>; first?: boolean };

function generateHint(hasDraft: boolean, active: boolean, first: boolean) {
  if (hasDraft) return 'Save or discard changes first';
  if (active) return 'Wait until the current take finishes';
  if (first) return 'Generate the frame for the new text';

  return 'Generate one more frame for this shot';
}

export function GenerateTake({ shot, refresh, first }: Props) {
  const { run, busy, error } = useCommand();
  const hasDraft = useDraftedShotIds().has(shot.id);

  return (
    <>
      <Hint block title={generateHint(hasDraft, isShotActive(shot), Boolean(first))}>
        <Button
          variant={first ? 'contained' : 'outlined'}
          fullWidth
          loading={busy}
          startIcon={<SparklesIcon />}
          disabled={busy || isShotActive(shot) || hasDraft}
          onClick={() =>
            run(async () => {
              await generate([shot.id], 'one');
              await refresh();
            })
          }
        >
          {first ? 'Generate' : 'Generate new take'}
        </Button>
      </Hint>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
