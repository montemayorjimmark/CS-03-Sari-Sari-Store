const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const storeDate = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
});

export async function getJson(path, options) {
  const response = await fetch(path, options);
  if (response.status === 204) return undefined;
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error ?? 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function formatPrice(centavos) {
  return money.format(centavos / 100);
}

export function formatStoreDate(timestamp) {
  return storeDate.format(new Date(timestamp));
}
