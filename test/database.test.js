import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';

test('the database creates the products table and keeps products when reopened', (context) => {
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'cs03-'));
  context.after(() => rmSync(temporaryDirectory, { recursive: true }));
  const filename = join(temporaryDirectory, 'data', 'store.sqlite');

  const database = openDatabase(filename);
  try {
    database.prepare('INSERT INTO products (name, price_centavos) VALUES (?, ?)')
      .run('Instant noodles', 1350);
    assert.throws(
      () => database.prepare('UPDATE products SET stock_quantity = ?').run(-1),
      /CHECK constraint failed/,
    );
  } finally {
    database.close();
  }

  const reopened = openDatabase(filename);
  try {
    const product = reopened.prepare('SELECT * FROM products WHERE name = ?')
      .get('Instant noodles');
    assert.deepEqual({ ...product }, {
      id: 1,
      name: 'Instant noodles',
      price_centavos: 1350,
      stock_quantity: 0,
      low_stock_threshold: 5,
    });
  } finally {
    reopened.close();
  }
});
