import { createPagination } from './pagination.js';
import { getJson } from './store-client.js';

const form = document.querySelector('#add-account');
const button = document.querySelector('#create-account');
const formStatus = document.querySelector('#account-form-status');
const staff = document.querySelector('#staff-accounts');
const staffStatus = document.querySelector('#staff-status');
const actionStatus = document.querySelector('#staff-action-status');
const disabledPanel = document.querySelector('#disabled-accounts-panel');
const disabledStaff = document.querySelector('#disabled-accounts');
let currentUser;
let activeUsers = [];
let disabledUsers = [];
const activePages = createPagination(document.querySelector('#staff-pages'), renderActive);
const disabledPages = createPagination(document.querySelector('#disabled-pages'), renderDisabled);

function renderActive() {
  staff.replaceChildren(...activePages.slice(activeUsers).map((user) => accountRow(user, false)));
  staffStatus.textContent = activeUsers.length ? '' : 'No accounts found.';
}

function renderDisabled() {
  disabledStaff.replaceChildren(...disabledPages.slice(disabledUsers).map((user) => accountRow(user, true)));
  if (!disabledUsers.length) {
    const empty = document.createElement('li');
    empty.className = 'py-2 text-sm text-stone-700';
    empty.textContent = 'No deactivated accounts.';
    disabledStaff.append(empty);
  }
}

async function loadAccounts() {
  try {
    currentUser ??= await getJson('/api/auth/me');
    activeUsers = await getJson('/api/auth/users');
    renderActive();
  } catch (error) {
    staffStatus.textContent = error.status ? error.message : 'Could not load accounts.';
  }
}

function accountRow(user, disabled) {
  const row = document.createElement('li');
  row.className = 'flex flex-wrap items-center justify-between gap-2 py-3 text-sm';
  const name = document.createElement('span');
  name.className = 'min-w-0 break-words font-medium';
  name.textContent = user.display_name + ' (' + user.username + ')';
  const actions = document.createElement('span');
  actions.className = 'flex flex-wrap items-center gap-2';
  const role = document.createElement('span');
  role.textContent = user.role === 'owner' ? 'Owner' : 'Helper';
  actions.append(role);
  if (user.id !== currentUser?.id) {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = disabled
      ? 'rounded-md px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-50'
      : 'rounded-md px-2 py-1 font-medium text-red-700 hover:bg-red-50';
    action.textContent = disabled ? 'Restore' : 'Deactivate';
    action.setAttribute('aria-label', action.textContent + ' ' + user.username);
    action.addEventListener('click', () => {
      if (disabled || window.confirm('Deactivate ' + user.username + ' and sign them out?')) {
        changeAccountStatus(user, action, !disabled);
      }
    });
    actions.append(action);
  }
  row.append(name, actions);
  return row;
}

async function loadDisabledAccounts() {
  try {
    disabledUsers = await getJson('/api/auth/users/disabled');
    renderDisabled();
  } catch (error) {
    actionStatus.textContent = error.message;
  }
}

async function changeAccountStatus(user, button, disable) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await getJson('/api/auth/users/' + user.id + (disable ? '' : '/restore'), {
      method: disable ? 'DELETE' : 'PATCH',
    });
    actionStatus.textContent = user.username + (disable ? ' was deactivated.' : ' was restored.');
    await loadAccounts();
    if (disabledPanel.open) await loadDisabledAccounts();
  } catch (error) {
    actionStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

disabledPanel.addEventListener('toggle', () => {
  if (disabledPanel.open) loadDisabledAccounts();
});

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
