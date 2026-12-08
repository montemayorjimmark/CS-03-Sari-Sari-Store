import express from 'express';
import { fileURLToPath } from 'node:url';
import { createInventory } from './inventory.js';

const app = express();
const inventory = createInventory([
  { name: 'Bear Brand Powdered Milk Sachet', price_centavos: 1400, stock_quantity: 15 },
  { name: 'CDO Corned Beef', price_centavos: 5000, stock_quantity: 9 },
  { name: 'Colgate Toothpaste Sachet', price_centavos: 800, stock_quantity: 3 },
  { name: 'Youngstown Sardines', price_centavos: 2400, stock_quantity: 12 },
]);

app.use(express.json());
app.get('/', (_request, response) => {
  response.sendFile(fileURLToPath(new URL('./inventory.html', import.meta.url)));
});
app.get('/api/products', (_request, response) => response.json(inventory.products));
app.post('/api/products', (request, response) => {
  response.status(201).json(inventory.addProduct(request.body));
});
app.post('/api/sales', (request, response) => {
  response.status(201).json(inventory.recordCashSale(request.body));
});

const port = 3001;
app.listen(port, '127.0.0.1', () => console.log(`AI comparison draft: http://127.0.0.1:${port}`));
