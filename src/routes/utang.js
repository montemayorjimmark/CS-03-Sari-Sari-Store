import { Router } from 'express';

export function createUtangRouter(utang) {
  const router = Router();

  router.param('id', (_request, response, next, value) => {
    const id = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1) {
      return response.status(400).json({ error: 'Enter a valid utang sale ID.' });
    }
    next();
  });

  router.get('/', (_request, response) => response.json(utang.list()));
  router.get('/:id', (request, response) => response.json(utang.get(Number(request.params.id))));
  router.post('/:id/payments', (request, response) => {
    if (typeof request.body?.request_id === 'string' && /^(xendit|sim)-/.test(request.body.request_id)) {
      return response.status(400).json({ error: 'Enter a valid manual payment request ID.' });
    }
    response.status(201).json(utang.recordPayment(Number(request.params.id), request.body));
  });

  return router;
}
