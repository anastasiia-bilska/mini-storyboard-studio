import { Button, Stack, Typography } from '@mui/material';
import type { TakeView } from './pickViewingTake';

type Props = {
  takes: TakeView[];
  selectedId: string | undefined;
  onSelect: (takeId: string) => void;
};

export function TakeStrip({ takes, selectedId, onSelect }: Props) {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {takes.map((t, i) => (
        <Button
          key={t.id}
          size="small"
          variant={t.id === selectedId ? 'contained' : 'outlined'}
          color={t.status === 'error' ? 'error' : 'primary'}
          aria-pressed={t.id === selectedId}
          onClick={() => onSelect(t.id)}
        >
          Take {i + 1}
          {t.beforeEdit && (
            <Typography component="span" variant="caption" sx={{ ml: 0.75 }}>
              Before edit
            </Typography>
          )}
        </Button>
      ))}
    </Stack>
  );
}
