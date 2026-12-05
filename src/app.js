import express from 'express';
import { fileURLToPath } from 'node:url';
import { createProductStore } from './db/products.js';
import { createProductRouter, handleApiError } from './routes/products.js';

export function createApp(database) {
  const app = express();
  const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

  app.use(express.json());
  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });
  app.use('/api/products', createProductRouter(createProductStore(database)));
  app.use('/api', handleApiError);
  app.use(express.static(publicDirectory));

  return app;
}
