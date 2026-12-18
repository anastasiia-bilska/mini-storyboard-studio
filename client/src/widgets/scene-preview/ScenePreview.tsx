import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItemButton,
  Slider,
  Stack,
  Typography,
} from '@mui/material';
import type { ShotView } from '@studio/shared';
import { ShotStatusIcon, ShotStatusText } from '../../entities/shot';
import { recordScene, videoFormat } from './recordScene';
import {
  CloseIcon,
  DownloadIcon,
  FullscreenExitIcon,
  FullscreenIcon,
  Hint,
  ImageIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
} from '../../shared/ui';

type Props = {
  shots: ShotView[];
  sceneTitle?: string;
  // Where playback starts ("Preview from here"); null = the first shot.
  startShotId: string | null;
  onOpenShot: (shotId: string) => void;
  onClose: () => void;
};

// The approved take (even one from before an edit), else the latest ready one for the current
// text; null = nothing to show yet.
const previewTake = (shot: ShotView) => {
  const ready = shot.takes.filter((t) => t.status === 'done' && t.imageUrl);
  return (
    ready.find((t) => t.id === shot.approvedTakeId) ??
    ready.filter((t) => !t.beforeEdit).at(-1) ??
    null
  );
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// A timed frame preview of the scene (design 17/19), not motion video: each shot holds its
// frame for its duration; a shot without a frame holds a placeholder for the same time.
export function ScenePreview({ shots, sceneTitle, startShotId, onOpenShot, onClose }: Props) {
  const starts = shots.map((_, i) => shots.slice(0, i).reduce((sum, s) => sum + s.duration, 0));
  const total = shots.reduce((sum, s) => sum + s.duration, 0);
  const [t, setT] = useState(
    () =>
      starts[
        Math.max(
          0,
          shots.findIndex((s) => s.id === startShotId),
        )
      ] ?? 0,
  );
  const [playing, setPlaying] = useState(true);
  const [full, setFull] = useState(false);
  // Seconds recorded so far while the video file is being made; null = not recording.
  const [recorded, setRecorded] = useState<number | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  // Closing the preview stops a recording: no CPU spent after it, no file appearing later.
  const recording = useRef<AbortController | null>(null);
  useEffect(() => () => recording.current?.abort(), []);

  const download = async () => {
    const abort = new AbortController();
    recording.current = abort;
    setRecordError(null);
    setRecorded(0);
    try {
      const blob = await recordScene(
        shots.map((s) => ({
          n: s.n,
          seconds: s.duration,
          frameUrl: previewTake(s)?.imageUrl ?? null,
        })),
        setRecorded,
        abort.signal,
      );
      if (abort.signal.aborted) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${sceneTitle ?? 'scene'}.${videoFormat()?.ext ?? 'webm'}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) {
      if (abort.signal.aborted) return;
      setRecordError(e instanceof Error ? e.message : 'The video could not be made');
    } finally {
      if (!abort.signal.aborted) setRecorded(null);
    }
  };
  const ended = t >= total;
  const running = playing && !ended;

  useEffect(() => {
    if (!running) return;
    // ponytail: 0.1 s per tick, may lag a little on a busy tab; fine for a frame preview.
    const id = setInterval(() => setT((p) => Math.min(total, p + 0.1)), 100);
    return () => clearInterval(id);
  }, [running, total]);

  const index = Math.max(
    0,
    starts.findLastIndex((s) => s <= t),
  );
  const shot = shots[index];
  if (!shot) return null;
  const take = previewTake(shot);
  const takeNumber = take ? shot.takes.indexOf(take) + 1 : 0;
  const withFrames = shots.filter((s) => previewTake(s)).length;
  // The frame takes the window's height minus the dialog margins (not in full screen), the title
  // and the controls, so the whole frame and the controls are always in view.
  const frameHeight = `clamp(230px, calc(100dvh - ${full ? 215 : 320}px), 900px)`;

  return (
    <Dialog
      open
      onClose={onClose}
      fullScreen={full}
      fullWidth
      maxWidth="lg"
      className={full ? 'scene-player-dialog expanded-player' : 'scene-player-dialog'}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flexGrow: 1 }}>
          Scene preview
          <Typography variant="body2" color="text.secondary">
            {[sceneTitle, `${shots.length} shots`, `${withFrames} with frames`, `${total} sec`]
              .filter(Boolean)
              .join(' · ')}
          </Typography>
        </Box>
        {videoFormat() && (
          <Hint
            title={
              recordError ??
              'Save the scene as a video file. It is recorded in real time, so it takes as long as the scene.'
            }
          >
            <Button
              size="small"
              color={recordError ? 'error' : 'primary'}
              startIcon={<DownloadIcon />}
              loading={recorded !== null}
              loadingPosition="start"
              disabled={recorded !== null}
              onClick={() => void download()}
            >
              {recorded === null
                ? 'Download video'
                : `Recording ${Math.floor(recorded)} / ${total} s`}
            </Button>
          </Hint>
        )}
        <Hint title="Close preview">
          <IconButton aria-label="Close preview" onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Hint>
      </DialogTitle>
      <DialogContent
        dividers
        sx={{ p: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 30%)' }}
      >
        <Box sx={{ bgcolor: 'grey.900', p: 1, display: 'grid', placeItems: 'center' }}>
          {/* Always 9:16, like the generated frames: the height sets the size. */}
          <Box
            sx={{
              height: frameHeight,
              maxWidth: '100%',
              aspectRatio: '9 / 16',
              position: 'relative',
              borderRadius: 1,
              overflow: 'hidden',
              bgcolor: 'background.paper',
            }}
          >
            {take ? (
              <Box
                component="img"
                src={take.imageUrl ?? undefined}
                alt={`Shot ${shot.n} frame`}
                sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            ) : (
              <Stack
                spacing={2}
                sx={{ height: '100%', p: 2, alignItems: 'center', justifyContent: 'center' }}
              >
                <ImageIcon color="action" fontSize="large" />
                <Box sx={{ textAlign: 'center' }}>
                  <Typography variant="h6">{`Shot ${shot.n}`}</Typography>
                  <Typography variant="body2">Waiting for a ready frame</Typography>
                </Box>
                <Typography variant="caption">{`${shot.duration} s placeholder`}</Typography>
              </Stack>
            )}
            {/* Status bar across the top of the frame (design: .frame-status). */}
            <Box
              sx={{
                position: 'absolute',
                top: 10,
                left: 8,
                right: 8,
                px: 1.25,
                py: 0.875,
                borderRadius: 1,
                bgcolor: 'rgba(18, 18, 18, 0.76)',
                color: 'common.white',
                pointerEvents: 'none',
              }}
            >
              <Typography variant="subtitle2" component="div">
                {shot.approvedTakeId ? 'Approved' : <ShotStatusText shot={shot} />}
              </Typography>
              {take && (
                <Typography variant="caption" component="div">
                  {`Viewing ${take.id === shot.approvedTakeId ? 'approved' : 'ready'} take ${takeNumber}`}
                </Typography>
              )}
            </Box>
            <Button
              variant="contained"
              size="small"
              onClick={() => onOpenShot(shot.id)}
              sx={{
                position: 'absolute',
                right: 8,
                bottom: 10,
                bgcolor: 'rgba(23, 23, 23, 0.82)',
                color: 'common.white',
                '&:hover': { bgcolor: '#212121' },
              }}
            >
              Open shot
            </Button>
          </Box>
        </Box>
        <Box sx={{ p: 1.5, overflow: 'auto', maxHeight: `calc(${frameHeight} + 16px)` }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Scene sequence
          </Typography>
          <List disablePadding>
            {shots.map((s, i) => (
              <Stack
                key={s.id}
                component="li"
                direction="row"
                sx={{ alignItems: 'center', borderBottom: 1, borderColor: 'divider' }}
              >
                <ListItemButton
                  selected={i === index}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => setT(starts[i])}
                  sx={{ gap: 1, px: 1, py: 0.75 }}
                >
                  <Typography variant="body2" sx={{ flex: 1, whiteSpace: 'nowrap' }}>
                    {`Shot ${s.n}`}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {`${s.duration} s`}
                  </Typography>
                  <Stack
                    direction="row"
                    spacing={0.5}
                    sx={{ alignItems: 'center', minWidth: 96, color: 'text.secondary' }}
                  >
                    <ShotStatusIcon shot={s} />
                    <Typography variant="caption">
                      {s.approvedTakeId ? 'Approved' : <ShotStatusText shot={s} />}
                    </Typography>
                  </Stack>
                </ListItemButton>
                <Button
                  size="small"
                  aria-label={`Open shot ${s.n}`}
                  onClick={() => onOpenShot(s.id)}
                  sx={{ minWidth: 48, color: 'inherit', textTransform: 'none', fontSize: 12 }}
                >
                  Open
                </Button>
              </Stack>
            ))}
          </List>
        </Box>
      </DialogContent>
      <Box sx={{ px: 3, py: 1.5 }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <IconButton
            color="primary"
            aria-label={running ? 'Pause preview' : 'Play preview'}
            onClick={() => {
              if (ended) setT(0);
              setPlaying(!running);
            }}
          >
            {running ? <PauseIcon /> : <PlayIcon />}
          </IconButton>
          <IconButton
            aria-label="Restart preview"
            onClick={() => {
              setT(0);
              setPlaying(true);
            }}
          >
            <RestartIcon />
          </IconButton>
          <Typography variant="body2" sx={{ minWidth: 80, fontVariantNumeric: 'tabular-nums' }}>
            {`${clock(t)} / ${clock(total)}`}
          </Typography>
          <Slider
            aria-label="Scene playback position"
            value={t}
            min={0}
            max={total}
            step={0.1}
            onChange={(_, v) => setT(v as number)}
          />
          <Typography variant="caption" sx={{ whiteSpace: 'nowrap' }}>
            {`Shot ${shot.n}`}
          </Typography>
          {/* At the end of the controls, where video players keep it. */}
          <Hint title={full ? 'Exit full screen' : 'Full screen'}>
            <IconButton
              aria-label={full ? 'Exit full screen' : 'Full screen'}
              onClick={() => setFull(!full)}
            >
              {full ? <FullscreenExitIcon /> : <FullscreenIcon />}
            </IconButton>
          </Hint>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          Missing frames keep their shot duration.
        </Typography>
      </Box>
    </Dialog>
  );
}
