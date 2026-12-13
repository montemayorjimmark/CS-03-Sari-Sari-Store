import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createUtangStore } from '../db/utang.js';
import { SaleError } from '../db/sales.js';

export function createXenditCheckout(database, {
  key = process.env.XENDIT_TEST_KEY,
  token = process.env.XENDIT_WEBHOOK_TOKEN,
  origin = process.env.XENDIT_RETURN_ORIGIN || process.env.RENDER_EXTERNAL_URL,
  send = fetch,
} = {}) {
  const enabled = Boolean(key?.startsWith('xnd_development_') && token && origin?.startsWith('https://'));
  const utang = createUtangStore(database);
  const find = database.prepare('SELECT * FROM utang_checkouts WHERE reference = ?');
  const save = database.prepare('INSERT INTO utang_checkouts VALUES (?, ?, ?, ?)');
  const completed = database.prepare('SELECT 1 FROM utang_payments WHERE sale_id = ? AND request_id = ?');

  function requireEnabled() {
    if (!enabled) throw new SaleError(503, 'Test checkout is unavailable.');
  }

  async function request(path, body) {
    try {
      const result = await send('https://api.xendit.co' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: 'Basic ' + Buffer.from(key + ':').toString('base64'),
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10000),
      });
      if (!result.ok) {
        const error = await result.json().catch(() => null);
        const code = typeof error?.error_code === 'string' && /^[A-Z0-9_]{1,64}$/.test(error.error_code)
          ? ' (' + error.error_code + ')'
          : '';
        console.warn('Xendit test checkout HTTP ' + result.status + code);
        throw new SaleError(502, 'Xendit rejected the test checkout (HTTP ' + result.status + ')' + code + '.');
      }
      return await result.json();
    } catch (error) {
      if (error instanceof SaleError) throw error;
      throw new SaleError(502, 'Xendit test checkout could not respond. Try again.');
    }
  }

  async function start(input) {
    requireEnabled();
    const { sale_id: saleId, amount_centavos: amount } = input ?? {};
    if (!Number.isSafeInteger(saleId) || saleId < 1 || !Number.isSafeInteger(amount) || amount < 100) {
      throw new SaleError(400, 'Choose an utang sale and enter a demo payment of at least PHP 1.');
    }
    if (amount > utang.get(saleId).balance_centavos) {
      throw new SaleError(409, 'Payment exceeds the remaining utang balance.');
    }
    const reference = 'xendit-' + randomUUID();
    const returnUrl = new URL('/payment-return.html', origin);
    returnUrl.searchParams.set('checkout', reference);
    returnUrl.searchParams.set('sale', saleId);
    const session = await request('/sessions', {
      reference_id: reference,
      session_type: 'PAY',
      mode: 'PAYMENT_LINK',
      allow_save_payment_method: 'DISABLED',
      amount: amount / 100,
      currency: 'PHP',
      country: 'PH',
      description: 'CS-03 test payment',
      success_return_url: returnUrl.href,
      cancel_return_url: returnUrl.href,
    });
    const url = URL.parse(session.payment_link_url ?? '');
    if (!/^ps-[a-zA-Z0-9]+$/.test(session.payment_session_id ?? '') || url?.protocol !== 'https:') {
      throw new SaleError(502, 'Xendit did not return a valid test checkout.');
    }
    save.run(reference, saleId, amount, session.payment_session_id);
    return { reference, checkout_url: url.href };
  }

  async function check(reference) {
    requireEnabled();
    const entry = find.get(reference);
    if (!entry) throw new SaleError(404, 'Demo payment not found.');
    const result = { reference, sale_id: entry.sale_id };
    if (completed.get(entry.sale_id, reference)) return { ...result, status: 'COMPLETED' };
    const session = await request('/sessions/' + entry.session_id);
    if (session.reference_id !== reference || session.payment_session_id !== entry.session_id ||
        session.currency !== 'PHP' || Math.round(session.amount * 100) !== entry.amount_centavos) {
      throw new SaleError(502, 'Xendit returned unexpected checkout details.');
    }
    if (session.status === 'COMPLETED') {
      utang.recordPayment(entry.sale_id, { amount_centavos: entry.amount_centavos, request_id: reference });
    }
    return { ...result, status: session.status };
  }

  async function webhook(supplied, event) {
    requireEnabled();
    const actual = Buffer.from(supplied ?? '');
    const expected = Buffer.from(token);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new SaleError(403, 'Invalid webhook token.');
    }
    const reference = event?.data?.reference_id;
    if (event?.event === 'payment_session.completed' && typeof reference === 'string' && find.get(reference)) {
      await check(reference);
    }
  }

  return { enabled, start, check, webhook };
}
