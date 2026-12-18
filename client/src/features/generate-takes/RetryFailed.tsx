import { Alert, Button } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { generate } from '../../shared/api';
import { useCommand } from '../../shared/lib';
import { Hint, RefreshIcon } from '../../shared/ui';

type Props = { shots: ShotView[]; refresh: () => Promise<void> };

export function RetryFailed({ shots, refresh }: Props) {
  const failed = shots.filter((shot) => shot.status === 'error');
  const { run, busy, error } = useCommand();

  return (
    <>
      <Hint title="Generate a new take for every shot whose latest take failed">
        <Button
          variant="outlined"
          sx={{ whiteSpace: 'nowrap' }}
          loading={busy}
          startIcon={<RefreshIcon />}
          disabled={busy || failed.length === 0}
          onClick={() =>
            run(async () => {
              await generate(
                failed.map((shot) => shot.id),
                'retry',
              );

              await refresh();
            })
          }
        >
          {`Retry failed (${failed.length})`}
        </Button>
      </Hint>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
