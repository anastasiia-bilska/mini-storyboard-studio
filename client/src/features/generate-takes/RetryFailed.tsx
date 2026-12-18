import { Alert, Button } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { generate } from '../../shared/api';
import { useCommand } from '../../shared/lib';

type Props = { shots: ShotView[]; refresh: () => Promise<void> };

export function RetryFailed({ shots, refresh }: Props) {
  const failed = shots.filter((s) => s.status === 'error');
  const { run, busy, error } = useCommand();
  return (
    <>
      <Button
        variant="outlined"
        sx={{ whiteSpace: 'nowrap' }}
        disabled={busy || failed.length === 0}
        onClick={() =>
          run(async () => {
            await generate(
              failed.map((s) => s.id),
              'retry',
            );
            await refresh();
          })
        }
      >
        {`Retry failed (${failed.length})`}
      </Button>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
