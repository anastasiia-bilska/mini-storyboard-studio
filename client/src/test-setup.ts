import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest has no globals, so testing-library cannot register its own cleanup.
afterEach(() => {
  cleanup();
  localStorage.clear();
});
