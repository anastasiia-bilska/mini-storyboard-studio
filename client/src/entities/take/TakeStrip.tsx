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

export function TakeStrip({ takes, selectedId, approvedId, onSelect, pending }: Props) {
  const row = useRef<HTMLDivElement>(null);
  // Which ends of the row have takes out of sight: an arrow shows at that end.
  const [hidden, setHidden] = useState({ left: false, right: false });
  const measure = () => {
    const el = row.current;
    if (!el) return;
    setHidden({
      left: el.scrollLeft > 0,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    });
  };
  useEffect(() => {
    const el = row.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    // Fires once on observe too, so the arrows are right from the start.
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    for (const child of el.children) ro.observe(child);
    return () => ro.disconnect();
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
        {takes.map((t, i) => (
          <Hint
            key={t.id}
            title={
              t.status === 'error'
                ? `Failed: ${t.error ?? 'no reason given'}`
                : t.beforeEdit
                  ? `Made for v${t.shotVersion}, before the last edit`
                  : t.status === 'queued'
                    ? 'Waiting in the queue'
                    : t.status === 'generating'
                      ? 'Generating the frame'
                      : t.id === approvedId
                        ? `Take ${i + 1} is approved`
                        : `Show take ${i + 1}`
            }
          >
            <Button
              aria-label={`Take ${i + 1}${t.id === approvedId ? ' · approved' : ''}${t.beforeEdit ? ' · before edit' : ''}`}
              // Before an edit: dashed and dimmed, the tooltip says why.
              sx={{
                minWidth: 36,
                px: 1,
                ...(t.beforeEdit && { borderStyle: 'dashed', opacity: 0.6 }),
              }}
              startIcon={
                t.status === 'queued' || t.status === 'generating' ? (
                  <CircularProgress size={12} color="inherit" />
                ) : t.id === approvedId ? (
                  <CheckIcon />
                ) : undefined
              }
              size="small"
              variant={t.id === selectedId ? 'contained' : 'outlined'}
              color={t.status === 'error' ? 'error' : t.id === approvedId ? 'success' : 'primary'}
              aria-pressed={t.id === selectedId}
              onClick={() => onSelect(t.id)}
            >
              {i + 1}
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
