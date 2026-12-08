import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { createAccountsStore } from '../src/db/accounts.js';
import { openDatabase } from '../src/db/database.js';

test('the server redirects anonymous visitors and serves the signed-in home page', async (context) => {
  const database = openDatabase(':memory:');
  const owner = { username: 'test-owner', display_name: 'Test Owner', password: 'owner-password-for-test' };
  const ownerAccount = await createAccountsStore(database).createAccount(owner, { firstOwner: true });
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

  const architecture = await fetch(`${baseUrl}/architecture`);
  assert.equal(architecture.status, 200);
  const architecturePage = await architecture.text();
  assert.match(architecturePage, /Sari-Sari Store System Architecture/);
  assert.match(architecturePage, /Record a cash or utang sale/);
  assert.match(architecturePage, /Record a later utang payment/);

  const helper = { username: 'test-helper', display_name: 'Test Helper', password: 'helper-password-for-test', role: 'helper' };
  const json = { 'Content-Type': 'application/json' };
  async function post(path, body, headers = {}) {
    return fetch(baseUrl + path, {
      method: 'POST', headers: { ...json, ...headers }, body: JSON.stringify(body),
    });
  }
  const created = await post('/api/auth/users', helper, { Cookie: cookie });
  assert.equal(created.status, 201);
  const helperAccount = await created.json();
  assert.equal(helperAccount.role, 'helper');
  const helperLogin = await post('/api/auth/login', helper);
  assert.equal(helperLogin.status, 200);
  const helperCookie = helperLogin.headers.get('set-cookie').split(';')[0];
  const helperHeaders = { Cookie: helperCookie };
  assert.equal((await fetch(baseUrl + '/api/products', { headers: helperHeaders })).status, 200);
  assert.equal((await fetch(baseUrl + '/api/reports/sales?period=day&date=2026-12-06', { headers: helperHeaders })).status, 403);
  const exportUrl = baseUrl + '/api/reports/sales.xlsx?period=day&date=2026-12-06';
  assert.equal((await fetch(exportUrl, { headers: helperHeaders })).status, 403);
  const excelReport = await fetch(exportUrl, { headers: { Cookie: cookie } });
  assert.equal(excelReport.status, 200);
  assert.match(excelReport.headers.get('content-disposition'), /^attachment; filename="?sales-2026-12-06\.xlsx"?$/);
  assert.equal(excelReport.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.equal(Buffer.from(await excelReport.arrayBuffer()).subarray(0, 2).toString(), 'PK');
  assert.equal((await post('/api/auth/users', helper, helperHeaders)).status, 403);

  const item = { name: 'Demo item', price_centavos: 1000, stock_quantity: 2 };
  assert.equal((await post('/api/products', item, helperHeaders)).status, 403);
  assert.equal((await post('/api/products', item, { Cookie: cookie, Origin: 'https://example.test' })).status, 403);
  const product = await post('/api/products', item, { Cookie: cookie, Origin: baseUrl });
  assert.equal(product.status, 201);
  const { id } = await product.json();
  assert.equal((await post('/api/sales', { items: [{ product_id: id, quantity: 1 }] }, helperHeaders)).status, 201);
  const ownerHeaders = { Cookie: cookie };
  const change = (path, method, headers = ownerHeaders) => fetch(baseUrl + path, { method, headers });
  assert.equal((await change('/api/products/' + id, 'DELETE', helperHeaders)).status, 403);
  assert.equal((await change('/api/products/' + id, 'DELETE')).status, 204);
  assert.deepEqual(await (await change('/api/products', 'GET', helperHeaders)).json(), []);
  assert.equal((await post('/api/sales', { items: [{ product_id: id, quantity: 1 }] }, helperHeaders)).status, 404);
  const history = await (await change('/api/sales', 'GET', helperHeaders)).json();
  assert.equal(history[0].items[0].product_name, item.name);
  assert.equal((await change('/api/products/archived', 'GET', helperHeaders)).status, 403);
  assert.equal((await change('/api/products/' + id + '/restore', 'PATCH')).status, 204);
  assert.equal((await (await change('/api/products/' + id, 'GET')).json()).stock_quantity, 1);

  assert.equal((await change('/api/auth/users/' + ownerAccount.id, 'DELETE')).status, 409);
  assert.equal((await change('/api/auth/users/' + helperAccount.id, 'DELETE')).status, 204);
  assert.equal((await fetch(baseUrl + '/api/products', { headers: helperHeaders })).status, 401);
  assert.equal((await post('/api/auth/login', helper)).status, 401);
  const disabled = await (await change('/api/auth/users/disabled', 'GET')).json();
  assert.deepEqual(disabled, [helperAccount]);
  assert.equal((await change('/api/auth/users/' + helperAccount.id + '/restore', 'PATCH')).status, 204);
  const restoredLogin = await post('/api/auth/login', helper);
  assert.equal(restoredLogin.status, 200);
  const restoredCookie = restoredLogin.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('/api/auth/logout', {}, { Cookie: restoredCookie })).status, 204);
});
