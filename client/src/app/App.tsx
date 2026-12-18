import { formatAttemptSummary } from '@studio/shared';
import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import { useBoard, useTakeFailure } from '../entities/board';
import { SceneName } from '../features/rename-scene';
import { SplitScene, SplitStatus } from '../features/split-scene';
import { SceneSwitcher } from '../features/switch-scene';
import { reorderShots } from '../shared/api';
import { readSceneParam, writeSceneParam } from '../shared/lib';
import { CloseIcon, Hint, PlayIcon, Toast, Toasts } from '../shared/ui';
import { BoardHeader } from '../widgets/board-header';
import { Activity } from '../widgets/activity';
import { ScenePreview } from '../widgets/scene-preview';
import { ShotList } from '../widgets/shot-list';
import { ShotPanel } from '../widgets/shot-panel';
import { Providers } from './Providers';

export function App() {
  const [sceneId, setSceneId] = useState<string | null>(readSceneParam);
  // "New scene" shows an empty form without leaving the open scene's URL.
  const [composing, setComposing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The open scene preview: the shot it starts at, '' = the first shot; null = closed.
  const [preview, setPreview] = useState<string | null>(null);
  // The scene whose split summary Anya closed; it comes back on reload.
  const [hiddenSummary, setHiddenSummary] = useState<string | null>(null);
  const { board, offline, refresh } = useBoard(sceneId);
  const { failures, history, dismiss } = useTakeFailure(board);

  const open = (id: string) => {
    setSceneId(id);
    setComposing(false);
    setSelectedId(null);
    writeSceneParam(id);
  };

  const splitDone = !composing && board?.scene?.split.status === 'done';
  // Selection is kept by id, so background polls never move it; the first shot is the default.
  const selected = board?.shots.find((shot) => shot.id === selectedId) ?? board?.shots[0];

  // Prev / next wrap around: from the last shot, next goes to the first.
  const neighbour = (step: number) => {
    const shots = board?.shots ?? [];

    if (shots.length < 2) return undefined;
    const currentIndex = shots.findIndex((shot) => shot.id === selected?.id);
    const next = shots[(currentIndex + step + shots.length) % shots.length];

    return () => setSelectedId(next.id);
  };

  // News floats in a stack at the side, so its arrival never moves the board (ADR-002).
  const summaryScene =
    splitDone && board?.scene && hiddenSummary !== board.scene.id ? board.scene : null;

  const toasts = (
    <Toasts>
      {offline && (
        <Toast onClose={null}>
          {() => <Alert severity="warning">No connection to the server, retrying…</Alert>}
        </Toast>
      )}
      {summaryScene && board && (
        <Toast
          key={summaryScene.id}
          autoHide={6000}
          onClose={() => setHiddenSummary(summaryScene.id)}
        >
          {(close) => (
            <SplitStatus scene={summaryScene} llmConfigured={board.llmConfigured} onClose={close} />
          )}
        </Toast>
      )}
      {failures.map((failure) => (
        <Toast key={failure.id} autoHide={10000} onClose={() => dismiss(failure.id)}>
          {(close) => (
            <Alert
              severity="error"
              sx={{ alignItems: 'center' }}
              action={
                <>
                  <Button
                    color="inherit"
                    size="small"
                    onClick={() => {
                      setSelectedId(failure.shotId);
                      close();
                    }}
                  >
                    Open shot
                  </Button>
                  <IconButton color="inherit" size="small" aria-label="Dismiss" onClick={close}>
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </>
              }
            >
              {failure.text}
            </Alert>
          )}
        </Toast>
      ))}
    </Toasts>
  );

  return (
    <Providers>
      {/* After the split the board fills the window: the list and the details scroll on their own,
          the preview stays in view. */}
      <Container
        maxWidth={splitDone ? 'xl' : 'md'}
        sx={
          splitDone
            ? { py: 2, height: '100vh', minHeight: 640, display: 'flex', flexDirection: 'column' }
            : { py: 2 }
        }
      >
        {!board && !offline && (
          <Box sx={{ display: 'grid', placeItems: 'center', gap: 2, py: 12 }}>
            <CircularProgress />
            <Typography color="text.secondary">Loading the board…</Typography>
          </Box>
        )}
        {board && board.scenes.length > 0 && (
          <Stack
            direction="row"
            spacing={2}
            sx={{ alignItems: 'center', pb: 1, mb: 1, borderBottom: 1, borderColor: 'divider' }}
          >
            <SceneSwitcher
              scenes={board.scenes}
              currentId={composing ? undefined : board.scene?.id}
              onOpen={open}
              onNew={() => setComposing(true)}
            />
            <Typography variant="h6" component="p">
              Scene board
            </Typography>
            {composing || !board.scene ? (
              <Typography color="text.secondary" noWrap>
                New scene
              </Typography>
            ) : (
              <SceneName
                key={board.scene.id}
                sceneId={board.scene.id}
                title={board.scenes.find((scene) => scene.id === board.scene?.id)?.title ?? ''}
                refresh={refresh}
              />
            )}
            {/* Stack spacing sets margin-left on children: !important lets ml: auto push right. */}
            {splitDone && board.shots.length > 0 && (
              <Box sx={{ ml: 'auto !important' }}>
                <Hint title="Preview the full scene in order">
                  <Button
                    variant="contained"
                    startIcon={<PlayIcon />}
                    onClick={() => setPreview('')}
                  >
                    Scene preview
                  </Button>
                </Hint>
              </Box>
            )}
            {/* The bell sits in the top right corner. */}
            <Box sx={{ ml: splitDone && board.shots.length > 0 ? undefined : 'auto !important' }}>
              <Activity
                items={[
                  // Only the open scene's news: its shots are the ones Open shot can show.
                  ...history
                    .filter((failure) => failure.sceneId === board.scene?.id)
                    .map((failure) => ({
                      id: failure.id,
                      severity: 'error' as const,
                      text: failure.text,
                      at: failure.at,
                      shot: { id: failure.shotId, n: failure.n },
                    })),
                  ...(splitDone && board.scene?.split.attempts.length
                    ? [
                        {
                          id: `split-${board.scene.id}`,
                          severity: 'success' as const,
                          text: formatAttemptSummary(board.scene.split.attempts),
                        },
                      ]
                    : []),
                ]}
                onOpenShot={setSelectedId}
              />
            </Box>
          </Stack>
        )}
        {toasts}
        {board && !splitDone && (
          <>
            <Typography variant="h4" component="h1" gutterBottom>
              From scene to shots
            </Typography>
            <SplitScene
              key={composing ? 'new' : (board.scene?.id ?? 'none')}
              board={composing ? { ...board, scene: null, shots: [] } : board}
              onSceneCreated={open}
              refresh={refresh}
            />
          </>
        )}
        {board && splitDone && (
          <>
            <BoardHeader board={board} refresh={refresh} />
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                mt: 1,
                display: 'grid',
                gridTemplateColumns: '340px minmax(0, 1fr)',
                gridTemplateRows: 'minmax(0, 1fr)',
                gap: 2,
              }}
            >
              <ShotList
                shots={board.shots}
                selectedId={selected?.id}
                onSelect={setSelectedId}
                onReorder={async (ids) => {
                  if (!board.scene) return;
                  await reorderShots(board.scene.id, ids);
                  await refresh();
                }}
              />
              {selected && (
                <ShotPanel
                  key={selected.id}
                  shot={selected}
                  refresh={refresh}
                  nav={{
                    total: board.shots.length,
                    onPrev: neighbour(-1),
                    onNext: neighbour(1),
                  }}
                  onPreviewFromHere={() => setPreview(selected.id)}
                />
              )}
            </Box>
          </>
        )}
        {board && preview !== null && (
          <ScenePreview
            shots={board.shots}
            sceneTitle={board.scenes.find((scene) => scene.id === board.scene?.id)?.title}
            startShotId={preview || null}
            onOpenShot={(id) => {
              setSelectedId(id);
              setPreview(null);
            }}
            onClose={() => setPreview(null)}
          />
        )}
      </Container>
    </Providers>
  );
}
