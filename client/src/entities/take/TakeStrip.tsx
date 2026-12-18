import { useEffect, useRef, useState } from 'react';
import { Box, Button, CircularProgress, IconButton, Stack, Typography } from '@mui/material';
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, Hint } from '../../shared/ui';
import type { TakeView } from './pickViewingTake';

type Props = {
  takes: TakeView[];
  selectedId: string | undefined;
  // The shot's approved take gets a check, so the choice is visible from any take.
  approvedId?: string | null;
  onSelect: (takeId: string) => void;
  // The empty take for the shot's new text, shown after an edit until it is generated.
  pending?: { version: number; selected: boolean; onSelect: () => void };
};

function takeHint(take: TakeView, takeNumber: number, approved: boolean) {
  if (take.status === 'error') return `Failed: ${take.error ?? 'no reason given'}`;
  if (take.beforeEdit) return `Made for v${take.shotVersion}, before the last edit`;
  if (take.status === 'queued') return 'Waiting in the queue';
  if (take.status === 'generating') return 'Generating the frame';
  if (approved) return `Take ${takeNumber} is approved`;

  return `Show take ${takeNumber}`;
}

function takeIcon(take: TakeView, approved: boolean) {
  if (take.status === 'queued' || take.status === 'generating') {
    return <CircularProgress size={12} color="inherit" />;
  }

  if (approved) return <CheckIcon />;

  return undefined;
}

function takeColor(take: TakeView, approved: boolean) {
  if (take.status === 'error') return 'error';
  if (approved) return 'success';

  return 'primary';
}

export function TakeStrip({ takes, selectedId, approvedId, onSelect, pending }: Props) {
  const row = useRef<HTMLDivElement>(null);
  // Which ends of the row have takes out of sight: an arrow shows at that end.
  const [hidden, setHidden] = useState({ left: false, right: false });

  const measure = () => {
    const element = row.current;

    if (!element) return;

    setHidden({
      left: element.scrollLeft > 0,
      right: element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
    });
  };

  useEffect(() => {
    const element = row.current;

    if (!element || typeof ResizeObserver === 'undefined') return;
    // Fires once on observe too, so the arrows are right from the start.
    const observer = new ResizeObserver(() => measure());

    observer.observe(element);
    for (const child of element.children) observer.observe(child);

    return () => observer.disconnect();
  }, [takes.length, pending]);

  // The take on screen is always in sight in the row.
  useEffect(() => {
    row.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [selectedId]);

  const scroll = (dir: 1 | -1) =>
    row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: 'smooth' });

  // One row, never wrapping, so the frame above keeps its height; arrows scroll the rest.
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0, minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
        Takes
      </Typography>
      {hidden.left && (
        <IconButton size="small" aria-label="Earlier takes" onClick={() => scroll(-1)}>
          <ChevronLeftIcon fontSize="small" />
        </IconButton>
      )}
      <Box
        ref={row}
        onScroll={measure}
        sx={{
          display: 'flex',
          gap: 0.75,
          flex: 1,
          minWidth: 0,
          overflowX: 'auto',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {takes.map((take, index) => (
          <Hint key={take.id} title={takeHint(take, index + 1, take.id === approvedId)}>
            <Button
              aria-label={`Take ${index + 1}${take.id === approvedId ? ' · approved' : ''}${take.beforeEdit ? ' · before edit' : ''}`}
              // Before an edit: dashed and dimmed, the tooltip says why.
              sx={{
                minWidth: 36,
                px: 1,
                ...(take.beforeEdit && { borderStyle: 'dashed', opacity: 0.6 }),
              }}
              startIcon={takeIcon(take, take.id === approvedId)}
              size="small"
              variant={take.id === selectedId ? 'contained' : 'outlined'}
              color={takeColor(take, take.id === approvedId)}
              aria-pressed={take.id === selectedId}
              onClick={() => onSelect(take.id)}
            >
              {index + 1}
            </Button>
          </Hint>
        ))}
        {pending && (
          <Hint title={`Take ${takes.length + 1} for v${pending.version}: not generated yet`}>
            <Button
              size="small"
              aria-label={`Take ${takes.length + 1} · not generated`}
              aria-pressed={pending.selected}
              variant={pending.selected ? 'contained' : 'outlined'}
              color="secondary"
              onClick={pending.onSelect}
              sx={{ minWidth: 36, px: 1 }}
            >
              {takes.length + 1}
            </Button>
          </Hint>
        )}
      </Box>
      {hidden.right && (
        <IconButton size="small" aria-label="Later takes" onClick={() => scroll(1)}>
          <ChevronRightIcon fontSize="small" />
        </IconButton>
      )}
    </Stack>
  );
}
