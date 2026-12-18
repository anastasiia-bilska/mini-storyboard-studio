import { useState } from 'react';
import {
  Alert,
  Badge,
  Box,
  Button,
  Drawer,
  IconButton,
  Stack,
  Typography,
  type AlertColor,
} from '@mui/material';
import { BellIcon, CloseIcon, Hint } from '../../shared/ui';

export type ActivityItem = {
  id: string;
  severity: AlertColor;
  text: string;
  // When it happened; the split summary has none and is always the scene's first event.
  at?: number;
  shot?: { id: string; n: number };
};

type Props = { items: ActivityItem[]; onOpenShot: (shotId: string) => void };

// The bell in the top bar (design: "Activity"): the open scene's news this session, newest first.
// A red dot marks news that came after the panel was last opened.
export function Activity({ items, onOpenShot }: Props) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => new Set(items.map((item) => item.id)));
  const unread = items.some((item) => !seen.has(item.id));

  return (
    <>
      <Hint title="Activity">
        <IconButton
          aria-label="Open activity"
          onClick={() => {
            setOpen(true);
            setSeen(new Set(items.map((item) => item.id)));
          }}
        >
          <Badge variant="dot" color="error" invisible={!unread}>
            <BellIcon />
          </Badge>
        </IconButton>
      </Hint>
      <Drawer anchor="right" open={open} onClose={() => setOpen(false)}>
        <Box sx={{ width: { xs: 320, sm: 380 }, p: 2 }}>
          <Stack
            direction="row"
            sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}
          >
            <Box>
              <Typography variant="h6">Activity</Typography>
              <Typography variant="caption" color="text.secondary">
                This scene · newest first
              </Typography>
            </Box>
            <IconButton aria-label="Close activity" onClick={() => setOpen(false)}>
              <CloseIcon />
            </IconButton>
          </Stack>
          {items.length === 0 && (
            <Typography color="text.secondary">Nothing has happened in this scene yet.</Typography>
          )}
          <Stack spacing={1.5}>
            {items.map((item) => (
              <Alert key={item.id} severity={item.severity}>
                <Typography variant="body2">
                  {item.at !== undefined && (
                    <Box component="span" sx={{ color: 'text.secondary', mr: 1 }}>
                      {new Date(item.at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Box>
                  )}
                  {item.text}
                </Typography>
                {item.shot && (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => {
                      onOpenShot(item.shot!.id);
                      setOpen(false);
                    }}
                  >
                    {`Open shot ${item.shot.n}`}
                  </Button>
                )}
              </Alert>
            ))}
          </Stack>
        </Box>
      </Drawer>
    </>
  );
}
