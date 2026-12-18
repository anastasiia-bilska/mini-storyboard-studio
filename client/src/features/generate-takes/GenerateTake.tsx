import { Alert, Button, Typography } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { isShotActive } from '../../entities/shot';
import { generate } from '../../shared/api';
import { useCommand, useDraftedShotIds } from '../../shared/lib';

type Props = { shot: ShotView; refresh: () => Promise<void> };

export function GenerateTake({ shot, refresh }: Props) {
  const { run, busy, error } = useCommand();
  const hasDraft = useDraftedShotIds().has(shot.id);
  return (
    <>
      <Button
        variant="outlined"
        fullWidth
        disabled={busy || isShotActive(shot) || hasDraft}
        onClick={() =>
          run(async () => {
            await generate([shot.id], 'one');
            await refresh();
          })
        }
      >
        Generate new take
      </Button>
      {hasDraft && (
        <Typography variant="caption" color="text.secondary">
          Save or discard changes first
        </Typography>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
