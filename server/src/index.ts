import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';

try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch (err) {
  if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
}

const app = Fastify({ logger: true });
await app.listen({ port: Number(process.env.PORT ?? 3001) });
