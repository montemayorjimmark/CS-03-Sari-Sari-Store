import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { createProductStore, ProductInputError } from '../src/db/products.js';

test('products can be added, listed and edited with integer prices', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const created = products.create({
    name: '  Sardines  ', price_centavos: 2500, stock_quantity: 0,
  });
  assert.equal(created.name, 'Sardines');
  assert.equal(created.stock_quantity, 0);
  const updated = products.update(created.id, {
    name: 'Sardines in tomato sauce', price_centavos: 2650, stock_quantity: 8,
  });
  assert.deepEqual(products.list(), [updated]);
  assert.deepEqual(products.find(created.id), updated);
  assert.equal(updated.price_centavos, 2650);
  assert.equal(updated.stock_quantity, 8);
  assert.equal(products.update(999, updated), undefined);
});

test('invalid product input is rejected without writing a record', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const valid = { name: 'Soap', price_centavos: 1, stock_quantity: 0 };
  for (const invalid of [
    { name: ' ' },
    { price_centavos: 0 },
    { price_centavos: 2.5 },
    { stock_quantity: -1 },
    { stock_quantity: '8' },
    { low_stock_threshold: -1 },
    { low_stock_threshold: null },
    { low_stock_threshold: 1.5 },
  ]) {
    assert.throws(() => products.create({ ...valid, ...invalid }), ProductInputError);
  }
  assert.deepEqual(products.list(), []);
});

test('stock alerts appear at the threshold and clear after restocking', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const details = { name: 'Instant noodles', price_centavos: 1500 };

  const atThreshold = products.create({ ...details, stock_quantity: 3, low_stock_threshold: 3 });
  assert.equal(atThreshold.is_low_stock, true);

  const restocked = products.update(atThreshold.id, { ...details, stock_quantity: 4 });
  assert.equal(restocked.low_stock_threshold, 3);
  assert.equal(restocked.is_low_stock, false);
  assert.equal(products.list()[0].is_low_stock, false);

  const soldOut = products.update(atThreshold.id, { ...details, stock_quantity: 0, low_stock_threshold: 0 });
  assert.equal(soldOut.low_stock_threshold, 0);
  assert.equal(products.find(atThreshold.id).is_low_stock, true);
});
