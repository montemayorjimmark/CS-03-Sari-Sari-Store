import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInventory } from './inventory.js';

const version = process.argv[2];
if (!['before', 'after'].includes(version)) {
  throw new Error('Usage: node ai-slop/compare-stock.js before|after');
}

async function setup(context) {
  const sample = { name: 'Noodles', price_centavos: 1500, stock_quantity: 3 };
  if (version === 'before') {
    const inventory = createInventory([sample]);
    return {
      productId: inventory.products[0].id,
      sell: inventory.recordCashSale,
      stock: () => inventory.products[0].stock_quantity,
      saleCount: () => inventory.sales.length,
    };
  }

  const { openDatabase } = await import('../src/db/database.js');
  const { createProductStore } = await import('../src/db/products.js');
  const { createSalesStore } = await import('../src/db/sales.js');
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  const products = createProductStore(database);
  const sales = createSalesStore(database);
  const product = products.create(sample);
  return {
    productId: product.id,
    sell: sales.recordCashSale,
    stock: () => products.find(product.id).stock_quantity,
    saleCount: () => sales.listRecentSales().length,
  };
}

test('selling 2 of 3 units leaves 1 unit and records one sale', async (context) => {
  const store = await setup(context);
  store.sell({ items: [{ product_id: store.productId, quantity: 2 }] });
  assert.deepEqual({ stock: store.stock(), sales: store.saleCount() }, { stock: 1, sales: 1 });
});

test('selling 5 of 3 units keeps 3 units and records no sale', async (context) => {
  const store = await setup(context);
  let rejectionStatus;
  try {
    store.sell({ items: [{ product_id: store.productId, quantity: 5 }] });
  } catch (error) {
    rejectionStatus = error.status;
  }
  assert.deepEqual({ stock: store.stock(), sales: store.saleCount() }, { stock: 3, sales: 0 });
  assert.equal(rejectionStatus, 409);
});
