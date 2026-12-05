import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { createProductStore } from '../src/db/products.js';
import { createSalesStore } from '../src/db/sales.js';

test('a cash sale saves inventory prices, quantities, and the stock deduction', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const sales = createSalesStore(database);
  const noodles = products.create({ name: 'Noodles', price_centavos: 1500, stock_quantity: 10 });
  const soap = products.create({ name: 'Soap', price_centavos: 2500, stock_quantity: 1 });

  const sale = sales.recordCashSale({ items: [
    { product_id: noodles.id, quantity: 3, unit_price_centavos: 1 },
    { product_id: soap.id, quantity: 1 },
  ] });

  assert.equal(sale.total_centavos, 7000);
  assert.equal(sale.items[0].unit_price_centavos, 1500);
  assert.equal(sale.items[1].product_name, 'Soap');
  assert.equal(products.find(noodles.id).stock_quantity, 7);
  assert.equal(products.find(soap.id).stock_quantity, 0);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM sale_items').get().count, 2);
});

test('invalid sales input never creates a sale', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const sales = createSalesStore(database);

  for (const items of [[], [{ product_id: 1, quantity: 0 }], [{ product_id: 1, quantity: 1.5 }]]) {
    assert.throws(() => sales.recordCashSale({ items }), { status: 400 });
  }
  assert.throws(() => sales.recordCashSale({ items: [{ product_id: 1, quantity: 1 }] }), { status: 404 });
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM sales').get().count, 0);
});

test('the latest sale appears first and history keeps the prices used at checkout', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const sales = createSalesStore(database);
  const product = products.create({ name: 'Noodles', price_centavos: 1500, stock_quantity: 4 });
  const items = [{ product_id: product.id, quantity: 1 }];
  const earlier = sales.recordCashSale({ items, expected_total_centavos: 1500 });

  products.update(product.id, { name: 'Instant noodles', price_centavos: 1600, stock_quantity: 3 });
  assert.throws(() => sales.recordCashSale({ items, expected_total_centavos: 1500 }), { status: 409 });
  const latest = sales.recordCashSale({ items, expected_total_centavos: 1600 });

  assert.deepEqual(sales.listRecentSales(), [latest, earlier]);
  assert.equal(sales.listRecentSales()[1].items[0].product_name, 'Noodles');
  assert.equal(products.find(product.id).stock_quantity, 2);
});

test('a write failure rolls back the sale and earlier stock deductions', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const sales = createSalesStore(database);
  const noodles = products.create({ name: 'Noodles', price_centavos: 1500, stock_quantity: 10 });
  const soap = products.create({ name: 'Soap', price_centavos: 2500, stock_quantity: 2 });
  database.exec(`
    CREATE TRIGGER reject_soap_item BEFORE INSERT ON sale_items
    WHEN NEW.product_name = 'Soap'
    BEGIN
      SELECT RAISE(ABORT, 'Simulated write failure');
    END;
  `);

  assert.throws(() => sales.recordCashSale({ items: [
    { product_id: noodles.id, quantity: 3 },
    { product_id: soap.id, quantity: 1 },
  ] }), /Simulated write failure/);
  assert.equal(products.find(noodles.id).stock_quantity, 10);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM sales').get().count, 0);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM sale_items').get().count, 0);
});
