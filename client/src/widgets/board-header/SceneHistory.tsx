import { useState } from 'react';
import { Box, Button, Dialog, DialogContent, DialogTitle, Typography } from '@mui/material';
import { MAX_SPLIT_ATTEMPTS, formatAttemptSummary, type BoardSnapshot } from '@studio/shared';
import { Hint } from '../../shared/ui';

type Props = { scene: NonNullable<BoardSnapshot['scene']> };

// The scene text the shots came from, and how the split went: which attempt passed and what the
// AI had to correct before it.
export function SceneHistory({ scene }: Props) {
  const [open, setOpen] = useState(false);
  const { attempts } = scene.split;

  return (
    <>
      <Hint title="The scene text and how the AI split it">
        <Button onClick={() => setOpen(true)} sx={{ whiteSpace: 'nowrap' }}>
          Scene &amp; history
        </Button>
      </Hint>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Scene &amp; history</DialogTitle>
        <DialogContent dividers>
          <Typography variant="overline" color="text.secondary">
            Scene
          </Typography>
          <Typography component="pre" variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0 }}>
            {scene.text}
          </Typography>
          <Typography variant="overline" color="text.secondary">
            Split
          </Typography>
          {attempts.length > 0 && <Typography>{formatAttemptSummary(attempts)}</Typography>}
          {attempts.map((attempt) => (
            <Box key={attempt.n} sx={{ mt: 1 }}>
              <Typography variant="body2">
                {`Attempt ${attempt.n} of ${MAX_SPLIT_ATTEMPTS} · ${
                  attempt.errors.length === 0
                    ? 'passed'
                    : `${attempt.errors.length} ${attempt.errors.length === 1 ? 'issue' : 'issues'}`
                }`}
              </Typography>
              {attempt.errors.length > 0 && (
                <Box component="ul" sx={{ m: 0, pl: 3 }}>
                  {attempt.errors.map((error, index) => (
                    <Typography component="li" variant="body2" color="text.secondary" key={index}>
                      {error}
                    </Typography>
                  ))}
                </Box>
              )}
            </Box>
          ))}
        </DialogContent>
      </Dialog>
    </>
  );
}
