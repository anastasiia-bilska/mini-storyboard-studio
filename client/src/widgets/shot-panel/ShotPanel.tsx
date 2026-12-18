import { useState } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { CHARACTERS, buildImagePrompt, type ShotView } from '@studio/shared';
import { isShotActive } from '../../entities/shot';
import { TakeStrip, pickViewingTake } from '../../entities/take';
import { ApproveTake } from '../../features/approve-take';
import { ShotEditor } from '../../features/edit-shot';
import { GenerateTake } from '../../features/generate-takes';

type Props = { shot: ShotView; refresh: () => Promise<void> };

const nameOf = (id: string) => CHARACTERS.find((c) => c.id === id)?.name ?? id;

const placeholderText = (status: string) =>
  status === 'error'
    ? 'Generation failed — generate a new take'
    : status === 'queued'
      ? 'Waiting in the queue'
      : 'Generating the frame…';

// Mounted with key={shot.id}, so the picked take resets when another shot is selected.
export function ShotPanel({ shot, refresh }: Props) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const viewing = shot.takes.find((t) => t.id === pickedId) ?? pickViewingTake(shot);
  const viewingNumber = viewing ? shot.takes.indexOf(viewing) + 1 : 0;

  return (
    <Box>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
        <Typography variant="h5" component="h2">{`Shot ${shot.n}`}</Typography>
        <Chip label={`${shot.duration} s`} size="small" />
        {shot.shotType && <Chip label={shot.shotType.replace('_', ' ')} size="small" />}
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 3 }}>
        <Stack spacing={1.5}>
          {/* Fixed 9:16 slot: the page does not move when a frame arrives. */}
          <Box
            sx={{
              aspectRatio: '9 / 16',
              bgcolor: 'action.hover',
              borderRadius: 1,
              overflow: 'hidden',
              display: 'grid',
              placeItems: 'center',
              p: 2,
              textAlign: 'center',
            }}
          >
            {viewing?.status === 'done' && viewing.imageUrl ? (
              <Box
                component="img"
                src={viewing.imageUrl}
                alt={`Take ${viewingNumber}`}
                sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <Typography color="text.secondary">
                {viewing ? placeholderText(viewing.status) : 'No takes yet'}
              </Typography>
            )}
          </Box>
          <TakeStrip takes={shot.takes} selectedId={viewing?.id} onSelect={setPickedId} />
          <ApproveTake shot={shot} take={viewing} refresh={refresh} />
          <GenerateTake shot={shot} refresh={refresh} />
        </Stack>
        <Stack spacing={2}>
          <ShotEditor shot={shot} locked={isShotActive(shot)} refresh={refresh} />
          <Stack direction="row" spacing={4}>
            <Box>
              <Typography variant="overline" color="text.secondary">
                Cast
              </Typography>
              <Stack direction="row" spacing={1}>
                {shot.characters.map((id) => (
                  <Chip key={id} label={nameOf(id)} size="small" />
                ))}
              </Stack>
            </Box>
            {shot.extras.length > 0 && (
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Extras
                </Typography>
                <Typography>{shot.extras.join(', ')}</Typography>
              </Box>
            )}
          </Stack>
          <Box component="details">
            <Typography component="summary" variant="overline" color="text.secondary">
              Image prompt
            </Typography>
            <Typography component="pre" variant="body2" sx={{ whiteSpace: 'pre-wrap', m: 0 }}>
              {buildImagePrompt(shot, CHARACTERS)}
            </Typography>
          </Box>
          {shot.setting && (
            <Box>
              <Typography variant="overline" color="text.secondary">
                Setting
              </Typography>
              <Typography>{shot.setting}</Typography>
            </Box>
          )}
        </Stack>
      </Box>
    </Box>
  );
}
