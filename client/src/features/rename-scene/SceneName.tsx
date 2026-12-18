import { useRef, useState } from 'react';
import { IconButton, InputBase, Stack, Typography } from '@mui/material';
import { renameScene } from '../../shared/api';
import { useCommand } from '../../shared/lib';
import { EditIcon, Hint } from '../../shared/ui';

type Props = { sceneId: string; title: string; refresh: () => Promise<void> };

// The scene's name in the top bar. A pencil (or a click on the name) turns it into a field:
// Enter or leaving the field saves, Escape cancels, an empty name brings back the derived one.
export function SceneName({ sceneId, title, refresh }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const { run, error } = useCommand();
  // Escape closes the field without saving; the blur that follows must not save either.
  const cancelled = useRef(false);

  const save = () => {
    if (draft === null) return;

    if (cancelled.current) {
      cancelled.current = false;

      return setDraft(null);
    }

    const next = draft.trim();

    setDraft(null);
    if (next === title) return;

    void run(async () => {
      await renameScene(sceneId, next);
      await refresh();
    });
  };

  if (draft !== null)
    return (
      <InputBase
        autoFocus
        // The whole name is selected, so typing replaces it.
        onFocus={(event) => event.target.select()}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          // Both end in a blur, and only the blur saves: one save per edit.
          if (event.key === 'Escape') cancelled.current = true;
          if (event.key === 'Enter' || event.key === 'Escape')
            (event.target as HTMLInputElement).blur();
        }}
        inputProps={{ 'aria-label': 'Scene name', maxLength: 80 }}
        sx={{ borderBottom: 1, borderColor: 'primary.main', minWidth: 240 }}
      />
    );

  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Typography
        color={error ? 'error' : 'text.secondary'}
        noWrap
        onClick={() => setDraft(title)}
        sx={{ cursor: 'text' }}
        title={error ?? undefined}
      >
        {title}
      </Typography>
      <Hint title="Rename the scene">
        <IconButton size="small" aria-label="Rename scene" onClick={() => setDraft(title)}>
          <EditIcon fontSize="small" />
        </IconButton>
      </Hint>
    </Stack>
  );
}
