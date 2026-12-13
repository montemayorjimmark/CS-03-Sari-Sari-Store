import { withWriteTransaction } from './database.js';

export class SaleError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createSalesStore(database) {
  const findProduct = database.prepare(`
    SELECT * FROM products WHERE id = ? AND id NOT IN (SELECT product_id FROM archived_products)
  `);
  const insertSale = database.prepare('INSERT INTO sales (total_centavos) VALUES (?) RETURNING *');
  const insertItem = database.prepare(`
    INSERT INTO sale_items (sale_id, product_id, product_name, quantity, unit_price_centavos)
    VALUES (?, ?, ?, ?, ?)
  `);
  const deductStock = database.prepare('UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?');
  const recentSales = database.prepare('SELECT sales.*, checkout.reference AS online_reference FROM sales LEFT JOIN sales_checkouts AS checkout ON checkout.sale_id = sales.id ORDER BY sales.id DESC LIMIT 50');
  const findUtang = database.prepare('SELECT * FROM utang_balances WHERE sale_id = ?');
  const insertUtang = database.prepare(`
    INSERT INTO utang_sales (sale_id, customer_name, initial_paid_centavos) VALUES (?, ?, ?)
  `);
  const saleItemsById = database.prepare(`
    SELECT product_id, product_name, quantity, unit_price_centavos
    FROM sale_items WHERE sale_id = ? ORDER BY product_id
  `);

  function listRecentSales() {
    return recentSales.all().map(({ online_reference, ...sale }) => {
      if (online_reference) sale.online_reference = online_reference;
      const items = saleItemsById.all(sale.id).map((item) => ({ ...item }));
      const utang = findUtang.get(sale.id);
      return utang ? { ...sale, items, utang: { ...utang } } : { ...sale, items };
    });
  }

  function recordCashSale(input) {
    return saveSale(input, null);
  }

  function recordSale(input) {
    const method = input?.payment_method;
    if (method === undefined || method === 'cash') return recordCashSale(input);
    if (method !== 'utang') throw new SaleError(400, 'Choose cash or utang.');

    const customerName = typeof input.customer_name === 'string' ? input.customer_name.trim() : '';
    const initialPaid = input.initial_paid_centavos === undefined ? 0 : input.initial_paid_centavos;
    if (!customerName || customerName.length > 120) {
      throw new SaleError(400, 'Enter a customer name of 1 to 120 characters for utang.');
    }
    if (!Number.isSafeInteger(initialPaid) || initialPaid < 0) {
      throw new SaleError(400, 'Enter a valid amount paid upfront.');
    }
    return saveSale(input, { customerName, initialPaid });
  }

  function quoteSale(input) {
    const items = validateItems(input);
    const expectedTotal = input.expected_total_centavos;
    if (expectedTotal !== undefined && (!Number.isSafeInteger(expectedTotal) || expectedTotal < 1)) {
    throw new SaleError(400, 'Enter a valid expected total.');
    }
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
    return { total, saleItems };
  }

  const checkoutByRef = database.prepare('SELECT * FROM sales_checkouts WHERE reference = ?');
  const completeCheckout = database.prepare('UPDATE sales_checkouts SET sale_id = ? WHERE reference = ?');

  function recordOnlineSale(reference, input) {
    return saveSale(input, null, reference);
  }

  function saveSale(input, credit, reference) {
    return withWriteTransaction(database, () => {
      if (reference) {
        const existing = checkoutByRef.get(reference);
        if (!existing) throw new SaleError(404, 'Demo sale checkout not found.');
        if (existing.sale_id) return { id: existing.sale_id };
      }
      const { total, saleItems } = quoteSale(input);
      if (credit && credit.initialPaid >= total) {
        throw new SaleError(400, 'An utang sale needs an unpaid balance. Use cash for a fully paid sale.');
      }

      const sale = insertSale.get(total);
      for (const item of saleItems) {
        insertItem.run(sale.id, item.product_id, item.product_name, item.quantity, item.unit_price_centavos);
        deductStock.run(item.quantity, item.product_id);
      }

      if (credit) {
        insertUtang.run(sale.id, credit.customerName, credit.initialPaid);
        return { ...sale, items: saleItems, utang: { ...findUtang.get(sale.id) } };
      }
      if (reference) completeCheckout.run(sale.id, reference);
      return { ...sale, items: saleItems };
    });
  }

  return { listRecentSales, recordCashSale, recordSale, quoteSale, recordOnlineSale };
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
