import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { createAccountsStore } from '../src/db/accounts.js';
import { openDatabase } from '../src/db/database.js';

test('the server redirects anonymous visitors and serves the signed-in home page', async (context) => {
  const database = openDatabase(':memory:');
  const owner = { username: 'test-owner', display_name: 'Test Owner', password: 'owner-password-for-test' };
  await createAccountsStore(database).createAccount(owner, { firstOwner: true });
  const server = createApp(database, { secureCookies: false }).listen(0, '127.0.0.1');
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    database.close();
  });
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const anonymous = await fetch(`${baseUrl}/`, { redirect: 'manual' });
  assert.equal(anonymous.status, 302);
  assert.equal(anonymous.headers.get('location'), '/login.html');
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(owner),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const home = await fetch(`${baseUrl}/`, { headers: { Cookie: cookie } });
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Sari-Sari Store Inventory and Utang Ledger/);

  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  const helper = { username: 'test-helper', display_name: 'Test Helper', password: 'helper-password-for-test', role: 'helper' };
  const json = { 'Content-Type': 'application/json' };
  async function post(path, body, headers = {}) {
    return fetch(baseUrl + path, {
      method: 'POST', headers: { ...json, ...headers }, body: JSON.stringify(body),
    });
  }
  const created = await post('/api/auth/users', helper, { Cookie: cookie });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).role, 'helper');
  const helperLogin = await post('/api/auth/login', helper);
  assert.equal(helperLogin.status, 200);
  const helperCookie = helperLogin.headers.get('set-cookie').split(';')[0];
  const helperHeaders = { Cookie: helperCookie };
  assert.equal((await fetch(baseUrl + '/api/products', { headers: helperHeaders })).status, 200);
  assert.equal((await fetch(baseUrl + '/api/reports/sales?period=day&date=2026-12-06', { headers: helperHeaders })).status, 403);
  assert.equal((await post('/api/auth/users', helper, helperHeaders)).status, 403);

  const item = { name: 'Demo item', price_centavos: 1000, stock_quantity: 2 };
  assert.equal((await post('/api/products', item, helperHeaders)).status, 403);
  assert.equal((await post('/api/products', item, { Cookie: cookie, Origin: 'https://example.test' })).status, 403);
  const product = await post('/api/products', item, { Cookie: cookie, Origin: baseUrl });
  assert.equal(product.status, 201);
  const { id } = await product.json();
  assert.equal((await post('/api/sales', { items: [{ product_id: id, quantity: 1 }] }, helperHeaders)).status, 201);
  assert.equal((await post('/api/auth/logout', {}, helperHeaders)).status, 204);
  assert.equal((await fetch(baseUrl + '/api/products', { headers: helperHeaders })).status, 401);
});
