import express from 'express';
import { fileURLToPath } from 'node:url';
import { createProductStore, ProductInputError } from './db/products.js';
import { createSalesStore, SaleError } from './db/sales.js';
import { createUtangStore } from './db/utang.js';
import { createReportsStore, ReportPeriodError } from './db/reports.js';
import { createProductRouter } from './routes/products.js';
import { createSalesRouter } from './routes/sales.js';
import { createUtangRouter } from './routes/utang.js';
import { createReportsRouter } from './routes/reports.js';
import { BarcodeLookupError, createBarcodeLookup } from './services/barcode.js';

export function createApp(database, { lookupBarcode = createBarcodeLookup() } = {}) {
  const app = express();
  const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

  app.use(express.json());
  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });
  app.get('/api/barcodes/:code', async (request, response) => {
    const product = await lookupBarcode(request.params.code);
    if (!product) {
      return response.status(404).json({ error: 'No product name found. Enter it manually.' });
    }
    response.json(product);
  });
  app.use('/api/products', createProductRouter(createProductStore(database)));
  app.use('/api/sales', createSalesRouter(createSalesStore(database)));
  app.use('/api/utang', createUtangRouter(createUtangStore(database)));
  app.use('/api/reports', createReportsRouter(createReportsStore(database)));
  app.use('/api', handleApiError);
  app.get('/vendor/chart.js', (_request, response) => {
    response.sendFile(fileURLToPath(new URL('../node_modules/chart.js/dist/chart.umd.min.js', import.meta.url)));
  });
  app.use(express.static(publicDirectory));

  return app;
}

function handleApiError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof SaleError || error instanceof BarcodeLookupError) {
    return response.status(error.status).json({ error: error.message });
  }
  if (error instanceof ProductInputError || error instanceof ReportPeriodError) {
    return response.status(400).json({ error: error.message });
  }
  if (error.type === 'entity.parse.failed') {
    return response.status(400).json({ error: 'Send a valid JSON request body.' });
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ error: 'The request body is too large.' });
  }
  console.error(error);
  response.status(500).json({ error: 'The server could not complete the request.' });
}
