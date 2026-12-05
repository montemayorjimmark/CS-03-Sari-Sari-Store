import { getJson } from './store-client.js';

const form = document.querySelector('#login-form');
const button = document.querySelector('#login-submit');
const status = document.querySelector('#login-status');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = 'Signing in.';
  try {
    await getJson('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    window.location.replace('/');
  } catch (error) {
    status.textContent = error.status ? error.message : 'Could not sign in. Try again.';
  } finally {
    button.disabled = false;
  }
});
