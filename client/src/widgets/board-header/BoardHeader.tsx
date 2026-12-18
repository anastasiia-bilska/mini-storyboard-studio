import { Box, LinearProgress, Stack, Typography } from '@mui/material';
import type { BoardSnapshot } from '@studio/shared';
import { GenerateAll, RetryFailed } from '../../features/generate-takes';
import { useDraftedShotIds } from '../../shared/lib';
import { Hint } from '../../shared/ui';
import { SceneHistory } from './SceneHistory';

type Props = { board: BoardSnapshot; refresh: () => Promise<void> };

export function BoardHeader({ board, refresh }: Props) {
  const { progress, counts } = board;
  // Bulk actions never touch a shot Anya has started editing (ADR-004).
  const drafted = useDraftedShotIds();
  const shots = board.shots.filter((shot) => !drafted.has(shot.id));

  const skipped = board.shots.filter(
    (shot) => drafted.has(shot.id) && (shot.status === 'not_started' || shot.status === 'error'),
  ).length;

  const percent = progress.total > 0 ? (progress.approved / progress.total) * 100 : 0;

  return (
    <Stack
      direction="row"
      spacing={3}
      useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'wrap', py: 1 }}
    >
      <Box sx={{ flex: '0 1 320px', minWidth: 200 }}>
        <Typography variant="h6" component="p">
          {`${progress.approved} of ${progress.total} shots approved`}
        </Typography>
        <LinearProgress variant="determinate" value={percent} />
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        {/* Counts shots by their latest take (ADR-027). */}
        <Hint title="Shots, by their latest take. A take that failed before a good one stays red in that shot's takes.">
          <Typography color="text.secondary">
            {`${counts.generating} generating · ${counts.queued} queued · ${counts.failed} failed`}
          </Typography>
        </Hint>
        {skipped > 0 && (
          <Typography variant="caption" color="text.secondary">
            {`${skipped} ${skipped === 1 ? 'shot' : 'shots'} with unsaved changes skipped`}
          </Typography>
        )}
      </Box>
      {board.scene && <SceneHistory scene={board.scene} />}
      <RetryFailed shots={shots} refresh={refresh} />
      <GenerateAll shots={shots} refresh={refresh} />
    </Stack>
  );
}
