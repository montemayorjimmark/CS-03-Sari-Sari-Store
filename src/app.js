import express from 'express';
import { fileURLToPath } from 'node:url';

export function createApp() {
  const app = express();
  const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

  app.use(express.json());
  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });
  app.use(express.static(publicDirectory));

  return app;
}
