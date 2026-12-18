import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Root .env (shared with the server); real env vars win.
  const env = loadEnv(mode, '..', '');

  return {
    plugins: [react()],
    server: {
      port: Number(env.CLIENT_PORT || 5173),
      strictPort: true,
      proxy: { '/api': `http://localhost:${env.PORT || 3001}` },
    },
  };
});
