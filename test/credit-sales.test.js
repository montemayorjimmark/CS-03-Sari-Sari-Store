import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { createProductStore } from '../src/db/products.js';
import { createSalesStore } from '../src/db/sales.js';
import { createUtangStore } from '../src/db/utang.js';

test('a credit sale saves stock, upfront cash, and subsequent payments', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const sales = createSalesStore(database);
  const ledger = createUtangStore(database);
  const product = products.create({ name: 'Noodles', price_centavos: 5000, stock_quantity: 10 });

  const sale = sales.recordSale({
    items: [{ product_id: product.id, quantity: 2 }],
    payment_method: 'utang',
    customer_name: '  Demo customer  ',
    initial_paid_centavos: 6000,
  });
  assert.equal(sale.total_centavos, 10000);
  assert.equal(sale.utang.customer_name, 'Demo customer');
  assert.equal(sale.utang.balance_centavos, 4000);
  assert.equal(products.find(product.id).stock_quantity, 8);

  const partial = ledger.recordPayment(sale.id, { amount_centavos: 2000, request_id: 'partial-1' });
  assert.equal(partial.utang.balance_centavos, 2000);
  const replay = ledger.recordPayment(sale.id, { amount_centavos: 2000, request_id: 'partial-1' });
  assert.equal(replay.payment.id, partial.payment.id);
  assert.equal(replay.utang.balance_centavos, 2000);
  assert.equal(ledger.get(sale.id).payments.length, 1);

  ledger.recordPayment(sale.id, { amount_centavos: 2000 });
  assert.equal(ledger.list()[0].balance_centavos, 0);
  assert.equal(ledger.get(sale.id).payments.length, 2);
  assert.equal(sales.listRecentSales()[0].utang.balance_centavos, 0);
  assert.equal(products.find(product.id).stock_quantity, 8);
});

test('credit checkout requires a customer and an unpaid balance', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const sales = createSalesStore(database);
  const product = products.create({ name: 'Soap', price_centavos: 2000, stock_quantity: 1 });
  const input = {
    items: [{ product_id: product.id, quantity: 1 }],
    payment_method: 'utang',
  };

  assert.throws(() => sales.recordSale(input), { status: 400 });
  assert.throws(() => sales.recordSale({
    ...input, customer_name: 'Demo customer', initial_paid_centavos: 2000,
  }), { status: 400 });
  assert.deepEqual(sales.listRecentSales(), []);
  assert.equal(products.find(product.id).stock_quantity, 1);
  assert.equal(sales.recordSale({ ...input, customer_name: 'Demo customer' }).utang.balance_centavos, 2000);
});

test('the ledger lists unpaid sales first and sorts each group by sale date', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  database.exec(`
    INSERT INTO sales (id, total_centavos, created_at) VALUES
      (1, 5000, '2026-12-04T09:00:00.000Z'),
      (2, 5000, '2026-12-05T09:00:00.000Z'),
      (3, 5000, '2026-12-03T09:00:00.000Z'),
      (4, 5000, '2026-12-06T09:00:00.000Z');
    INSERT INTO utang_sales VALUES
      (1, 'Newer unpaid', 0), (2, 'Older settled', 0),
      (3, 'Older unpaid', 0), (4, 'Newer settled', 0);
    INSERT INTO utang_payments (sale_id, amount_centavos) VALUES (2, 5000), (4, 5000);
  `);
  assert.deepEqual(createUtangStore(database).list().map((sale) => sale.sale_id), [1, 3, 4, 2]);
});
