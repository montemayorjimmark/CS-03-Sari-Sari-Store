import { getJson } from './store-client.js';

const form = document.querySelector('#simulation-form');
const message = document.querySelector('#simulation-status');
const params = new URLSearchParams(window.location.search);
const reference = params.get('checkout');
const buttons = Array.from(form.querySelectorAll('button'));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!reference || !event.submitter) return;
  buttons.forEach((button) => { button.disabled = true; });
  try {
    await getJson('/api/demo-payments/' + encodeURIComponent(reference) + '/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: event.submitter.value }),
    });
    window.location.replace('/payment-return.html?' + params);
  } catch (error) {
    message.textContent = error.message;
    buttons.forEach((button) => { button.disabled = false; });
  }
});
