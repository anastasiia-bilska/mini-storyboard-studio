import { useState } from 'react';
import { Alert, Button, Stack, TextField } from '@mui/material';
import { EXAMPLE_SCENE, type BoardSnapshot } from '@studio/shared';
import { createScene, resplitScene } from '../../shared/api';
import { clearDraft, readSceneDraft, sceneDraftKey, writeSceneDraft } from '../../shared/lib';
import { Hint } from '../../shared/ui';
import { SplitStatus } from './SplitStatus';

type Props = {
  board: BoardSnapshot;
  onSceneCreated: (sceneId: string) => void;
  refresh: () => Promise<void>;
};

function splitHint(llmConfigured: boolean, text: string) {
  if (!llmConfigured) return 'Set the LLM API key on the server first';
  if (text.trim() === '') return 'Paste a scene first';

  return 'Ask the AI to split the scene into shots';
}

export function SplitScene({ board, onSceneCreated, refresh }: Props) {
  const { scene, llmConfigured } = board;
  const draftKey = sceneDraftKey(scene?.id);
  const failed = scene?.split.status === 'failed';
  const running = scene?.split.status === 'running';

  // null = the user has not typed yet: show the stored text of the current scene.
  const [typed, setTyped] = useState<string | null>(() => readSceneDraft(draftKey));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = typed ?? scene?.text ?? '';

  // The draft exists only while the text differs from what the server already has (ADR-004).
  function edit(value: string) {
    setTyped(value);

    if (value === (scene?.text ?? '')) {
      clearDraft(draftKey);

      return;
    }

    writeSceneDraft(draftKey, value);
  }

  async function submit() {
    setBusy(true);
    setError(null);

    try {
      // The server stores the text trimmed, so compare trimmed (otherwise a trailing newline makes an orphan scene).
      if (failed && text.trim() === scene.text) {
        await resplitScene(scene.id);
        clearDraft(draftKey);
        await refresh();

        return;
      }

      const { sceneId } = await createScene(text);

      clearDraft(draftKey);
      onSceneCreated(sceneId);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack spacing={2}>
      <Stack spacing={2} sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
        <TextField
          id="scene-text"
          label="Scene text"
          multiline
          minRows={10}
          fullWidth
          value={text}
          disabled={running}
          onChange={(event) => edit(event.target.value)}
        />
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction="row" spacing={1}>
          <Hint title={splitHint(llmConfigured, text)}>
            <Button
              variant="contained"
              loading={busy || running}
              disabled={!llmConfigured || running || busy || text.trim() === ''}
              onClick={submit}
            >
              {failed ? 'Try again' : 'Split into shots'}
            </Button>
          </Hint>
          <Hint title="Fill in a sample scene">
            <Button disabled={running} onClick={() => edit(EXAMPLE_SCENE)}>
              Use example
            </Button>
          </Hint>
        </Stack>
      </Stack>
      {/* Below the form, so the form does not jump when the status appears. */}
      <SplitStatus scene={scene} llmConfigured={llmConfigured} />
    </Stack>
  );
}
