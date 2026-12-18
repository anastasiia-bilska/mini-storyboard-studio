import { useState } from 'react';
import {
  Alert,
  Chip,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import type { ShotView } from '@studio/shared';
import { ShotStatusIcon, ShotStatusText } from '../../entities/shot';
import { TakeThumb } from '../../entities/take';
import { useCommand, useDraftedShotIds } from '../../shared/lib';
import { DragIcon, ExpandLessIcon, ExpandMoreIcon, Hint, ReorderIcon } from '../../shared/ui';

type Props = {
  shots: ShotView[];
  selectedId: string | undefined;
  onSelect: (shotId: string) => void;
  // Saves a new order of all shot ids; without it the list cannot be reordered.
  onReorder?: (shotIds: string[]) => Promise<void>;
};

const move = (ids: string[], from: number, to: number) => {
  const next = [...ids];

  next.splice(to, 0, ...next.splice(from, 1));

  return next;
};

export function ShotList({ shots, selectedId, onSelect, onReorder }: Props) {
  const drafted = useDraftedShotIds();
  const [filter, setFilter] = useState<'all' | 'review'>('all');
  const [reordering, setReordering] = useState(false);
  // The order shown while a drag is in progress or a save is on its way; null = the server's.
  const [order, setOrder] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const { run, busy, error } = useCommand();

  const byId = new Map(shots.map((shot) => [shot.id, shot]));

  const ordered = order
    ? order.map((id) => byId.get(id)).filter((shot): shot is ShotView => shot !== undefined)
    : shots;

  const approved = shots.filter((shot) => shot.approvedTakeId).length;

  const visible =
    filter === 'all' || reordering ? ordered : ordered.filter((shot) => !shot.approvedTakeId);

  const save = (ids: string[]) => {
    if (!onReorder || ids.join() === shots.map((shot) => shot.id).join()) return setOrder(null);
    setOrder(ids);

    void run(async () => {
      try {
        await onReorder(ids);
      } finally {
        setOrder(null);
      }
    });
  };

  const ids = () => ordered.map((shot) => shot.id);

  return (
    <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'center', px: 2, pt: 1, pb: 0.5 }}>
        <Typography component="h2" variant="subtitle2" sx={{ flexGrow: 1 }}>
          {`Shots · ${shots.length}`}
        </Typography>
        {onReorder && (
          <Hint title={reordering ? 'Finish reordering' : 'Change the order of the shots'}>
            <IconButton
              size="small"
              aria-label={reordering ? 'Finish reordering' : 'Reorder shots'}
              aria-pressed={reordering}
              color={reordering ? 'primary' : 'default'}
              onClick={() => setReordering(!reordering)}
            >
              <ReorderIcon fontSize="small" />
            </IconButton>
          </Hint>
        )}
      </Stack>
      <Tabs
        value={reordering ? 'all' : filter}
        onChange={(_event, value: 'all' | 'review') => setFilter(value)}
        variant="fullWidth"
        sx={{ minHeight: 40, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="all" label="All" sx={{ minHeight: 40 }} />
        <Tab value="review" label="To review" disabled={reordering} sx={{ minHeight: 40 }} />
      </Tabs>
      <List component="ul" disablePadding sx={{ overflowY: 'auto', flex: 1 }}>
        {visible.map((shot, index) => (
          <ListItem
            key={shot.id}
            disablePadding
            divider
            draggable={reordering && !busy}
            onDragStart={() => setDragId(shot.id)}
            onDragOver={(event) => {
              if (!dragId) return;
              event.preventDefault();
              const all = order ?? ids();
              const from = all.indexOf(dragId);

              if (from !== index) setOrder(move(all, from, index));
            }}
            onDragEnd={() => {
              setDragId(null);
              save(order ?? ids());
            }}
            sx={{ opacity: shot.id === dragId ? 0.5 : 1, transition: 'opacity 150ms' }}
            secondaryAction={
              reordering && (
                <Stack>
                  <IconButton
                    size="small"
                    aria-label={`Move shot ${shot.n} up`}
                    disabled={busy || index === 0}
                    onClick={() => save(move(ids(), index, index - 1))}
                  >
                    <ExpandLessIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    aria-label={`Move shot ${shot.n} down`}
                    disabled={busy || index === visible.length - 1}
                    onClick={() => save(move(ids(), index, index + 1))}
                  >
                    <ExpandMoreIcon fontSize="small" />
                  </IconButton>
                </Stack>
              )
            }
          >
            {/* Named by number only: the visible status must not leak into the button's name. */}
            <ListItemButton
              selected={shot.id === selectedId}
              aria-current={shot.id === selectedId ? 'true' : undefined}
              aria-label={`Open shot ${shot.n}`}
              onClick={() => onSelect(shot.id)}
              sx={{ cursor: reordering ? 'grab' : undefined }}
            >
              {reordering && (
                <DragIcon fontSize="small" color="action" aria-hidden sx={{ mr: 1, ml: -1 }} />
              )}
              <TakeThumb shot={shot} />
              <Stack spacing={0.25} sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography component="span" sx={{ fontWeight: 500 }}>
                  {/* While a new order is on its way, show the numbers it will give. */}
                  {`Shot ${order ? index + 1 : shot.n}`}
                </Typography>{' '}
                {/* Literal separators keep the row's text readable: "Shot 2 · 4 s · Failed". */}
                <Typography component="span" variant="body2" color="text.secondary">
                  {`${shot.duration} s · `}
                  {shot.approvedTakeId ? 'Approved' : <ShotStatusText shot={shot} />}
                </Typography>{' '}
                {/* The whole text, cut only by the two-line clamp, so every row ends the same way. */}
                <Typography
                  component="span"
                  variant="body2"
                  sx={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {shot.title?.trim() || shot.action}
                </Typography>
              </Stack>
              {drafted.has(shot.id) && (
                <Chip
                  label="Unsaved draft"
                  size="small"
                  variant="outlined"
                  sx={{ flexShrink: 0, mx: 1 }}
                />
              )}
              {!reordering && <ShotStatusIcon shot={shot} />}
            </ListItemButton>
          </ListItem>
        ))}
      </List>
      {error && (
        <Alert severity="error" sx={{ m: 1 }}>
          {error}
        </Alert>
      )}
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}
      >
        {reordering
          ? 'Drag a shot or use the move buttons'
          : `${approved} approved · ${shots.length - approved} to review`}
      </Typography>
    </Paper>
  );
}
