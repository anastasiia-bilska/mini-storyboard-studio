import { Alert, Button } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { generate } from '../../shared/api';
import { useCommand } from '../../shared/lib';

type Props = { shots: ShotView[]; refresh: () => Promise<void> };

export function GenerateAll({ shots, refresh }: Props) {
  const todo = shots.filter((s) => s.status === 'not_started');
  const { run, busy, error } = useCommand();
  return (
    <>
      <Button
        variant="outlined"
        sx={{ whiteSpace: 'nowrap' }}
        disabled={busy || todo.length === 0}
        onClick={() =>
          run(async () => {
            await generate(
              todo.map((s) => s.id),
              'all',
            );
            await refresh();
          })
        }
      >
        {`Generate all (${todo.length})`}
      </Button>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
