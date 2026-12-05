import { getJson } from './store-client.js';

const form = document.querySelector('#add-account');
const button = document.querySelector('#create-account');
const formStatus = document.querySelector('#account-form-status');
const staff = document.querySelector('#staff-accounts');
const staffStatus = document.querySelector('#staff-status');

async function loadAccounts() {
  try {
    const users = await getJson('/api/auth/users');
    staff.replaceChildren();
    for (const user of users) {
      const row = document.createElement('li');
      row.className = 'flex flex-wrap justify-between gap-2 py-3 text-sm';
      const name = document.createElement('span');
      name.className = 'break-words font-medium';
      name.textContent = user.display_name + ' (' + user.username + ')';
      const role = document.createElement('span');
      role.textContent = user.role === 'owner' ? 'Owner' : 'Helper';
      row.append(name, role);
      staff.append(row);
    }
    staffStatus.textContent = users.length ? '' : 'No accounts found.';
  } catch (error) {
    staffStatus.textContent = error.status ? error.message : 'Could not load accounts.';
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  formStatus.textContent = 'Creating account.';
  try {
    const user = await getJson('/api/auth/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    form.reset();
    formStatus.textContent = 'Account created for ' + user.username + '.';
    await loadAccounts();
  } catch (error) {
    formStatus.textContent = error.status ? error.message : 'Could not create the account. Try again.';
  } finally {
    button.disabled = false;
  }
});

loadAccounts();
