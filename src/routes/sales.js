import { Router } from 'express';
import { SaleError } from '../db/sales.js';

export function createSalesRouter(sales) {
  const router = Router();
  router.get('/', (_request, response) => {
    response.json(sales.listRecentSales());
  });
  router.post('/', (request, response, next) => {
    try {
      response.status(201).json(sales.recordCashSale(request.body));
    } catch (error) {
      if (!(error instanceof SaleError)) return next(error);
      response.status(error.status).json({ error: error.message });
    }
  });
  return router;
}
