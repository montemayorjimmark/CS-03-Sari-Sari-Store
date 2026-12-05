
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { createProductStore } from '../src/db/products.js';
import { createSalesStore } from '../src/db/sales.js';

test('an insufficient-stock sale leaves inventory and sales unchanged', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());

  const products = createProductStore(database);
  const sales = createSalesStore(database);

  // Create a product with 3 units in stock.
  const product = products.create({
    name: 'Noodles',
    price_centavos: 1500,
    stock_quantity: 3,
  });

  // Attempt to sell 5 units.
  assert.throws(() => sales.recordCashSale({
    items: [
      { product_id: product.id, quantity: 5 },
    ],
  }), { status: 409 });

  // Check that the stock remains unchanged.
  assert.equal(products.find(product.id).stock_quantity, 3);

  // Check that no sale was recorded.
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM sales').get().count, 0);
});
