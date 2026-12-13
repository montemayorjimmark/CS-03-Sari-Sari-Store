import { createPagination } from './pagination.js';
import { formatPrice, formatStoreDate, getJson } from './store-client.js';

const saleInput = document.querySelector('#utang-sale');
const listStatus = document.querySelector('#utang-status');
const detail = document.querySelector('#account-detail');
const accountStatus = document.querySelector('#account-status');
const customer = document.querySelector('#utang-customer');
const saleDate = document.querySelector('#utang-sale-date');
const total = document.querySelector('#utang-total');
const upfront = document.querySelector('#utang-upfront');
const balance = document.querySelector('#utang-balance');
const history = document.querySelector('#payment-history');
const historyEmpty = document.querySelector('#payment-history-empty');
const form = document.querySelector('#payment-form');
const amountInput = document.querySelector('#payment-amount');
const recordButton = document.querySelector('#record-payment');
const paymentStatus = document.querySelector('#payment-status');
const pendingPayments = new Map();
const optionDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });
let account;
let payments = [];
const paymentPages = createPagination(document.querySelector('#payment-pages'), renderPayments);
let saving = false;

async function loadLedger() {
  try {
    const sales = await getJson('/api/utang');
    const selected = saleInput.value;
    const options = [new Option('Choose a sale', '')];
    for (const sale of sales) {
      const description = optionDate.format(new Date(sale.created_at)) + ' · ' + sale.customer_name + ' · Sale #' + sale.sale_id + ' · '
        + (sale.balance_centavos > 0 ? formatPrice(sale.balance_centavos) + ' due' : 'Settled');
      options.push(new Option(description, sale.sale_id));
    }
    saleInput.replaceChildren(...options);
    saleInput.value = sales.some((sale) => String(sale.sale_id) === selected) ? selected : '';
    saleInput.disabled = saving || sales.length === 0;
    listStatus.textContent = sales.length === 0 ? 'No utang sales yet.' : '';
  } catch {
    listStatus.textContent = 'Could not load the ledger. Reload this page to try again.';
  }
}

function showAccount(sale) {
  customer.textContent = sale.customer_name + ' · Sale #' + sale.sale_id;
  saleDate.dateTime = sale.created_at;
  saleDate.textContent = formatStoreDate(sale.created_at);
  total.textContent = formatPrice(sale.total_centavos);
  upfront.textContent = formatPrice(sale.initial_paid_centavos);
  balance.textContent = formatPrice(sale.balance_centavos);
  payments = sale.payments;
  renderPayments();
  detail.hidden = false;
  const pending = pendingPayments.get(sale.sale_id);
  form.hidden = sale.balance_centavos === 0 && !pending;
  amountInput.max = ((pending?.amount_centavos ?? sale.balance_centavos) / 100).toFixed(2);
  amountInput.value = pending ? (pending.amount_centavos / 100).toFixed(2) : '';
  amountInput.readOnly = Boolean(pending);
  recordButton.textContent = pending ? 'Retry payment' : 'Record payment';
}

async function loadAccount(id) {
  paymentPages.reset();
  account = undefined;
  detail.hidden = true;
  accountStatus.textContent = id ? 'Loading payments.' : 'Choose a sale to view its balance and payments.';
  if (!id) return;
  try {
    const sale = await getJson('/api/utang/' + id);
    if (saleInput.value !== id) return;
    account = sale;
    showAccount(sale);
    accountStatus.textContent = '';
  } catch {
    if (saleInput.value === id) {
      accountStatus.textContent = 'Could not load this sale. Choose it again or reload the page.';
    }
  }
}

saleInput.addEventListener('change', () => {
  paymentStatus.textContent = '';
  loadAccount(saleInput.value);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saving || !account) return;
  const id = account.sale_id;
  const amount = Math.round(amountInput.valueAsNumber * 100);
  if (!Number.isSafeInteger(amount) || amount < 1) return;
  const payment = pendingPayments.get(id) ?? {
    amount_centavos: amount,
    request_id: crypto.randomUUID(),
  };
  pendingPayments.set(id, payment);
  saving = true;
  saleInput.disabled = true;
  amountInput.disabled = true;
  recordButton.disabled = true;
  paymentStatus.textContent = 'Recording payment.';
  try {
    const result = await getJson('/api/utang/' + id + '/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payment),
    });
    pendingPayments.delete(id);
    paymentStatus.textContent = 'Payment recorded. Balance ' + formatPrice(result.utang.balance_centavos) + '.';
  } catch (error) {
    if (error.status >= 400 && error.status < 500) {
      pendingPayments.delete(id);
      paymentStatus.textContent = error.message;
    } else {
      paymentStatus.textContent = 'Could not confirm the payment. Retry to check it without recording it twice.';
    }
  } finally {
    await Promise.all([loadLedger(), loadAccount(String(id))]);
    saving = false;
    saleInput.disabled = saleInput.options.length < 2;
    amountInput.disabled = false;
    recordButton.disabled = false;
  }
});

loadLedger();

function renderPayments() {
  history.replaceChildren();
  for (const payment of paymentPages.slice(payments)) {
    const row = document.createElement('li');
    row.className = 'flex flex-wrap justify-between gap-2 py-2 text-sm';
    const time = document.createElement('time');
    time.dateTime = payment.created_at;
    time.textContent = formatStoreDate(payment.created_at);
    const amount = document.createElement('span');
    amount.textContent = formatPrice(payment.amount_centavos);
    row.append(time, amount);
    history.append(row);
  }
  historyEmpty.hidden = payments.length > 0;
}
