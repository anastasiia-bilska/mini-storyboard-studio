import { Chip, List, ListItem, ListItemButton, Stack, Typography } from '@mui/material';
import type { ShotView } from '@studio/shared';
import { ShotStatusText, shotTitle } from '../../entities/shot';
import { TakeThumb } from '../../entities/take';
import { useDraftedShotIds } from '../../shared/lib';

type Props = {
  shots: ShotView[];
  selectedId: string | undefined;
  onSelect: (shotId: string) => void;
};

export function ShotList({ shots, selectedId, onSelect }: Props) {
  const drafted = useDraftedShotIds();
  return (
    <List component="ul" disablePadding>
      {shots.map((shot) => (
        <ListItem key={shot.id} disablePadding divider>
          {/* Named by number only: the visible status must not leak into the button's name. */}
          <ListItemButton
            selected={shot.id === selectedId}
            aria-current={shot.id === selectedId ? 'true' : undefined}
            aria-label={`Open shot ${shot.n}`}
            onClick={() => onSelect(shot.id)}
          >
            <TakeThumb shot={shot} />
            <Stack spacing={0.25} sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography component="span" sx={{ fontWeight: 500 }}>
                {`Shot ${shot.n}`}
              </Typography>{' '}
              {/* Literal separators keep the row's text readable: "Shot 2 · 4 s · Failed". */}
              <Typography component="span" variant="body2" color="text.secondary">
                {`${shot.duration} s · `}
                <ShotStatusText shot={shot} />
              </Typography>{' '}
              <Typography component="span" variant="body2" noWrap>
                {shotTitle(shot)}
              </Typography>
            </Stack>
            {drafted.has(shot.id) && (
              <Chip
                label="Unsaved draft"
                size="small"
                variant="outlined"
                sx={{ flexShrink: 0, ml: 1 }}
              />
            )}
            {shot.approvedTakeId && <Chip label="Approved" size="small" color="success" />}
          </ListItemButton>
        </ListItem>
      ))}
    </List>
  );
}
