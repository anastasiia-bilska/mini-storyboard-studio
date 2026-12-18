import { useState } from 'react';
import { Container, Typography } from '@mui/material';
import { useBoard } from '../entities/board';
import { SplitScene, SplitStatus } from '../features/split-scene';
import { ConnectionBanner } from '../shared/ui';
import { Providers } from './Providers';

export function App() {
  const [sceneId, setSceneId] = useState<string | null>(null);
  const { board, offline, refresh } = useBoard(sceneId);
  const splitDone = board?.scene?.split.status === 'done';

  return (
    <Providers>
      <Container maxWidth="md" sx={{ py: 2 }}>
        <ConnectionBanner offline={offline} />
        <Typography variant="h4" component="h1" gutterBottom>
          From scene to shots
        </Typography>
        {board &&
          (splitDone ? (
            // The shot list and panel arrive with task 9.
            <SplitStatus scene={board.scene} llmConfigured={board.llmConfigured} />
          ) : (
            <SplitScene board={board} onSceneCreated={setSceneId} refresh={refresh} />
          ))}
      </Container>
    </Providers>
  );
}
