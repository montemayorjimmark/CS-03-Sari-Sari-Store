import { createPagination } from './pagination.js';
import { formatPrice, formatStoreDate, getJson } from './store-client.js';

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
const methodInput = document.querySelector('#payment-method');
const creditFields = document.querySelector('#credit-fields');
const customerInput = document.querySelector('#sale-customer');
const upfrontInput = document.querySelector('#sale-upfront');
const balanceOutput = document.querySelector('#sale-balance');
const cart = new Map();
let products = new Map();
let productsLoaded = false;
let saving = false;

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
  renderCreditFields(total);
  recordButton.disabled = saving || !productsLoaded || cart.size === 0 || hasUnavailableItem || !Number.isSafeInteger(total);
}

function renderCreditFields(total = cartTotal()) {
  const isUtang = methodInput.value === 'utang';
  methodInput.disabled = saving;
  creditFields.hidden = !isUtang;
  creditFields.disabled = saving || !isUtang;
  recordButton.textContent = isUtang ? 'Record utang sale' :
    methodInput.selectedOptions[0]?.dataset.channel ? 'Pay online (Demo)' : 'Record cash sale';
  const upfront = Math.round(upfrontInput.valueAsNumber * 100);
  balanceOutput.value = Number.isSafeInteger(total) && Number.isSafeInteger(upfront)
    ? formatPrice(Math.max(0, total - upfront))
    : '';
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

const historyPages = createPagination(document.querySelector('.list-pagination'), renderHistory);
let sales = [];

function renderHistory() {
  historyList.replaceChildren();
  for (const sale of historyPages.slice(sales)) {
    const row = document.createElement('li');
    row.className = 'py-3 text-sm';
    const detail = document.createElement('details');
    const heading = document.createElement('summary');
    heading.className = 'cursor-pointer font-medium';
    heading.textContent = 'Sale #' + sale.id + ' · ' + formatPrice(sale.total_centavos);
    const time = document.createElement('time');
    time.className = 'mt-1 block text-stone-600';
    time.dateTime = sale.created_at;
    time.textContent = formatStoreDate(sale.created_at);
    const lines = document.createElement('ul');
    lines.className = 'mt-1 list-inside list-disc';
    for (const item of sale.items) {
      const line = document.createElement('li');
      line.textContent = item.quantity + ' × ' + item.product_name + ' @ ' + formatPrice(item.unit_price_centavos);
      lines.append(line);
    }
    detail.append(heading, time);
    if (sale.online_reference) {
      const online = document.createElement('p');
      online.className = 'break-all text-xs text-stone-600';
      online.textContent = (sale.online_reference.startsWith('sim-') ? 'Simulation reference ' : 'Xendit demo reference ') + sale.online_reference;
      detail.append(online);
    }
    if (sale.utang) {
      const credit = document.createElement('p');
      credit.textContent = 'Utang for ' + sale.utang.customer_name + ' · Balance ' + formatPrice(sale.utang.balance_centavos);
      detail.append(credit);
    }
    detail.append(lines);
    row.append(detail);
    historyList.append(row);
  }
  historyStatus.textContent = sales.length === 0 ? 'No sales recorded yet.' : '';
}

async function loadHistory() {
  try {
    sales = await getJson('/api/sales');
    historyPages.reset();
    renderHistory();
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

methodInput.addEventListener('change', () => {
  saleStatus.textContent = '';
  renderCreditFields();
});
upfrontInput.addEventListener('input', () => renderCreditFields());

recordButton.addEventListener('click', async () => {
  if (recordButton.disabled) return;
  const items = Array.from(cart, ([product_id, quantity]) => ({ product_id, quantity }));
  const channel = methodInput.selectedOptions[0]?.dataset.channel;
  const payload = { items, expected_total_centavos: cartTotal(), payment_method: channel ? 'online' : methodInput.value };
  if (channel) payload.channel = channel;
  if (payload.payment_method === 'utang') {
    if (!customerInput.reportValidity() || !upfrontInput.reportValidity()) return;
    const customerName = customerInput.value.trim();
    const upfront = Math.round(upfrontInput.valueAsNumber * 100);
    if (!customerName) {
      saleStatus.textContent = 'Enter the customer name.';
      customerInput.focus();
      return;
    }
    if (!Number.isSafeInteger(upfront) || upfront >= payload.expected_total_centavos) {
      saleStatus.textContent = 'The amount paid upfront must be less than the sale total.';
      upfrontInput.focus();
      return;
    }
    payload.customer_name = customerName;
    payload.initial_paid_centavos = upfront;
  }

  saving = true;
  addButton.disabled = true;
  saleStatus.textContent = 'Recording sale.';
  renderCart();
  try {
    const isOnline = payload.payment_method === 'online';
    const saved = await getJson(isOnline ? '/api/demo-payments/sales' : '/api/sales', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (isOnline) {
      window.location.assign(saved.checkout_url);
      return;
    }
    cart.clear();
    customerInput.value = '';
    upfrontInput.value = '0';
    methodInput.value = 'cash';
    saleStatus.textContent = saved.utang
      ? 'Utang sale #' + saved.id + ' recorded. Balance ' + formatPrice(saved.utang.balance_centavos) + '.'
      : 'Sale #' + saved.id + ' recorded for ' + formatPrice(saved.total_centavos) + '.';
    await Promise.all([loadProducts(), loadHistory()]);
  } catch (error) {
    saleStatus.textContent = payload.payment_method === 'online' || (error.status >= 400 && error.status < 500)
      ? error.message
      : 'Could not confirm the sale. Check Recent sales before trying again.';
    await Promise.all([loadProducts(), loadHistory()]);
  } finally {
    saving = false;
    renderCart();
  }
});

async function initializeSales() {
  const settings = await getJson('/api/demo-payments').catch(() => ({ methods: [] }));
  for (const { code, label } of settings.methods ?? []) {
    const option = new Option(label + (settings.simulation ? ' (Simulation)' : ' (Demo)'), code);
    option.dataset.channel = code;
    methodInput.add(option);
  }
  const params = new URLSearchParams(window.location.search);
  const reference = params.get('flow') === 'sales' ? params.get('checkout') : null;
  if (reference) {
    saleStatus.textContent = 'Checking demo payment.';
    try {
      const result = await getJson('/api/demo-payments/' + encodeURIComponent(reference) + '/check', { method: 'POST' });
      if (result.status === 'COMPLETED') {
        saleStatus.textContent = 'Demo payment confirmed. Sale #' + result.sale_id + ' recorded.';
      } else {
        saleStatus.textContent = result.status === 'ACTIVE'
          ? 'Payment is unconfirmed. Refresh this page to check again.'
          : 'Demo payment did not complete.';
      }
    } catch (error) {
      saleStatus.textContent = 'Could not confirm the demo sale. ' + error.message;
    }
  }
  await Promise.all([loadProducts(), loadHistory()]);
}

initializeSales();
