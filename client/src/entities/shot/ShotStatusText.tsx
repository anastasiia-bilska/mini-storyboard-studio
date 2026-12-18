import { Typography } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { useNow } from '../../shared/lib';
import { shotStatusText } from './status';

export function ShotStatusText({ shot }: { shot: ShotView }) {
  const now = useNow(shot.status === 'generating');

  return (
    <Typography component="span" variant="body2" color="text.secondary">
      {shotStatusText(shot, now)}
    </Typography>
  );
}
