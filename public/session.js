import { getJson } from './store-client.js';

async function renderSession() {
  const navigation = document.querySelector('nav[aria-label="Store"]');
  try {
    const user = await getJson('/api/auth/me');
    document.documentElement.dataset.storeRole = user.role;
    if (user.role === 'owner' && !navigation.querySelector('[href="/accounts.html"]')) {
      const accounts = document.createElement('a');
      accounts.href = '/accounts.html';
      accounts.className = 'text-emerald-800 hover:underline';
      accounts.textContent = 'Accounts';
      navigation.append(accounts);
    }
    const architecture = document.createElement('a');
    architecture.href = '/architecture';
    architecture.className = 'text-emerald-800 hover:underline';
    architecture.textContent = 'Architecture';
    navigation.append(architecture);
    const signOut = document.createElement('button');
    signOut.type = 'button';
    signOut.className = 'text-stone-700 hover:underline disabled:opacity-60';
    signOut.textContent = 'Sign out';
    signOut.addEventListener('click', async () => {
      signOut.disabled = true;
      try {
        const response = await fetch('/api/auth/logout', { method: 'POST' });
        if (response.ok) return window.location.replace('/login.html');
      } catch {
        // Leave the user signed in if the server did not confirm logout.
      }
      signOut.textContent = 'Retry sign out';
      signOut.disabled = false;
    });
    navigation.append(signOut);
  } catch (error) {
    if (error.status === 401) window.location.replace('/login.html');
  }
}

renderSession();
