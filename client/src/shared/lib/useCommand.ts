import { useCallback, useState } from 'react';

// Runs one user command at a time and keeps its failure message for display.
export function useCommand() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (command: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);

    try {
      await command();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }, []);

  return { run, busy, error };
}
