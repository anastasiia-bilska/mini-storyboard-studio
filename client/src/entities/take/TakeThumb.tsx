import { Box, Skeleton } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { pickViewingTake } from './pickViewingTake';

// Fixed 9:16 slot (ADR-008): approved take, else latest finished, else a placeholder tinted by status.
// No text inside: the row already says the status in words.
export function TakeThumb({ shot }: { shot: ShotView }) {
  const take = pickViewingTake(shot);
  const src = take?.status === 'done' ? take.imageUrl : null;

  return (
    <Box
      data-testid="thumb"
      data-status={shot.status}
      aria-hidden
      sx={{
        width: 36,
        aspectRatio: '9 / 16',
        flexShrink: 0,
        mr: 1.5,
        overflow: 'hidden',
        borderRadius: 0.5,
        bgcolor: shot.status === 'error' ? 'error.dark' : 'action.hover',
      }}
    >
      {!src && (shot.status === 'queued' || shot.status === 'generating') && (
        <Skeleton
          variant="rectangular"
          animation={shot.status === 'generating' ? 'wave' : 'pulse'}
          sx={{ width: '100%', height: '100%' }}
        />
      )}
      {src && (
        <Box
          component="img"
          src={src}
          alt=""
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      )}
    </Box>
  );
}
