import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, Collapse, Slide } from '@mui/material';

// The stack of notifications at the top right, over the page: news never moves the board
// (ADR-002 / design 08), and several can be shown at once, newest at the bottom of the stack.
// While one is visible it covers the header buttons and the bell.
export function Toasts({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        position: 'fixed',
        top: 16,
        right: 16,
        // Under drawers and dialogs: the Activity panel and the scene preview are never covered.
        zIndex: (theme) => theme.zIndex.drawer - 1,
        width: 'min(400px, calc(100vw - 32px))',
        overflow: 'hidden',
        '& .MuiAlert-root': { boxShadow: 6 },
      }}
    >
      {children}
    </Box>
  );
}

type ToastProps = {
  // Called once the card has slid out; null = it cannot be closed (e.g. offline).
  onClose: (() => void) | null;
  // Closes by itself after this many ms.
  autoHide?: number;
  // Gets `close`, which slides the card out before onClose runs.
  children: (close: () => void) => ReactNode;
};

// Slides in from the side and out again; the cards below close the gap smoothly.
export function Toast({ onClose, autoHide, children }: ToastProps) {
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  // The parent passes a new onClose on every poll; the timer must not restart because of it.
  const closable = useRef(onClose !== null);

  useEffect(() => {
    if (!autoHide || !closable.current) return;
    const id = setTimeout(() => setOpen(false), autoHide);

    return () => clearTimeout(id);
  }, [autoHide]);

  return (
    <Collapse in={open} appear timeout={350} onExited={() => onClose?.()}>
      <Slide in={open} appear direction="left" timeout={{ enter: 450, exit: 350 }}>
        <Box sx={{ pb: 1 }}>
          {/* The alert's tinted background is see-through; a solid card under it keeps it readable. */}
          <Box sx={{ bgcolor: 'background.paper', borderRadius: 1 }}>{children(close)}</Box>
        </Box>
      </Slide>
    </Collapse>
  );
}
