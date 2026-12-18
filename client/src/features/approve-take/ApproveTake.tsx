import { Alert, Button } from '@mui/material';
import type { ShotView } from '@studio/shared';
import type { TakeView } from '../../entities/take';
import { approveTake } from '../../shared/api';
import { useCommand } from '../../shared/lib';

type Props = { shot: ShotView; take: TakeView | null; refresh: () => Promise<void> };

export function ApproveTake({ shot, take, refresh }: Props) {
  const { run, busy, error } = useCommand();
  const approved = take !== null && shot.approvedTakeId === take.id;
  const canApprove = take !== null && take.status === 'done' && !take.beforeEdit && !approved;
  return (
    <>
      <Button
        variant="contained"
        fullWidth
        disabled={busy || !canApprove}
        onClick={() =>
          run(async () => {
            await approveTake(shot.id, take!.id);
            await refresh();
          })
        }
      >
        {approved ? 'Approved' : 'Approve'}
      </Button>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
