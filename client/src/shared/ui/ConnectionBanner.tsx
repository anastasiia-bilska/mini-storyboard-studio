import { Alert, Box } from '@mui/material';

// The slot keeps its height when hidden, so the page does not jump (ADR-002 / design 08).
export function ConnectionBanner({ offline }: { offline: boolean }) {
  return (
    <Box sx={{ height: 48 }}>
      {offline && <Alert severity="warning">No connection to the server, retrying…</Alert>}
    </Box>
  );
}
