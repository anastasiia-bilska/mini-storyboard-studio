import type { SvgIconProps } from '@mui/material';
import type { ShotView } from '@studio/shared';
import {
  DoneIcon,
  FailedIcon,
  GeneratingIcon,
  NotStartedIcon,
  QueuedIcon,
  ReviewIcon,
} from '../../shared/ui';

// The row's status at a glance, as in the design; the row's text says it in words.
// `inherit` takes the colour of the surrounding text, e.g. inside a coloured chip.
export function ShotStatusIcon({ shot, inherit }: { shot: ShotView; inherit?: boolean }) {
  const props = (color: SvgIconProps['color']) =>
    ({ fontSize: 'small', 'aria-hidden': true, color: inherit ? 'inherit' : color }) as const;

  if (shot.approvedTakeId) return <DoneIcon {...props('success')} />;

  switch (shot.status) {
    case 'done':
      // Ready but not approved yet: waiting for Anya's review.
      return <ReviewIcon {...props('primary')} />;
    case 'error':
      return <FailedIcon {...props('error')} />;
    case 'generating':
      return <GeneratingIcon {...props('info')} />;
    case 'queued':
      return <QueuedIcon {...props('action')} />;
    case 'not_started':
      return <NotStartedIcon {...props('disabled')} />;
  }
}
