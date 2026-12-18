import { useState } from 'react';
import { Box, Container, Typography } from '@mui/material';
import { useBoard } from '../entities/board';
import { SplitScene, SplitStatus } from '../features/split-scene';
import { SceneSwitcher } from '../features/switch-scene';
import { readSceneParam, writeSceneParam } from '../shared/lib';
import { ConnectionBanner } from '../shared/ui';
import { BoardHeader } from '../widgets/board-header';
import { ShotList } from '../widgets/shot-list';
import { ShotPanel } from '../widgets/shot-panel';
import { Providers } from './Providers';

export function App() {
  const [sceneId, setSceneId] = useState<string | null>(readSceneParam);
  // "New scene" shows an empty form without leaving the open scene's URL.
  const [composing, setComposing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { board, offline, refresh } = useBoard(sceneId);

  const open = (id: string) => {
    setSceneId(id);
    setComposing(false);
    setSelectedId(null);
    writeSceneParam(id);
  };

  const splitDone = !composing && board?.scene?.split.status === 'done';
  // Selection is kept by id, so background polls never move it; the first shot is the default.
  const selected = board?.shots.find((s) => s.id === selectedId) ?? board?.shots[0];

  return (
    <Providers>
      <Container maxWidth={splitDone ? 'xl' : 'md'} sx={{ py: 2 }}>
        <ConnectionBanner offline={offline} />
        {board && board.scenes.length > 0 && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
            <SceneSwitcher
              scenes={board.scenes}
              currentId={composing ? undefined : board.scene?.id}
              onOpen={open}
              onNew={() => setComposing(true)}
            />
          </Box>
        )}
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
            <SplitStatus scene={board.scene} llmConfigured={board.llmConfigured} />
            <BoardHeader board={board} refresh={refresh} />
            <Box sx={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 3 }}>
              <ShotList shots={board.shots} selectedId={selected?.id} onSelect={setSelectedId} />
              {selected && <ShotPanel key={selected.id} shot={selected} refresh={refresh} />}
            </Box>
          </>
        )}
      </Container>
    </Providers>
  );
}
