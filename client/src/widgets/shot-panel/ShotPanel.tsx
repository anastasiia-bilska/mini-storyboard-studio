import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { CHARACTERS, buildImagePrompt, type ShotView } from '@studio/shared';
import { ShotStatusIcon, formatElapsed, isShotActive, shotStatusText } from '../../entities/shot';
import { TakeStrip, pickViewingTake } from '../../entities/take';
import { ApproveTake } from '../../features/approve-take';
import { ShotEditor } from '../../features/edit-shot';
import { GenerateTake } from '../../features/generate-takes';
import { readShotDraft, useDraftedShotIds, useNow } from '../../shared/lib';
import {
  CheckIcon,
  ChevronLeftIcon,
  DoneIcon,
  ChevronRightIcon,
  EditIcon,
  ExpandMoreIcon,
  Hint,
  PlayIcon,
} from '../../shared/ui';

// The empty take slot after an edit (not a real take id).
const NEW = 'new';

type Nav = { total: number; onPrev?: () => void; onNext?: () => void };
type Props = {
  shot: ShotView;
  refresh: () => Promise<void>;
  nav?: Nav;
  // Opens the scene preview starting at this shot.
  onPreviewFromHere?: () => void;
};

const block = {
  border: 1,
  borderColor: 'divider',
  borderRadius: 1,
  bgcolor: 'background.default',
  px: 1.5,
  py: 1.25,
};

const STATUS_COLOR = {
  not_started: 'default',
  queued: 'default',
  generating: 'info',
  done: 'success',
  error: 'error',
} as const;

const nameOf = (id: string) => CHARACTERS.find((character) => character.id === id)?.name ?? id;

// A read-only detail of the shot, as in the design: a small label over the value.
function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={block}>
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{ display: 'block', lineHeight: 2 }}
      >
        {label}
      </Typography>
      <Typography>{children}</Typography>
    </Box>
  );
}

type PlaceholderTake = { status: string; error: string | null; startedAt: number | null };

function placeholderText(take: PlaceholderTake, takeNumber: number, now: number) {
  if (take.status === 'error') {
    return `Take ${takeNumber} failed: ${take.error ?? 'no reason given'}. Generate a new take.`;
  }

  if (take.status === 'queued') return 'Waiting in the queue';

  return `Generating the frame · ${formatElapsed(now - (take.startedAt ?? now))}`;
}

// ← and → step through the shots, unless Anya is typing, on tabs, or in a dialog.
function useArrowKeys(onPrev?: () => void, onNext?: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const element = event.target instanceof HTMLElement ? event.target : null;

      const busy =
        element?.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(element?.tagName ?? '') ||
        ['tab', 'slider'].includes(element?.getAttribute('role') ?? '') ||
        document.querySelector('[role="dialog"]') !== null;

      if (busy) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onPrev?.();

        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onNext?.();
      }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [onPrev, onNext]);
}

// Mounted with key={shot.id}, so the picked take resets when another shot is selected.
// The take the panel shows. On the slot for the new text it is empty until generated, then it
// follows the new take; otherwise the picked take, else the default one.
function viewingTake(shot: ShotView, pickedId: string | null, onSlot: boolean, awaiting: boolean) {
  if (!onSlot) return shot.takes.find((take) => take.id === pickedId) ?? pickViewingTake(shot);
  if (awaiting) return null;

  return shot.takes.at(-1) ?? null;
}

function emptyFrameText(
  shot: ShotView,
  viewing: PlaceholderTake | null,
  viewingNumber: number,
  awaiting: boolean,
  now: number,
) {
  if (viewing) return placeholderText(viewing, viewingNumber, now);
  if (awaiting)
    return `Take ${shot.takes.length + 1} for v${shot.version} is not generated yet. Press Generate.`;

  return 'No takes yet';
}

export function ShotPanel({ shot, refresh, nav, onPreviewFromHere }: Props) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  // After an edit the shot has an empty take for the new text, waiting for Generate; older takes
  // keep their own text (ADR-031). It is shown first unless a take is approved.
  const awaiting = shot.takes.length > 0 && shot.takes.every((take) => take.beforeEdit);
  const onSlot = pickedId === NEW || (pickedId === null && awaiting && !shot.approvedTakeId);

  const viewing = viewingTake(shot, pickedId, onSlot, awaiting);

  const viewingNumber = viewing ? shot.takes.indexOf(viewing) + 1 : 0;
  const inWork = viewing?.status === 'queued' || viewing?.status === 'generating';
  const now = useNow(shot.status === 'generating' || viewing?.status === 'generating');
  const active = isShotActive(shot);

  useArrowKeys(nav?.onPrev, nav?.onNext);
  const approvedNumber = shot.takes.findIndex((take) => take.id === shot.approvedTakeId) + 1;
  const drafted = useDraftedShotIds().has(shot.id);
  // A shot with a local draft opens straight in edit mode, so the draft is in view.
  const [editing, setEditing] = useState(() => readShotDraft(shot.id) !== null);
  // As in the design: when the shot's latest take failed, say why and which take can still be approved.
  const lastIndex = shot.takes.length - 1;
  const last = shot.takes[lastIndex];
  const approvable = shot.takes.findIndex((take) => take.status === 'done');
  // A take from before an edit shows the text it was made from (ADR-031); editing is always current.
  const old = !editing && viewing?.beforeEdit ? viewing : null;
  const shown = old?.shotText ? { ...shot, ...old.shotText } : shot;
  const shownVersion = old?.shotText ? old.shotVersion : shot.version;

  const failedNote =
    shot.status === 'error' && last?.status === 'error'
      ? `Take ${lastIndex + 1} failed: ${last.error ?? 'no reason given'}.` +
        (approvable >= 0 ? ` Take ${approvable + 1} can be approved.` : '')
      : null;

  return (
    <Paper
      variant="outlined"
      sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}
    >
      <Stack
        direction="row"
        spacing={1.5}
        sx={{ alignItems: 'center', px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider' }}
      >
        <Typography variant="h5" component="h2">{`Shot ${shot.n}`}</Typography>
        <Chip
          label={[`${shot.duration} s`, shot.shotType?.replace('_', ' ')]
            .filter(Boolean)
            .join(' · ')}
          size="small"
        />
        <Chip
          icon={
            // In the header "Done" is a plain fact (a check), approval has its own chip.
            shot.status === 'done' ? <DoneIcon /> : <ShotStatusIcon shot={shot} inherit />
          }
          label={shotStatusText(shot, now)}
          size="small"
          variant="outlined"
          color={STATUS_COLOR[shot.status]}
        />
        {approvedNumber > 0 && (
          <Chip
            icon={<CheckIcon />}
            label={`Approved · take ${approvedNumber}`}
            size="small"
            color="success"
          />
        )}
        {onPreviewFromHere && (
          <Hint title="Play the scene preview starting at this shot">
            <Button size="small" startIcon={<PlayIcon />} onClick={onPreviewFromHere}>
              Preview from here
            </Button>
          </Hint>
        )}
        {nav && (
          <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto !important' }}>
            {`${shot.n} / ${nav.total}`}
          </Typography>
        )}
      </Stack>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(220px, 2fr) minmax(0, 3fr)',
        }}
      >
        <Stack
          sx={{
            minHeight: 0,
            borderRight: 1,
            borderColor: 'divider',
          }}
        >
          {/* The frame takes all the height the actions below leave and keeps 9:16. The actions keep
              one height (hints are tooltips, takes scroll sideways), so the frame does not jump. */}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              containerType: 'size',
              display: 'grid',
              placeItems: 'center',
              p: 2,
              bgcolor: 'action.hover',
            }}
          >
            <Box
              sx={{
                width: 'min(100cqw, 100cqh * 9 / 16)',
                aspectRatio: '9 / 16',
                bgcolor: 'background.paper',
                borderRadius: 1,
                overflow: 'hidden',
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
              }}
            >
              {viewing?.status === 'done' && viewing.imageUrl ? (
                <Hint block title="Open full screen">
                  <ButtonBase
                    aria-label={`Open take ${viewingNumber} full screen`}
                    onClick={(event) =>
                      void event.currentTarget.querySelector('img')?.requestFullscreen()
                    }
                    sx={{ width: '100%', height: '100%', cursor: 'zoom-in' }}
                  >
                    <Box
                      component="img"
                      src={viewing.imageUrl}
                      alt={`Take ${viewingNumber}`}
                      sx={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        '&:fullscreen': { objectFit: 'contain', bgcolor: 'black' },
                      }}
                    />
                  </ButtonBase>
                </Hint>
              ) : (
                <Stack spacing={1.5} sx={{ alignItems: 'center', p: 2 }}>
                  {inWork && <CircularProgress size={28} />}
                  <Typography color="text.secondary">
                    {emptyFrameText(shot, viewing, viewingNumber, awaiting, now)}
                  </Typography>
                </Stack>
              )}
            </Box>
          </Box>
          <Stack spacing={1.5} sx={{ p: 2, flexShrink: 0, borderTop: 1, borderColor: 'divider' }}>
            <TakeStrip
              takes={shot.takes}
              selectedId={viewing?.id}
              approvedId={shot.approvedTakeId}
              onSelect={setPickedId}
              pending={
                awaiting
                  ? { version: shot.version, selected: onSlot, onSelect: () => setPickedId(NEW) }
                  : undefined
              }
            />
            {/* Approve sits between the shot arrows: approve, then step to the next shot in place. */}
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              {nav && (
                <Hint title="Previous shot (←)">
                  <IconButton
                    aria-label="Previous shot"
                    disabled={!nav.onPrev}
                    onClick={nav.onPrev}
                  >
                    <ChevronLeftIcon />
                  </IconButton>
                </Hint>
              )}
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <ApproveTake shot={shot} take={viewing} refresh={refresh} />
              </Box>
              {nav && (
                <Hint title="Next shot (→)">
                  <IconButton aria-label="Next shot" disabled={!nav.onNext} onClick={nav.onNext}>
                    <ChevronRightIcon />
                  </IconButton>
                </Hint>
              )}
            </Stack>
            <GenerateTake shot={shot} refresh={refresh} first={awaiting} />
          </Stack>
        </Stack>
        <Stack sx={{ minHeight: 0, bgcolor: 'grey.900' }}>
          <Stack
            direction="row"
            sx={{
              alignItems: 'center',
              minHeight: 48,
              px: 2,
              borderBottom: 1,
              borderColor: 'divider',
            }}
          >
            <Typography component="h3" variant="subtitle1" sx={{ flexGrow: 1 }}>
              {editing ? 'Edit shot' : 'Shot details'}
              <Typography component="span" variant="body2" color="text.secondary">
                {` · v${shownVersion}`}
              </Typography>
            </Typography>
            {editing ? (
              drafted && <Chip label="Unsaved draft" size="small" />
            ) : (
              <Hint
                title={
                  active
                    ? 'Editing is available after generation finishes'
                    : 'Change the action or the line'
                }
              >
                <Button startIcon={<EditIcon />} disabled={active} onClick={() => setEditing(true)}>
                  Edit
                </Button>
              </Hint>
            )}
          </Stack>
          <Stack spacing={2} sx={{ minHeight: 0, overflowY: 'auto', p: 2 }}>
            {failedNote && <Alert severity="error">{failedNote}</Alert>}
            {old && (
              <Alert severity="info">
                {old.shotText
                  ? `Take ${viewingNumber} was made for v${old.shotVersion}; this is its text. The shot's current text is v${shot.version}.`
                  : `Take ${viewingNumber} was made for v${old.shotVersion}; it is older than text saving, so that text is lost. Below is the current text (v${shot.version}).`}
              </Alert>
            )}
            {editing ? (
              <ShotEditor
                shot={shot}
                locked={active}
                refresh={refresh}
                onClose={() => setEditing(false)}
              />
            ) : (
              <>
                <Block label="Action">{shown.action}</Block>
                <Block label="Dialogue">
                  {shown.line ? (
                    <>
                      <b>{`${nameOf(shown.line.speaker)}:`}</b>
                      {` “${shown.line.text}”`}
                    </>
                  ) : (
                    'No dialogue'
                  )}
                </Block>
              </>
            )}
            {shot.setting && <Block label="Setting">{shot.setting}</Block>}
            <Divider />
            <Stack direction="row" spacing={4}>
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Cast from database
                </Typography>
                <Stack direction="row" spacing={1}>
                  {shot.characters.map((id) => {
                    const character = CHARACTERS.find((candidate) => candidate.id === id);

                    // Focusable, so the description is reachable from the keyboard too.
                    return (
                      <Tooltip
                        key={id}
                        title={character ? `${character.look}; ${character.outfit}` : ''}
                      >
                        <Chip label={character?.name ?? id} size="small" tabIndex={0} />
                      </Tooltip>
                    );
                  })}
                </Stack>
              </Box>
              <Box>
                <Typography variant="overline" color="text.secondary">
                  Extras
                </Typography>
                <Typography>{shot.extras.length > 0 ? shot.extras.join(', ') : 'None'}</Typography>
              </Box>
            </Stack>
            <Box
              component="details"
              sx={{
                ...block,
                p: 0,
                '&[open] .chevron': { transform: 'rotate(180deg)' },
              }}
            >
              <Box
                component="summary"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  px: 1.5,
                  py: 1.25,
                  cursor: 'pointer',
                  listStyle: 'none',
                  '&::-webkit-details-marker': { display: 'none' },
                }}
              >
                <Typography component="span">Image prompt</Typography>
                <Typography component="span" color="text.secondary" sx={{ flexGrow: 1, ml: 0.75 }}>
                  {`· v${shownVersion}`}
                </Typography>
                <ExpandMoreIcon className="chevron" />
              </Box>
              <Typography
                component="pre"
                variant="body2"
                sx={{ whiteSpace: 'pre-wrap', m: 0, px: 1.5, pb: 1.5 }}
              >
                {buildImagePrompt(shown, CHARACTERS)}
              </Typography>
            </Box>
          </Stack>
        </Stack>
      </Box>
    </Paper>
  );
}
