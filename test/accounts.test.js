import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { createAccountsStore } from '../src/db/accounts.js';

test('accounts store salted password hashes and issue expiring, revocable sessions', async (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  let clock = 0;
  const accounts = createAccountsStore(database, { now: () => clock });
  const owner = { username: '  OWNER  ', display_name: 'Demo Owner', password: 'private-test-password' };
  const created = await accounts.createAccount(owner, { firstOwner: true });
  assert.deepEqual(created, { id: 1, username: 'owner', display_name: 'Demo Owner', role: 'owner' });
  const helper = await accounts.createAccount({ ...owner, username: 'helper', role: 'helper' });
  assert.equal(helper.role, 'helper');
  const hashes = database.prepare('SELECT password_salt, password_hash FROM users ORDER BY id').all();
  assert.notEqual(hashes[0].password_salt, hashes[1].password_salt);
  assert.notEqual(hashes[0].password_hash, hashes[1].password_hash);
  assert.notEqual(hashes[0].password_hash, owner.password);

  await assert.rejects(accounts.signIn({ username: 'owner', password: 'wrong' }), { status: 401 });
  const session = await accounts.signIn(owner);
  assert.deepEqual({ ...accounts.sessionUser(session.token) }, created);
  const stored = database.prepare('SELECT token_hash FROM sessions').get();
  assert.notEqual(stored.token_hash, session.token);
  accounts.signOut(session.token);
  assert.equal(accounts.sessionUser(session.token), undefined);

  const another = await accounts.signIn(owner);
  clock += another.maxAge;
  assert.equal(accounts.sessionUser(another.token), undefined);
});
