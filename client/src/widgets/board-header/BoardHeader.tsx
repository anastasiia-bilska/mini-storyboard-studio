import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { BoardSnapshot } from '@studio/shared';
import { GenerateAll, RetryFailed } from '../../features/generate-takes';

type Props = { board: BoardSnapshot; refresh: () => Promise<void> };

export function BoardHeader({ board, refresh }: Props) {
  const { progress, counts, shots } = board;
  const percent = progress.total > 0 ? (progress.approved / progress.total) * 100 : 0;
  return (
    <Stack direction="row" spacing={3} sx={{ alignItems: 'center', py: 1 }}>
      <Box sx={{ width: 320 }}>
        <Typography variant="h6" component="p">
          {`${progress.approved} of ${progress.total} shots approved`}
        </Typography>
        <LinearProgress variant="determinate" value={percent} />
      </Box>
      <Typography color="text.secondary" sx={{ flexGrow: 1 }}>
        {`${counts.generating} generating · ${counts.queued} queued · ${counts.failed} failed`}
      </Typography>
      <RetryFailed shots={shots} refresh={refresh} />
      <GenerateAll shots={shots} refresh={refresh} />
    </Stack>
  );
}
