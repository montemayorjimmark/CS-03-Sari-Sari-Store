import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { withWriteTransaction } from './database.js';

const derive = promisify(scrypt);
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummySalt = randomBytes(16).toString('hex');
const dummyHash = Buffer.alloc(64);
const sessionDuration = 12 * 60 * 60 * 1000;

export class AccountError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function publicUser({ id, username, display_name, role }) {
  return { id, username, display_name, role };
}

export async function hashAccountPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new AccountError(400, 'Use a password of 12-128 characters.');
  }
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64, scryptOptions);
  return { salt, hash: hash.toString('hex') };
}

export function createAccountsStore(database, { now = Date.now } = {}) {
  const findUser = database.prepare('SELECT * FROM users WHERE username = ?');
  const findActiveUser = database.prepare(`
    SELECT * FROM users WHERE username = ? AND id NOT IN (SELECT user_id FROM disabled_users)
  `);
  const listUsers = database.prepare(`
    SELECT id, username, display_name, role FROM users LEFT JOIN disabled_users ON user_id = id
    WHERE (user_id IS NOT NULL) = ? ORDER BY username
  `);
  const findUserById = database.prepare('SELECT id FROM users WHERE id = ?');
  const disableUser = database.prepare('INSERT OR IGNORE INTO disabled_users (user_id) VALUES (?)');
  const restoreUser = database.prepare('DELETE FROM disabled_users WHERE user_id = ?');
  const revokeSessions = database.prepare('DELETE FROM sessions WHERE user_id = ?');
  const findOwner = database.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1");
  const findActiveOwner = database.prepare(`
    SELECT id FROM users WHERE id = ? AND role = 'owner'
      AND id NOT IN (SELECT user_id FROM disabled_users)
  `);
  const insertUser = database.prepare(`
    INSERT INTO users (username, display_name, role, password_salt, password_hash)
    VALUES (?, ?, ?, ?, ?) RETURNING id, username, display_name, role
  `);
  const addSession = database.prepare('INSERT INTO sessions VALUES (?, ?, ?)');
  const deleteExpired = database.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const removeSession = database.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const readSession = database.prepare(`
    SELECT users.id, users.username, users.display_name, users.role
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
      AND users.id NOT IN (SELECT user_id FROM disabled_users)
  `);

  async function createAccount(input, { firstOwner = false } = {}) {
    const username = normalizeUsername(input?.username);
    const displayName = typeof input?.display_name === 'string' ? input.display_name.trim() : '';
    const role = firstOwner ? 'owner' : input?.role;
    const password = input?.password;
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
      throw new AccountError(400, 'Use a 3–32 character username with letters, digits, dots, underscores, or hyphens.');
    }
    if (!displayName || displayName.length > 100) throw new AccountError(400, 'Enter a display name up to 100 characters.');
    if (role !== 'owner' && role !== 'helper') throw new AccountError(400, 'Choose Owner or Helper.');
    const { salt, hash } = await hashAccountPassword(password);
    return withWriteTransaction(database, () => {
      if (firstOwner && findOwner.get()) throw new AccountError(409, 'An owner account already exists.');
      if (findUser.get(username)) throw new AccountError(409, 'That username is already in use.');
      return publicUser(insertUser.get(username, displayName, role, salt, hash));
    });
  }

  async function signIn(input) {
    const username = normalizeUsername(input?.username);
    const password = input?.password;
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username) || typeof password !== 'string' || password.length > 128) {
      throw new AccountError(401, 'Incorrect username or password.');
    }
    const user = findActiveUser.get(username);
    const expected = user ? Buffer.from(user.password_hash, 'hex') : dummyHash;
    const actual = await derive(password, user?.password_salt ?? dummySalt, 64, scryptOptions);
    if (!timingSafeEqual(actual, expected) || !user ||
        findActiveUser.get(username)?.password_hash !== user.password_hash) {
      throw new AccountError(401, 'Incorrect username or password.');
    }
    const token = randomBytes(32).toString('base64url');
    const issuedAt = now();
    deleteExpired.run(issuedAt);
    addSession.run(hashToken(token), user.id, issuedAt + sessionDuration);
    return { user: publicUser(user), token, maxAge: sessionDuration };
  }

  function setDisabled(id, disabled, actingUserId) {
    if (disabled && id === actingUserId) {
      throw new AccountError(409, 'You cannot deactivate the account you are signed in with.');
    }
    withWriteTransaction(database, () => {
      if (!findActiveOwner.get(actingUserId)) throw new AccountError(403, 'Only a store owner can do this.');
      if (!findUserById.get(id)) throw new AccountError(404, 'Account not found.');
      if (disabled) {
        disableUser.run(id);
        revokeSessions.run(id);
      } else {
        restoreUser.run(id);
      }
    });
  }

  return {
    createAccount,
    signIn,
    list: (disabled = false) => listUsers.all(Number(disabled)),
    setDisabled,
    sessionUser: (token) => token ? readSession.get(hashToken(token), now()) : undefined,
    signOut: (token) => { if (token) removeSession.run(hashToken(token)); },
  };
}
