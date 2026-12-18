import { Alert, AlertTitle, Box, LinearProgress, Typography } from '@mui/material';
import {
  CHARACTERS,
  MAX_SPLIT_ATTEMPTS,
  VALIDATION_FAILED,
  formatAttemptSummary,
  unknownSpeaker,
  type Attempt,
  type BoardSnapshot,
} from '@studio/shared';

type Props = {
  scene: BoardSnapshot['scene'];
  llmConfigured: boolean;
  // Lets Anya hide the success summary once read; it stays in Scene & history.
  onClose?: () => void;
};

// The scene text and the character list are fixed, so the name is found again rather than stored.
const unknownName = (sceneText: string) =>
  unknownSpeaker(
    sceneText,
    CHARACTERS.map((character) => character.id),
  )?.toUpperCase() ?? 'A speaker';

const issuesOf = (attempt: Attempt) => (
  <Box component="ul" sx={{ m: 0, pl: 3 }}>
    {attempt.errors.map((error, index) => (
      <li key={index}>{error}</li>
    ))}
  </Box>
);

// Earlier attempts stay collapsed: they explain what was corrected, not what is wrong now.
const earlier = (attempts: Attempt[]) =>
  attempts
    .filter((attempt) => attempt.errors.length > 0)
    .map((attempt) => (
      <Box component="details" key={attempt.n} sx={{ mt: 1 }}>
        <summary>
          Attempt {attempt.n} · {attempt.errors.length}{' '}
          {attempt.errors.length === 1 ? 'issue' : 'issues'}
        </summary>
        {issuesOf(attempt)}
      </Box>
    ));

export function SplitStatus({ scene, llmConfigured, onClose }: Props) {
  if (!llmConfigured) {
    return (
      <Alert severity="warning">
        <AlertTitle>The LLM API key is not set</AlertTitle>
        Add <code>GEMINI_API_KEY</code> to the <code>.env</code> file in the project root and
        restart the server. The key stays on the server and is never shown here.
      </Alert>
    );
  }

  if (!scene) return null;

  const { status, attempts, failure, currentAttempt } = scene.split;

  if (status === 'running') {
    return (
      <Alert severity="info" sx={{ '& .MuiAlert-message': { flexGrow: 1 } }}>
        {currentAttempt > 1
          ? `AI is correcting the response · attempt ${currentAttempt} of ${MAX_SPLIT_ATTEMPTS}`
          : 'AI is splitting the scene into shots…'}
        <LinearProgress sx={{ mt: 1 }} />
      </Alert>
    );
  }

  if (status === 'failed') {
    const last = attempts[attempts.length - 1];

    if (failure !== VALIDATION_FAILED || !last) {
      return <Alert severity="error">{failure ?? 'Splitting failed'}</Alert>;
    }

    return (
      <Alert severity="error">
        <AlertTitle>
          Validation failed · attempt {last.n} of {MAX_SPLIT_ATTEMPTS}
        </AlertTitle>
        {issuesOf(last)}
        <Typography variant="body2" sx={{ mt: 1 }}>
          No invalid shots were added. Edit your text or try again.
        </Typography>
        {earlier(attempts.slice(0, -1))}
      </Alert>
    );
  }

  if (attempts.length === 0) return null;

  return (
    <Alert severity="success" onClose={onClose}>
      {formatAttemptSummary(attempts)}
      {scene.split.dialogueCheck === 'skipped' && (
        <Typography variant="body2" sx={{ mt: 1 }}>
          No NAME: line dialogue found — dialogue check skipped
        </Typography>
      )}
      {scene.split.dialogueCheck === 'unreadable' && (
        <Typography variant="body2" sx={{ mt: 1 }}>
          A speaker line is not in NAME: format — dialogue check skipped
        </Typography>
      )}
      {scene.split.dialogueCheck === 'unknown_speaker' && (
        <Typography variant="body2" sx={{ mt: 1 }}>
          {`${unknownName(scene.text)} is not in the character list — dialogue check skipped`}
        </Typography>
      )}
      {earlier(attempts.slice(0, -1))}
    </Alert>
  );
}
