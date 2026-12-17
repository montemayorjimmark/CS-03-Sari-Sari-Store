import express from 'express';
import morgan from 'morgan';
import { fileURLToPath } from 'node:url';
import { createProductStore, ProductInputError } from './db/products.js';
import { createSalesStore, SaleError } from './db/sales.js';
import { createUtangStore } from './db/utang.js';
import { createReportsStore, ReportPeriodError } from './db/reports.js';
import { createProductRouter } from './routes/products.js';
import { createSalesRouter } from './routes/sales.js';
import { createUtangRouter } from './routes/utang.js';
import { createXenditCheckout, demoPaymentMethods } from './services/xendit.js';
import { createReportsRouter } from './routes/reports.js';
import { BarcodeLookupError, createBarcodeLookup } from './services/barcode.js';
import { AccountError, createAccountsStore } from './db/accounts.js';
import { attachUser, createAccountsRouter, requireOwner, requireUser, restrictCrossOriginWrites } from './routes/accounts.js';

export function createApp(database, {
  lookupBarcode = createBarcodeLookup(),
  checkout = createXenditCheckout(database),
  secureCookies = process.env.NODE_ENV === 'production',
} = {}) {
  const app = express();
  const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));
  const accounts = createAccountsStore(database);

  app.use(morgan(':method :status :response-time ms'));
  app.use(express.json());
  app.use(attachUser(accounts));
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  }, restrictCrossOriginWrites);
  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' });
  });
  app.use('/api/auth', createAccountsRouter(accounts, { secureCookies }));
  app.post('/api/demo-payments/webhook', async (request, response) => {
    await checkout.webhook(request.get('x-callback-token'), request.body);
    response.sendStatus(204);
  });
  app.use('/api', requireUser);
  app.get('/api/demo-payments', (_request, response) => response.json({ enabled: checkout.enabled, simulation: checkout.simulation, methods: checkout.enabled ? demoPaymentMethods : [] }));
  app.post('/api/demo-payments', async (request, response) => {
    response.status(201).json(await checkout.start(request.body));
  });
  app.post('/api/demo-payments/sales', async (request, response) => {
    response.status(201).json(await checkout.startSale(request.body));
  });
  app.get('/api/demo-payments/:reference/simulation', (request, response) => {
    response.json(checkout.getSimulation(request.params.reference));
  });
  app.post('/api/demo-payments/:reference/simulate', (request, response) => {
    checkout.decideSimulation(request.params.reference, request.body?.status);
    response.sendStatus(204);
  });
  app.post('/api/demo-payments/:reference/check', async (request, response) => {
    response.json(await checkout.check(request.params.reference));
  });
  app.get('/api/barcodes/:code', requireOwner, async (request, response) => {
    const product = await lookupBarcode(request.params.code);
    if (!product) {
      return response.status(404).json({ error: 'No product name found. Enter it manually.' });
    }
    response.json(product);
  });
  app.use('/api/products', (request, response, next) => {
    if (['GET', 'HEAD'].includes(request.method)) return next();
    requireOwner(request, response, next);
  }, createProductRouter(createProductStore(database)));
  app.use('/api/sales', createSalesRouter(createSalesStore(database)));
  app.use('/api/utang', createUtangRouter(createUtangStore(database)));
  app.use('/api/reports', requireOwner, createReportsRouter(createReportsStore(database)));
  app.use('/api', handleApiError);
  app.get(['/architecture', '/architecture.html'], (_request, response) => {
    response.sendFile(fileURLToPath(new URL('../docs/architecture.html', import.meta.url)));
  });
  app.get('/vendor/chart.js', (_request, response) => {
    response.sendFile(fileURLToPath(new URL('../node_modules/chart.js/dist/chart.umd.min.js', import.meta.url)));
  });
  app.get(['/', '/index.html', '/sales.html', '/utang.html', '/reports.html', '/accounts.html'], (request, response, next) => {
    response.set('Cache-Control', 'no-store');
    if (!request.user) return response.redirect('/login.html');
    if (request.user.role !== 'owner' && ['/reports.html', '/accounts.html'].includes(request.path.toLowerCase())) {
      return response.redirect('/');
    }
    next();
  });
  app.use(express.static(publicDirectory));

  return app;
}

function handleApiError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof SaleError || error instanceof BarcodeLookupError || error instanceof AccountError) {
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
