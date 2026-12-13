import { withWriteTransaction } from './database.js';
import { SaleError } from './sales.js';

export function createUtangStore(database) {
  const list = database.prepare(`
    SELECT * FROM utang_balances
    ORDER BY (balance_centavos > 0) DESC, created_at DESC, sale_id DESC
  `);
  const find = database.prepare('SELECT * FROM utang_balances WHERE sale_id = ?');
  const payments = database.prepare(`
    SELECT payment.id, payment.amount_centavos, payment.created_at,
      checkout.reference AS online_reference
    FROM utang_payments AS payment
    LEFT JOIN utang_checkouts AS checkout
      ON checkout.sale_id = payment.sale_id AND checkout.reference = payment.request_id
    WHERE payment.sale_id = ? ORDER BY payment.id
  `);
  const findPayment = database.prepare(`
    SELECT id, amount_centavos, created_at FROM utang_payments
    WHERE sale_id = ? AND request_id = ?
  `);
  const addPayment = database.prepare(`
    INSERT INTO utang_payments (sale_id, amount_centavos, request_id)
    VALUES (?, ?, ?)
    RETURNING id, amount_centavos, created_at
  `);

  function getAccount(saleId) {
    const account = find.get(saleId);
    if (!account) throw new SaleError(404, 'Utang sale not found.');
    return account;
  }

  function recordPayment(saleId, input) {
    const { amount_centavos: amount, request_id: requestId } = input ?? {};
    if (!Number.isSafeInteger(amount) || amount < 1) {
      throw new SaleError(400, 'Enter a payment of at least one centavo.');
    }
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(requestId))) {
      throw new SaleError(400, 'Enter a valid payment request ID.');
    }

    return withWriteTransaction(database, () => {
      const account = getAccount(saleId);
      const previous = requestId === undefined ? undefined : findPayment.get(saleId, requestId);
      if (previous) {
        if (previous.amount_centavos !== amount) {
          throw new SaleError(409, 'This payment request ID was already used for a different amount.');
        }
        return { payment: previous, utang: account };
      }
      if (amount > account.balance_centavos) {
        throw new SaleError(409, 'Payment exceeds the remaining utang balance.');
      }

      const payment = addPayment.get(saleId, amount, requestId ?? null);
      return { payment, utang: getAccount(saleId) };
    });
  }

  return {
    list: () => list.all(),
    get: (id) => ({ ...getAccount(id), payments: payments.all(id) }),
    recordPayment,
  };
}
