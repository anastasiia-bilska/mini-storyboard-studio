import { useState } from 'react';
import { Box, Container, Typography } from '@mui/material';
import { useBoard } from '../entities/board';
import { SplitScene, SplitStatus } from '../features/split-scene';
import { ConnectionBanner } from '../shared/ui';
import { BoardHeader } from '../widgets/board-header';
import { ShotList } from '../widgets/shot-list';
import { ShotPanel } from '../widgets/shot-panel';
import { Providers } from './Providers';

export function App() {
  const [sceneId, setSceneId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { board, offline, refresh } = useBoard(sceneId);

  const splitDone = board?.scene?.split.status === 'done';
  // Selection is kept by id, so background polls never move it; the first shot is the default.
  const selected = board?.shots.find((s) => s.id === selectedId) ?? board?.shots[0];

  return (
    <Providers>
      <Container maxWidth={splitDone ? 'xl' : 'md'} sx={{ py: 2 }}>
        <ConnectionBanner offline={offline} />
        {board && !splitDone && (
          <>
            <Typography variant="h4" component="h1" gutterBottom>
              From scene to shots
            </Typography>
            <SplitScene board={board} onSceneCreated={setSceneId} refresh={refresh} />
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
