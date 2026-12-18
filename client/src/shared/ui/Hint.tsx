import type { ReactElement, ReactNode } from 'react';
import { Tooltip } from '@mui/material';

type Props = { title: ReactNode; block?: boolean; children: ReactElement };

// A short tooltip for a button. The span lets it show on a disabled button too (a disabled button
// gets no mouse events), so a greyed-out button can say why it is off.
export function Hint({ title, block, children }: Props) {
  return (
    <Tooltip title={title} describeChild>
      <span style={{ display: block ? 'block' : 'inline-block' }}>{children}</span>
    </Tooltip>
  );
}
