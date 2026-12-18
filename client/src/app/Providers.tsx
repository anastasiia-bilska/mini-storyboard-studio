import type { ReactNode } from 'react';
import { CssBaseline, ThemeProvider, alpha, createTheme } from '@mui/material';

// Dark theme only, no switcher (ADR-009).
const theme = createTheme({
  // The page is darker than the panels, so the list and the shot panel read as separate blocks.
  palette: { mode: 'dark', background: { default: '#0b0b0b', paper: '#1a1a1a' } },
  components: {
    // The standard dark alerts are nearly the page colour: give them a tinted fill, a border in the
    // severity colour and plain white text, so they read at a glance.
    MuiAlert: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: {
        root: ({ theme, ownerState }) => {
          const main = theme.palette[ownerState.severity ?? 'info'].main;

          return {
            backgroundColor: alpha(main, 0.16),
            borderColor: main,
            color: theme.palette.text.primary,
          };
        },
      },
    },
  },
});

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
