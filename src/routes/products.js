import { Router } from 'express';
import { requireOwner } from './accounts.js';

export function createProductRouter(products) {
  const router = Router();

  router.param('id', (_request, response, next, value) => {
    const id = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1) {
      return response.status(400).json({ error: 'Enter a valid product ID.' });
    }
    next();
  });

  router.get('/', (_request, response) => response.json(products.list()));
  router.get('/archived', requireOwner, (_request, response) => response.json(products.list(true)));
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
  router.delete('/:id', (request, response) => {
    if (!products.setArchived(Number(request.params.id), true)) {
      return response.status(404).json({ error: 'Product not found.' });
    }
    response.status(204).end();
  });
  router.patch('/:id/restore', (request, response) => {
    if (!products.setArchived(Number(request.params.id), false)) {
      return response.status(404).json({ error: 'Product not found.' });
    }
    response.status(204).end();
  });

  return router;
}
