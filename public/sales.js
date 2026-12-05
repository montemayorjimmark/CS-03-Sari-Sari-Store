const itemForm = document.querySelector('#sale-item-form');
const productInput = document.querySelector('#sale-product');
const quantityInput = document.querySelector('#sale-quantity');
const addButton = document.querySelector('#add-sale-item');
const recordButton = document.querySelector('#record-sale');
const productStatus = document.querySelector('#sale-product-status');
const saleStatus = document.querySelector('#sale-status');
const cartList = document.querySelector('#sale-cart');
const cartEmpty = document.querySelector('#sale-cart-empty');
const totalOutput = document.querySelector('#sale-total');
const historyList = document.querySelector('#sale-history');
const historyStatus = document.querySelector('#history-status');
const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
const saleDate = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila',
});
const cart = new Map();
let products = new Map();
let productsLoaded = false;
let saving = false;

async function getJson(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error ?? 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function formatPrice(centavos) {
  return money.format(centavos / 100);
}

function cartTotal() {
  let total = 0;
  for (const [id, quantity] of cart) total += quantity * (products.get(id)?.price_centavos ?? 0);
  return total;
}

function renderCart() {
  cartList.replaceChildren();
  let hasUnavailableItem = false;
  for (const [id, quantity] of cart) {
    const product = products.get(id);
    const available = product && product.stock_quantity >= quantity;
    if (!available) hasUnavailableItem = true;

    const row = document.createElement('li');
    row.className = 'flex items-center justify-between gap-3 py-2 text-sm';
    const label = document.createElement('span');
    const name = product?.name ?? 'Product #' + id;
    label.textContent = quantity + ' × ' + name;
    if (product) label.textContent += ' · ' + formatPrice(product.price_centavos * quantity);
    if (!available) label.textContent += ' · Insufficient stock';

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'rounded-md px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-60';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + name);
    remove.disabled = saving;
    remove.addEventListener('click', () => {
      cart.delete(id);
      saleStatus.textContent = '';
      renderCart();
      productInput.focus();
    });
    row.append(label, remove);
    cartList.append(row);
  }

  const total = cartTotal();
  cartEmpty.hidden = cart.size > 0;
  totalOutput.value = Number.isSafeInteger(total) ? formatPrice(total) : 'Total too large';
  recordButton.disabled = saving || !productsLoaded || cart.size === 0 || hasUnavailableItem || !Number.isSafeInteger(total);
}

async function loadProducts() {
  const selection = productInput.value;
  productsLoaded = false;
  productInput.disabled = true;
  addButton.disabled = true;
  try {
    const inventory = await getJson('/api/products');
    products = new Map(inventory.map((product) => [product.id, product]));
    const options = [new Option('Choose a product', '')];
    for (const product of inventory) {
      if (product.stock_quantity > 0) {
        options.push(new Option(product.name + ' · ' + product.stock_quantity + ' in stock', product.id));
      }
    }
    productInput.replaceChildren(...options);
    if (products.get(Number(selection))?.stock_quantity > 0) productInput.value = selection;
    productsLoaded = true;
    const hasStock = options.length > 1;
    productInput.disabled = !hasStock;
    addButton.disabled = !hasStock;
    productStatus.textContent = hasStock ? '' : 'Add or restock a product in Inventory first.';
  } catch {
    productStatus.textContent = 'Could not load stock. Reload this page to try again.';
  }
  renderCart();
}

async function loadHistory() {
  try {
    const sales = await getJson('/api/sales');
    historyList.replaceChildren();
    for (const sale of sales) {
      const row = document.createElement('li');
      row.className = 'py-3 text-sm';
      const detail = document.createElement('details');
      const heading = document.createElement('summary');
      heading.className = 'cursor-pointer font-medium';
      heading.textContent = 'Sale #' + sale.id + ' · ' + formatPrice(sale.total_centavos);
      const time = document.createElement('time');
      time.className = 'mt-1 block text-stone-600';
      time.dateTime = sale.created_at;
      time.textContent = saleDate.format(new Date(sale.created_at));
      const lines = document.createElement('ul');
      lines.className = 'mt-1 list-inside list-disc';
      for (const item of sale.items) {
        const line = document.createElement('li');
        line.textContent = item.quantity + ' × ' + item.product_name + ' @ ' + formatPrice(item.unit_price_centavos);
        lines.append(line);
      }
      detail.append(heading, time, lines);
      row.append(detail);
      historyList.append(row);
    }
    historyStatus.textContent = sales.length === 0 ? 'No sales recorded yet.' : '';
  } catch {
    historyStatus.textContent = 'Could not load recent sales. Reload this page to try again.';
  }
}

itemForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (saving || !productsLoaded) return;
  const id = Number(productInput.value);
  const quantity = quantityInput.valueAsNumber;
  const product = products.get(id);
  if (!product || !Number.isSafeInteger(quantity) || quantity < 1) return;
  const nextQuantity = (cart.get(id) ?? 0) + quantity;
  if (nextQuantity > product.stock_quantity) {
    saleStatus.textContent = 'Only ' + product.stock_quantity + ' units of ' + product.name + ' are in stock.';
    return;
  }
  cart.set(id, nextQuantity);
  saleStatus.textContent = '';
  quantityInput.value = '1';
  renderCart();
});

recordButton.addEventListener('click', async () => {
  if (recordButton.disabled) return;
  saving = true;
  addButton.disabled = true;
  saleStatus.textContent = 'Recording sale.';
  renderCart();
  const items = Array.from(cart, ([product_id, quantity]) => ({ product_id, quantity }));
  try {
    const saved = await getJson('/api/sales', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, expected_total_centavos: cartTotal() }),
    });
    cart.clear();
    saleStatus.textContent = 'Sale #' + saved.id + ' recorded for ' + formatPrice(saved.total_centavos) + '.';
    await Promise.all([loadProducts(), loadHistory()]);
  } catch (error) {
    saleStatus.textContent = error.status >= 400 && error.status < 500
      ? error.message
      : 'Could not confirm the sale. Check Recent sales before trying again.';
    await Promise.all([loadProducts(), loadHistory()]);
  } finally {
    saving = false;
    renderCart();
  }
});

loadProducts();
loadHistory();
