import { useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
} from '@mui/material';
import type { BoardSnapshot } from '@studio/shared';

type Props = {
  scenes: BoardSnapshot['scenes'];
  currentId: string | undefined;
  onOpen: (sceneId: string) => void;
  onNew: () => void;
};

const progress = (s: Props['scenes'][number]) =>
  `${s.shots} ${s.shots === 1 ? 'shot' : 'shots'} · ${s.approved} approved`;

// Minimal catalogue (ADR-010): no search, paging, rename or delete.
export function SceneSwitcher({ scenes, currentId, onOpen, onNew }: Props) {
  const [open, setOpen] = useState(false);
  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Scenes
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Scenes</DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          <List disablePadding>
            {scenes.map((scene) => (
              <ListItem key={scene.id} disablePadding divider>
                <ListItemButton
                  selected={scene.id === currentId}
                  aria-current={scene.id === currentId ? 'true' : undefined}
                  onClick={pick(() => onOpen(scene.id))}
                >
                  <ListItemText primary={scene.title} secondary={progress(scene)} />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={pick(onNew)}>New scene</Button>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
