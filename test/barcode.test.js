import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBarcodeLookup } from '../src/services/barcode.js';

test('lookup preserves leading zeros and shares concurrent and cached requests', async () => {
  let calls = 0;
  const lookup = createBarcodeLookup({
    fetchProduct: async (address, options) => {
      calls++;
      const url = new URL(address);
      assert.equal(url.pathname, '/api/v2/product/012345678901');
      assert.equal(url.origin, 'https://world.openfoodfacts.org');
      assert.equal(url.searchParams.get('fields'), 'product_name,product_name_en');
      assert.match(options.headers['User-Agent'], /CS03-SariSariStore/);
      assert.ok(options.signal instanceof AbortSignal);
      return Response.json({ status: 1, product: { product_name: ' Demo snack ' } });
    },
  });

  const expected = { barcode: '012345678901', name: 'Demo snack' };
  assert.deepEqual(await Promise.all([lookup(expected.barcode), lookup(expected.barcode)]), [expected, expected]);
  assert.deepEqual(await lookup(expected.barcode), expected);
  await assert.rejects(lookup('bad-barcode'), { status: 400 });
  assert.equal(calls, 1);
});

test('missing barcodes are cached and a network failure allows a later retry', async () => {
  let calls = 0;
  let offline = false;
  const lookup = createBarcodeLookup({
    fetchProduct: async () => {
      calls++;
      if (offline) throw new TypeError('Connection failed');
      return Response.json({ status: 0 }, { status: 404 });
    },
  });

  assert.equal(await lookup('12345678'), null);
  assert.equal(await lookup('12345678'), null);
  assert.equal(calls, 1);
  offline = true;
  await assert.rejects(lookup('12345679'), { status: 503 });
  offline = false;
  assert.equal(await lookup('12345679'), null);
  assert.equal(calls, 3);
});

test('a rate-limited provider pauses new lookups', async () => {
  let clock = 0;
  let calls = 0;
  const lookup = createBarcodeLookup({
    now: () => clock,
    fetchProduct: async () => {
      calls++;
      return calls === 1
        ? new Response(null, { status: 429, headers: { 'Retry-After': '5' } })
        : Response.json({ status: 1, product: { product_name_en: 'Demo snack' } });
    },
  });
  await assert.rejects(lookup('12345678'), { status: 503 });
  await assert.rejects(lookup('12345679'), { status: 503 });
  assert.equal(calls, 1);
  clock = 5000;
  assert.equal((await lookup('12345679')).name, 'Demo snack');
});
