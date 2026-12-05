import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsStore } from '../src/db/accounts.js';
import { openDatabase } from '../src/db/database.js';
import { seedDemoData } from '../src/db/demo-data.js';

test('demo seed adds the required records once and keeps local changes', async (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  database.exec("INSERT INTO products (name, price_centavos, stock_quantity) VALUES ('Existing item', 100, 8)");
  const password = 'test-fixture-password';
  assert.equal(await seedDemoData(database, { password, now: Date.parse('2026-12-05T17:05:00Z') }), true);
  const count = (table) => database.prepare('SELECT COUNT(*) AS total FROM ' + table).get().total;
  assert.equal(count('users'), 40);
  assert.equal(count('products'), 21);
  assert.equal(count('sales'), 40);
  assert.equal(count('sale_items'), 40);
  assert.equal(count('utang_sales'), 20);
  assert.equal(count('utang_payments'), 20);
  const accounts = createAccountsStore(database);
  assert.equal((await accounts.signIn({ username: 'demo-owner-01', password })).user.role, 'owner');
  assert.equal((await accounts.signIn({ username: 'demo-helper-01', password })).user.role, 'helper');
  const credit = database.prepare("SELECT * FROM utang_balances WHERE customer_name = 'Demo Customer 06'").get();
  assert.equal(credit.total_centavos, 10000);
  assert.equal(credit.initial_paid_centavos, 6000);
  assert.equal(credit.balance_centavos, 2000);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM utang_balances WHERE balance_centavos = 0').get().count, 5);
  assert.equal(database.prepare("SELECT stock_quantity FROM products WHERE name = 'Matchbox'").get().stock_quantity, 0);
  assert.equal(database.prepare("SELECT stock_quantity FROM products WHERE name = 'Existing item'").get().stock_quantity, 8);

  database.exec("DELETE FROM users WHERE username = 'demo-helper-02'");
  database.exec("UPDATE products SET stock_quantity = 12 WHERE name = 'Matchbox'");
  assert.equal(await seedDemoData(database), false);
  assert.equal(count('users'), 39);
  assert.equal(count('sales'), 40);
  assert.equal(database.prepare("SELECT stock_quantity FROM products WHERE name = 'Matchbox'").get().stock_quantity, 12);
});
