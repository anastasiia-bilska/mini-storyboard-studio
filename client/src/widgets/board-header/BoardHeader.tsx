import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { BoardSnapshot } from '@studio/shared';
import { GenerateAll, RetryFailed } from '../../features/generate-takes';
import { useDraftedShotIds } from '../../shared/lib';

type Props = { board: BoardSnapshot; refresh: () => Promise<void> };

export function BoardHeader({ board, refresh }: Props) {
  const { progress, counts } = board;
  // Bulk actions never touch a shot Anya has started editing (ADR-004).
  const drafted = useDraftedShotIds();
  const shots = board.shots.filter((s) => !drafted.has(s.id));
  const skipped = board.shots.filter(
    (s) => drafted.has(s.id) && (s.status === 'not_started' || s.status === 'error'),
  ).length;
  const percent = progress.total > 0 ? (progress.approved / progress.total) * 100 : 0;
  return (
    <Stack direction="row" spacing={3} sx={{ alignItems: 'center', py: 1 }}>
      <Box sx={{ width: 320 }}>
        <Typography variant="h6" component="p">
          {`${progress.approved} of ${progress.total} shots approved`}
        </Typography>
        <LinearProgress variant="determinate" value={percent} />
      </Box>
      <Box sx={{ flexGrow: 1 }}>
        <Typography color="text.secondary">
          {`${counts.generating} generating · ${counts.queued} queued · ${counts.failed} failed`}
        </Typography>
        {skipped > 0 && (
          <Typography variant="caption" color="text.secondary">
            {`${skipped} ${skipped === 1 ? 'shot' : 'shots'} with unsaved changes skipped`}
          </Typography>
        )}
      </Box>
      <RetryFailed shots={shots} refresh={refresh} />
      <GenerateAll shots={shots} refresh={refresh} />
    </Stack>
  );
}
