import { formatPrice, getJson } from './store-client.js';

const form = document.querySelector('#simulation-form');
const message = document.querySelector('#simulation-status');
const params = new URLSearchParams(window.location.search);
const reference = params.get('checkout');
const buttons = Array.from(form.querySelectorAll('button'));
const back = document.querySelector('#wallet-return');
const flow = params.get('flow') === 'sales';
back.href = flow ? '/sales.html' : '/utang.html';
back.textContent = flow ? 'Back to Sales' : 'Back to Utang Ledger';

const walletNames = { GCASH: 'GCash', PAYMAYA: 'Maya', GRABPAY: 'GrabPay' };
const wallet = params.get('wallet');
if (Object.hasOwn(walletNames, wallet)) {
  document.querySelector('#wallet-brand').textContent = walletNames[wallet];
  document.querySelector('#wallet-method').textContent = walletNames[wallet] + ' (Demo)';
  document.body.dataset.wallet = wallet;
}

const endpoint = '/api/demo-payments/' + encodeURIComponent(reference ?? '');

function showResult(status) {
  form.hidden = true;
  document.querySelector('#wallet-checkmark').hidden = status !== 'COMPLETED';
  document.querySelector('#wallet-amount-label').textContent = status === 'COMPLETED' ? 'Amount paid (Demo)' : 'Amount due';
  document.querySelector('#wallet-receipt').hidden = status !== 'COMPLETED';
  document.querySelector('#wallet-qr').hidden = true;
  document.querySelector('#wallet-title').textContent = {
    COMPLETED: 'Demo payment confirmed',
    FAILED: 'Demo payment failed',
    CANCELED: 'Payment canceled',
  }[status] ?? 'Checkout closed';
  message.textContent = status === 'COMPLETED'
    ? (flow ? 'The demo sale was recorded.' : 'The demo payment was applied to the balance.')
    : 'No sale or payment was recorded.';
}

async function loadCheckout() {
  if (!reference) throw new Error('Open a demo checkout from Sales or the Utang Ledger.');
  const payment = await getJson(endpoint + '/simulation');
  document.querySelector('#wallet-amount').textContent = formatPrice(payment.amount_centavos);
  const receipt = document.querySelector('#wallet-reference');
  receipt.textContent = reference;
  if (payment.status === 'ACTIVE') {
    document.querySelector('#wallet-qr').hidden = false;
    form.hidden = false;
    message.textContent = '';
    return;
  }
  const result = await getJson(endpoint + '/check', { method: 'POST' });
  showResult(result.status);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!event.submitter) return;
  buttons.forEach((button) => { button.disabled = true; });
  message.textContent = 'Checking demo payment…';
  try {
    await getJson(endpoint + '/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: event.submitter.value }),
    });
    const result = await getJson(endpoint + '/check', { method: 'POST' });
    showResult(result.status);
  } catch (error) {
    message.textContent = error.message;
    buttons.forEach((button) => { button.disabled = false; });
  }
});

loadCheckout().catch((error) => { message.textContent = error.message; });
