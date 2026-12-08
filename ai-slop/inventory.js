export function createInventory(initial = []) {
  const products = initial.map((product, index) => ({ id: index + 1, ...product }));
  const sales = [];

  function addProduct(product) {
    const row = { ...product, id: products.length + 1 };
    products.push(row);
    return row;
  }

  function recordCashSale({ items }) {
    let total = 0;
    for (const item of items) {
      const product = products.find(({ id }) => id === item.product_id);
      product.stock_quantity -= item.quantity;
      total += item.quantity * product.price_centavos;
    }
    const sale = { id: sales.length + 1, total_centavos: total };
    sales.push(sale);
    return sale;
  }

  return { products, sales, addProduct, recordCashSale };
}
