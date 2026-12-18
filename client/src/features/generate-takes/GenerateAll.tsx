import { Alert, Button } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { generate } from '../../shared/api';
import { useCommand } from '../../shared/lib';
import { Hint, SparklesIcon } from '../../shared/ui';

type Props = { shots: ShotView[]; refresh: () => Promise<void> };

export function GenerateAll({ shots, refresh }: Props) {
  // An approved shot is finished, even when its take is from before an edit (ADR-031).
  const todo = shots.filter((shot) => shot.status === 'not_started' && !shot.approvedTakeId);
  const { run, busy, error } = useCommand();

  return (
    <>
      <Hint title="Generate a take for every shot that has none for its current text">
        <Button
          variant="outlined"
          sx={{ whiteSpace: 'nowrap' }}
          loading={busy}
          startIcon={<SparklesIcon />}
          disabled={busy || todo.length === 0}
          onClick={() =>
            run(async () => {
              await generate(
                todo.map((shot) => shot.id),
                'all',
              );

              await refresh();
            })
          }
        >
          {`Generate all (${todo.length})`}
        </Button>
      </Hint>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
