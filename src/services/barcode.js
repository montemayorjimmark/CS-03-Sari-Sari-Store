const productEndpoint = 'https://world.openfoodfacts.org/api/v2/product/';
const userAgent = 'CS03-SariSariStore/0.1 (https://github.com/montemayorjimmark)';
const unavailableMessage = 'Barcode lookup is unavailable right now. Enter the product name manually.';

export class BarcodeLookupError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createBarcodeLookup({ fetchProduct = fetch, now = Date.now } = {}) {
  const cache = new Map();
  const pending = new Map();
  let retryAfter = 0;

  async function loadProduct(barcode) {
    const result = await fetchProduct(productEndpoint + barcode + '?fields=product_name,product_name_en', {
      headers: { Accept: 'application/json', 'User-Agent': userAgent },
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    });
    if (result.status === 404) return null;
    if (result.status === 429) {
      const seconds = Number(result.headers.get('Retry-After'));
      const delay = seconds > 0 ? seconds : 30;
      retryAfter = now() + delay * 1000;
    }
    if (!result.ok) throw new BarcodeLookupError(503, unavailableMessage);

    const data = await result.json();
    if (data.status === 0) return null;
    if (data.status !== 1 || !data.product) throw new BarcodeLookupError(503, unavailableMessage);

    for (const name of [data.product.product_name_en, data.product.product_name]) {
      if (typeof name === 'string' && name.trim()) {
        return { barcode, name: name.trim().slice(0, 120) };
      }
    }
    return null;
  }

  async function lookupBarcode(value) {
    const barcode = typeof value === 'string' ? value.trim() : '';
    if (!/^(?:\d{8}|\d{12,14})$/.test(barcode)) {
      throw new BarcodeLookupError(400, 'Enter an 8, 12, 13, or 14-digit barcode.');
    }
    const cached = cache.get(barcode);
    if (cached && cached.expiresAt > now()) return cached.product;
    if (pending.has(barcode)) return pending.get(barcode);
    if (now() < retryAfter || pending.size >= 5) throw new BarcodeLookupError(503, unavailableMessage);

    const request = loadProduct(barcode)
      .then((product) => {
        cache.delete(barcode);
        if (cache.size >= 250) cache.delete(cache.keys().next().value);
        const lifetime = product ? 24 * 60 * 60 * 1000 : 5 * 60 * 1000;
        cache.set(barcode, { product, expiresAt: now() + lifetime });
        return product;
      })
      .catch(() => {
        throw new BarcodeLookupError(503, unavailableMessage);
      })
      .finally(() => pending.delete(barcode));
    pending.set(barcode, request);
    return request;
  }

  return lookupBarcode;
}
