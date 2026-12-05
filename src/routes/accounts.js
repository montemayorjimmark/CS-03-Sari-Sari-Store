import { Router } from 'express';

const cookieName = 'cs03_session';
const windowMs = 15 * 60 * 1000;

function sessionToken(request) {
  const cookies = request.get('cookie') ?? '';
  for (const cookie of cookies.split(';')) {
    const [key, value] = cookie.trim().split('=');
    if (key === cookieName && /^[A-Za-z0-9_-]{43}$/.test(value ?? '')) return value;
  }
  return undefined;
}

export function attachUser(accounts) {
  return (request, _response, next) => {
    request.user = accounts.sessionUser(sessionToken(request));
    next();
  };
}

export function requireUser(request, response, next) {
  if (!request.user) return response.status(401).json({ error: 'Sign in to continue.' });
  next();
}

export function requireOwner(request, response, next) {
  if (request.user?.role !== 'owner') {
    return response.status(403).json({ error: 'Only a store owner can do this.' });
  }
  next();
}

export function restrictCrossOriginWrites(request, response, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();
  const origin = request.get('origin');
  if (request.get('sec-fetch-site') === 'cross-site' || (origin && !originMatchesHost(origin, request.get('host')))) {
    return response.status(403).json({ error: 'Open the store app directly and try again.' });
  }
  next();
}

function originMatchesHost(origin, host) {
  try {
    const url = new URL(origin);
    return ['http:', 'https:'].includes(url.protocol) && url.host === host?.toLowerCase();
  } catch {
    return false;
  }
}

export function createAccountsRouter(accounts, { secureCookies }) {
  const router = Router();
  const attempts = new Map();
  const cookieOptions = { path: '/', httpOnly: true, sameSite: 'strict', secure: secureCookies };

  router.post('/login', async (request, response) => {
    const key = request.ip ?? 'unknown';
    const now = Date.now();
    let attempt = attempts.get(key);
    if (!attempt || attempt.expires <= now) {
      for (const [ip, entry] of attempts) {
        if (entry.expires <= now) attempts.delete(ip);
      }
      if (attempts.size >= 1000) return response.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
      attempt = { count: 0, expires: now + windowMs };
      attempts.set(key, attempt);
    }
    if (attempt.count >= 15) return response.status(429).json({ error: 'Too many sign-in attempts. Try again later.' });
    attempt.count++;
    const { user, token, maxAge } = await accounts.signIn(request.body);
    attempts.delete(key);
    accounts.signOut(sessionToken(request));
    response.cookie(cookieName, token, { ...cookieOptions, maxAge }).json(user);
  });

  router.get('/me', requireUser, (request, response) => response.json(request.user));
  router.post('/logout', (request, response) => {
    accounts.signOut(sessionToken(request));
    response.clearCookie(cookieName, cookieOptions).status(204).end();
  });
  router.use('/users', requireUser, requireOwner);
  router.param('id', (_request, response, next, value) => {
    const id = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) || id < 1) {
      return response.status(400).json({ error: 'Enter a valid account ID.' });
    }
    next();
  });
  router.get('/users', (_request, response) => response.json(accounts.list()));
  router.get('/users/disabled', (_request, response) => response.json(accounts.list(true)));
  router.post('/users', async (request, response) => {
    response.status(201).json(await accounts.createAccount(request.body));
  });
  router.delete('/users/:id', (request, response) => {
    accounts.setDisabled(Number(request.params.id), true, request.user.id);
    response.status(204).end();
  });
  router.patch('/users/:id/restore', (request, response) => {
    accounts.setDisabled(Number(request.params.id), false, request.user.id);
    response.status(204).end();
  });
  return router;
}
