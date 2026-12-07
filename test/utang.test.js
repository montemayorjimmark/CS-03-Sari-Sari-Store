import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { createProductStore } from '../src/db/products.js';
import { createSalesStore } from '../src/db/sales.js';
import { createUtangStore } from '../src/db/utang.js';

test('a payment above the utang balance leaves the ledger unchanged', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const sales = createSalesStore(database);
  const ledger = createUtangStore(database);
  const product = products.create({ name: 'Noodles', price_centavos: 5000, stock_quantity: 10 });

  const sale = sales.recordSale({
    items: [{ product_id: product.id, quantity: 2 }],
    payment_method: 'utang',
    customer_name: 'Demo customer',
    initial_paid_centavos: 6000,
  });
  const before = ledger.get(sale.id);

  assert.throws(
    () => ledger.recordPayment(sale.id, { amount_centavos: before.balance_centavos + 1 }),
    { status: 409 },
  );
  assert.deepEqual(ledger.get(sale.id), before);
  assert.equal(ledger.get(sale.id).payments.length, 0);
});
