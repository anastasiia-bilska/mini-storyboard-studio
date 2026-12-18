import { Alert, Box, Button, CircularProgress, IconButton } from '@mui/material';
import type { ShotView } from '@studio/shared';
import type { TakeView } from '../../entities/take';
import { approveTake, removeApproval } from '../../shared/api';
import { useCommand } from '../../shared/lib';
import { CheckIcon, CloseIcon, Hint } from '../../shared/ui';

type Props = { shot: ShotView; take: TakeView | null; refresh: () => Promise<void> };

function approveHint(take: TakeView | null, approved: boolean) {
  if (approved) return 'This take is the final frame of the shot';
  if (!take) return 'Generate a take first';
  if (take.status !== 'done') return 'Only a finished take can be approved';

  if (take.beforeEdit) {
    return `Use this take, made for v${take.shotVersion} before the last edit, as the final frame`;
  }

  return 'Use this take as the final frame of the shot';
}

export function ApproveTake({ shot, take, refresh }: Props) {
  const { run, busy, error } = useCommand();
  const approved = take !== null && shot.approvedTakeId === take.id;
  const canApprove = take !== null && take.status === 'done' && !approved;

  const why = approveHint(take, approved);

  // Approve and Remove approval share one row, so approving never changes the panel's height.
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Hint block title={why}>
            <Button
              variant="contained"
              fullWidth
              sx={{ whiteSpace: 'nowrap' }}
              loading={busy && !approved}
              startIcon={<CheckIcon />}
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
          </Hint>
        </Box>
        {approved && (
          /* An icon next to Approve: the row stays one line between the shot arrows. */
          <Hint title="Remove approval: the shot goes back to review">
            <IconButton
              aria-label="Remove approval"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await removeApproval(shot.id);
                  await refresh();
                })
              }
            >
              {busy && approved ? <CircularProgress size={20} /> : <CloseIcon />}
            </IconButton>
          </Hint>
        )}
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
}
