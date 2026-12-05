export class ProductInputError extends Error {}

export function createProductStore(database) {
  const list = database.prepare('SELECT * FROM products ORDER BY name COLLATE NOCASE, id');
  const find = database.prepare('SELECT * FROM products WHERE id = ?');
  const insert = database.prepare(`
    INSERT INTO products (name, price_centavos, stock_quantity)
    VALUES (?, ?, ?)
    RETURNING *
  `);
  const update = database.prepare(`
    UPDATE products SET name = ?, price_centavos = ?, stock_quantity = ?
    WHERE id = ?
    RETURNING *
  `);

  return {
    list: () => list.all(),
    find: (id) => find.get(id),
    create: (input) => insert.get(...productValues(input)),
    update: (id, input) => update.get(...productValues(input), id),
  };
}

function productValues(input) {
  const { name, price_centavos: price, stock_quantity: stock } = input ?? {};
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
  return [trimmedName, price, stock];
}
