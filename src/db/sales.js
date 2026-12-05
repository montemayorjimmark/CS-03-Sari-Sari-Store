export class SaleError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createSalesStore(database) {
  const findProduct = database.prepare('SELECT * FROM products WHERE id = ?');
  const insertSale = database.prepare('INSERT INTO sales (total_centavos) VALUES (?) RETURNING *');
  const insertItem = database.prepare(`
    INSERT INTO sale_items (sale_id, product_id, product_name, quantity, unit_price_centavos)
    VALUES (?, ?, ?, ?, ?)
  `);
  const deductStock = database.prepare('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?');
  const recentSales = database.prepare('SELECT * FROM sales ORDER BY id DESC LIMIT 50');
  const saleItemsById = database.prepare(`
    SELECT product_id, product_name, quantity, unit_price_centavos
    FROM sale_items WHERE sale_id = ? ORDER BY product_id
  `);

  function listRecentSales() {
    return recentSales.all().map((sale) => ({
      ...sale,
      items: saleItemsById.all(sale.id).map((item) => ({ ...item })),
    }));
  }

  function recordCashSale(input) {
    const items = validateItems(input);
    const expectedTotal = input.expected_total_centavos;
    if (expectedTotal !== undefined && (!Number.isSafeInteger(expectedTotal) || expectedTotal < 1)) {
      throw new SaleError(400, 'Enter a valid expected total.');
    }
    database.exec('BEGIN IMMEDIATE');
    try {
      const saleItems = [];
      let total = 0;
      for (const { product_id, quantity } of items) {
        const product = findProduct.get(product_id);
        if (!product) throw new SaleError(404, 'Product ' + product_id + ' was not found.');
        if (quantity > product.stock_quantity) {
          throw new SaleError(409, 'Not enough stock for ' + product.name + '.');
        }
        total += product.price_centavos * quantity;
        if (!Number.isSafeInteger(total)) {
          throw new SaleError(400, 'The sale total is too large.');
        }
        saleItems.push({
          product_id,
          product_name: product.name,
          quantity,
          unit_price_centavos: product.price_centavos,
        });
      }

      if (expectedTotal !== undefined && total !== expectedTotal) {
        throw new SaleError(409, 'A price changed. Review the updated total before recording the sale.');
      }

      const sale = insertSale.get(total);
      for (const item of saleItems) {
        insertItem.run(sale.id, item.product_id, item.product_name, item.quantity, item.unit_price_centavos);
        deductStock.run(item.quantity, item.product_id);
      }

      database.exec('COMMIT');
      return { ...sale, items: saleItems };
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  }

  return { listRecentSales, recordCashSale };
}

function validateItems(input) {
  const items = input?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new SaleError(400, 'Add at least one product to the sale.');
  }

  const productIds = new Set();
  for (const item of items) {
    const { product_id: id, quantity } = item ?? {};
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new SaleError(400, 'Enter a valid product ID for every item.');
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new SaleError(400, 'Enter a whole quantity of at least one for every item.');
    }
    if (productIds.has(id)) {
      throw new SaleError(400, 'Include each product only once and use its total quantity.');
    }
    productIds.add(id);
  }
  return items;
}
