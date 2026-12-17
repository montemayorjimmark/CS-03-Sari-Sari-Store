import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createUtangStore } from '../db/utang.js';
import { createSalesStore, SaleError } from '../db/sales.js';

class CheckoutRequestError extends SaleError {
  constructor(providerStatus, code) {
    super(502, 'Xendit rejected the test checkout (HTTP ' + providerStatus + ')' + code + '.');
    this.providerStatus = providerStatus;
  }
}

export const demoPaymentMethods = [
  { code: 'GCASH', label: 'GCash' },
  { code: 'PAYMAYA', label: 'Maya' },
  { code: 'GRABPAY', label: 'GrabPay' },
];

export function createXenditCheckout(database, {
  key = process.env.XENDIT_TEST_KEY,
  token = process.env.XENDIT_WEBHOOK_TOKEN,
  origin = process.env.XENDIT_RETURN_ORIGIN || process.env.RENDER_EXTERNAL_URL,
  send = fetch,
  simulation = process.env.DEMO_PAYMENT_SIMULATION === 'true',
} = {}) {
  const providerEnabled = Boolean(key?.startsWith('xnd_development_') && token && origin?.startsWith('https://'));
  const enabled = simulation || providerEnabled;
  const utang = createUtangStore(database);
  const sales = createSalesStore(database);
  const findSale = database.prepare('SELECT * FROM sales_checkouts WHERE reference = ?');
  const saveSale = database.prepare('INSERT INTO sales_checkouts (reference, amount_centavos, items_json, session_id) VALUES (?, ?, ?, ?)');
  const find = database.prepare('SELECT * FROM utang_checkouts WHERE reference = ?');
  const save = database.prepare('INSERT INTO utang_checkouts VALUES (?, ?, ?, ?)');
  const completed = database.prepare('SELECT 1 FROM utang_payments WHERE sale_id = ? AND request_id = ?');

  const setUtangSimulation = database.prepare('UPDATE utang_checkouts SET session_id = ? WHERE reference = ? AND session_id = ?');
  const setSaleSimulation = database.prepare('UPDATE sales_checkouts SET session_id = ? WHERE reference = ? AND session_id = ?');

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
        throw new CheckoutRequestError(result.status, code);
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
    const { reference, sessionId, checkoutUrl } = await openCheckout(amount, input?.channel, saleId);
    save.run(reference, saleId, amount, sessionId);
    return { reference, checkout_url: checkoutUrl };
  }

  async function startSale(input) {
    requireEnabled();
    const { total, saleItems } = sales.quoteSale(input);
    if (total < 100) throw new SaleError(400, 'The demo sale total must be at least PHP 1.');
    const { reference, sessionId, checkoutUrl } = await openCheckout(total, input?.channel);
    const items = saleItems.map(({ product_id, quantity }) => ({ product_id, quantity }));
    saveSale.run(reference, total, JSON.stringify(items), sessionId);
    return { reference, checkout_url: checkoutUrl };
  }

  async function openCheckout(amount, channel, saleId) {
    if (channel !== undefined && !demoPaymentMethods.some((method) => method.code === channel)) {
      throw new SaleError(400, 'Choose GCash, Maya, or GrabPay for the demo payment.');
    }
    const reference = (simulation ? 'sim-' : 'xendit-') + randomUUID();
    const returnUrl = new URL('/payment-return.html', simulation ? 'https://example.invalid' : origin);
    returnUrl.searchParams.set('checkout', reference);
    if (saleId === undefined) returnUrl.searchParams.set('flow', 'sales');
    else returnUrl.searchParams.set('sale', saleId);
    if (simulation) {
      returnUrl.pathname = '/payment-simulation.html';
      if (channel) returnUrl.searchParams.set('wallet', channel);
      return { reference, sessionId: simulationId(reference, 'ACTIVE'), checkoutUrl: returnUrl.pathname + returnUrl.search };
    }
    let session;
    try {
      session = await request('/sessions', {
        reference_id: reference,
        session_type: 'PAY',
        mode: 'PAYMENT_LINK',
        allow_save_payment_method: 'DISABLED',
        ...(channel === undefined ? {} : { allowed_payment_channels: [channel] }),
        amount: amount / 100,
        currency: 'PHP',
        country: 'PH',
        description: 'CS-03 test payment',
        success_return_url: returnUrl.href,
        cancel_return_url: returnUrl.href,
      });
    } catch (error) {
      if (!(error instanceof CheckoutRequestError) || error.providerStatus !== 403) throw error;
      return openInvoice(reference, amount, channel, returnUrl.href);
    }
    const url = URL.parse(session.payment_link_url ?? '');
    if (!/^ps-[a-zA-Z0-9]+$/.test(session.payment_session_id ?? '') || url?.protocol !== 'https:') {
      throw new SaleError(502, 'Xendit did not return a valid test checkout.');
    }
    return { reference, sessionId: session.payment_session_id, checkoutUrl: url.href };
  }

  async function openInvoice(reference, amount, channel, returnUrl) {
    const invoice = await request('/v2/invoices', {
      external_id: reference,
      amount: amount / 100,
      currency: 'PHP',
      description: 'CS-03 test payment',
      invoice_duration: 1800,
      success_redirect_url: returnUrl,
      failure_redirect_url: returnUrl,
      ...(channel === undefined ? {} : { payment_methods: [channel] }),
    });
    const url = URL.parse(invoice.invoice_url ?? '');
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(invoice.id ?? '') || url?.protocol !== 'https:') {
      throw new SaleError(502, 'Xendit did not return a valid test payment link.');
    }
    return { reference, sessionId: 'invoice:' + invoice.id, checkoutUrl: url.href };
  }

  async function check(reference) {
    const entry = find.get(reference);
    const saleEntry = entry ? undefined : findSale.get(reference);
    if (!entry && !saleEntry) throw new SaleError(404, 'Demo payment not found.');
    if (saleEntry) {
      if (saleEntry.sale_id) return { reference, sale_id: saleEntry.sale_id, status: 'COMPLETED' };
      const status = await verifiedStatus(saleEntry);
      if (status !== 'COMPLETED') return { reference, status };
      const sale = sales.recordOnlineSale(reference, {
        items: JSON.parse(saleEntry.items_json),
        expected_total_centavos: saleEntry.amount_centavos,
      });
      return { reference, sale_id: sale.id, status };
    }
    const result = { reference, sale_id: entry.sale_id };
    if (completed.get(entry.sale_id, reference)) return { ...result, status: 'COMPLETED' };
    const status = await verifiedStatus(entry);
    if (status === 'COMPLETED') {
      utang.recordPayment(entry.sale_id, { amount_centavos: entry.amount_centavos, request_id: reference });
    }
    return { ...result, status };
  }

  function simulationId(reference, status) {
    return 'simulation:' + reference + ':' + status;
  }

  function getSimulation(reference) {
    const entry = find.get(reference) ?? findSale.get(reference);
    if (!entry?.session_id.startsWith('simulation:')) throw new SaleError(404, 'Demo checkout not found.');
    return { amount_centavos: entry.amount_centavos, status: entry.session_id.split(':').at(-1) };
  }

  function decideSimulation(reference, status) {
    if (!simulation) throw new SaleError(404, 'Payment simulation is disabled.');
    if (!['COMPLETED', 'FAILED', 'CANCELED'].includes(status)) {
      throw new SaleError(400, 'Choose a simulation outcome.');
    }
    const pending = simulationId(reference, 'ACTIVE');
    const decided = simulationId(reference, status);
    if (setUtangSimulation.run(decided, reference, pending).changes ||
        setSaleSimulation.run(decided, reference, pending).changes) return;
    const entry = find.get(reference) ?? findSale.get(reference);
    if (entry?.session_id !== decided) throw new SaleError(409, 'This simulation is no longer pending.');
  }

  async function verifiedStatus(entry) {
    if (entry.session_id.startsWith('simulation:')) return entry.session_id.split(':').at(-1);
    if (!providerEnabled) throw new SaleError(503, 'Xendit test checkout is unavailable.');
    if (entry.session_id.startsWith('invoice:')) {
      const id = entry.session_id.slice('invoice:'.length);
      const invoice = await request('/v2/invoices/' + encodeURIComponent(id));
      if (invoice.external_id !== entry.reference || invoice.id !== id ||
          invoice.currency !== 'PHP' || Math.round(invoice.amount * 100) !== entry.amount_centavos) {
        throw new SaleError(502, 'Xendit returned unexpected payment link details.');
      }
      if (invoice.status === 'PAID' || invoice.status === 'SETTLED') {
        if (Math.round(invoice.paid_amount * 100) !== entry.amount_centavos) {
          throw new SaleError(502, 'The confirmed amount does not match the payment link.');
        }
        return 'COMPLETED';
      }
      return invoice.status === 'PENDING' ? 'ACTIVE' : invoice.status;
    }
    const session = await request('/sessions/' + entry.session_id);
    if (session.reference_id !== entry.reference || session.payment_session_id !== entry.session_id ||
        session.currency !== 'PHP' || Math.round(session.amount * 100) !== entry.amount_centavos) {
      throw new SaleError(502, 'Xendit returned unexpected checkout details.');
    }
    return session.status;
  }

  async function webhook(supplied, event) {
    if (!providerEnabled) throw new SaleError(503, 'Xendit test checkout is unavailable.');
    const actual = Buffer.from(supplied ?? '');
    const expected = Buffer.from(token);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new SaleError(403, 'Invalid webhook token.');
    }
    const reference = event?.event === 'payment_session.completed'
      ? event.data?.reference_id
      : ['PAID', 'SETTLED'].includes(event?.status) ? event.external_id : undefined;
    if (typeof reference === 'string' && (find.get(reference) || findSale.get(reference))) {
      await check(reference);
    }
  }

  return { enabled, simulation, start, startSale, check, webhook, getSimulation, decideSimulation };
}
