import { Router } from 'express';

export function createSalesRouter(sales) {
  const router = Router();
  router.get('/', (_request, response) => {
    response.json(sales.listRecentSales());
  });
  router.post('/', (request, response) => {
    response.status(201).json(sales.recordSale(request.body));
  });
  return router;
}
