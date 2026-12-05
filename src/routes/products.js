import { Router } from 'express';
import { ProductInputError } from '../db/products.js';

export function createProductRouter(products) {
  const router = Router();

  router.param('id', (_request, response, next, value) => {
    const id = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1) {
      return response.status(400).json({ error: 'Enter a valid product ID.' });
    }
    next();
  });

  router.get('/', (_request, response) => {
    response.json(products.list());
  });
  router.get('/:id', (request, response) => {
    const product = products.find(Number(request.params.id));
    if (!product) return response.status(404).json({ error: 'Product not found.' });
    response.json(product);
  });
  router.post('/', (request, response) => {
    response.status(201).json(products.create(request.body));
  });
  router.put('/:id', (request, response) => {
    const product = products.update(Number(request.params.id), request.body);
    if (!product) return response.status(404).json({ error: 'Product not found.' });
    response.json(product);
  });

  return router;
}

export function handleApiError(error, _request, response, next) {
  if (response.headersSent) return next(error);
  if (error instanceof ProductInputError) {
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
