import { DEFAULT_LOW_STOCK_THRESHOLD } from './database.js';

export class ProductInputError extends Error {}

export function createProductStore(database) {
  const list = database.prepare(`
    SELECT products.* FROM products LEFT JOIN archived_products ON product_id = id
    WHERE (product_id IS NOT NULL) = ? ORDER BY name COLLATE NOCASE, id
  `);
  const find = database.prepare(`
    SELECT * FROM products WHERE id = ? AND id NOT IN (SELECT product_id FROM archived_products)
  `);
  const exists = database.prepare('SELECT 1 FROM products WHERE id = ?');
  const archive = database.prepare('INSERT OR IGNORE INTO archived_products (product_id) VALUES (?)');
  const restore = database.prepare('DELETE FROM archived_products WHERE product_id = ?');
  const insert = database.prepare(`
    INSERT INTO products (name, price_centavos, stock_quantity, low_stock_threshold)
    VALUES (?, ?, ?, COALESCE(?, ${DEFAULT_LOW_STOCK_THRESHOLD}))
    RETURNING *
  `);
  const update = database.prepare(`
    UPDATE products SET name = ?, price_centavos = ?, stock_quantity = ?,
      low_stock_threshold = COALESCE(?, low_stock_threshold)
    WHERE id = ? AND id NOT IN (SELECT product_id FROM archived_products)
    RETURNING *
  `);

  return {
    list: (archived = false) => list.all(Number(archived)).map(withStockStatus),
    find: (id) => withStockStatus(find.get(id)),
    create: (input) => withStockStatus(insert.get(...productValues(input))),
    update: (id, input) => withStockStatus(update.get(...productValues(input), id)),
    setArchived: (id, archived) => {
      if (!exists.get(id)) return false;
      const updateArchive = archived ? archive : restore;
      updateArchive.run(id);
      return true;
    },
  };
}

function withStockStatus(product) {
  if (!product) return undefined;
  return {
    ...product,
    is_low_stock: product.stock_quantity <= product.low_stock_threshold,
  };
}

function productValues(input) {
  const { name, price_centavos: price, stock_quantity: stock, low_stock_threshold: threshold } = input ?? {};
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length > 120) {
    throw new ProductInputError('Enter a product name of 1 to 120 characters.');
  }
  if (!Number.isSafeInteger(price) || price < 1 || price > 99_999_999_999) {
    throw new ProductInputError('Enter a price from ₱0.01 to ₱999,999,999.99.');
  }
  if (!Number.isSafeInteger(stock) || stock < 0) {
    throw new ProductInputError('Enter a whole stock quantity of zero or more.');
  }
  if (threshold !== undefined && (!Number.isSafeInteger(threshold) || threshold < 0)) {
    throw new ProductInputError('Enter a whole low-stock threshold of zero or more.');
  }
  return [trimmedName, price, stock, threshold ?? null];
}
