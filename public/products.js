import { formatPrice, getJson } from './store-client.js';

const form = document.querySelector('#product-form');
const heading = document.querySelector('#product-form-heading');
const nameInput = document.querySelector('#product-name');
const priceInput = document.querySelector('#product-price');
const stockInput = document.querySelector('#product-stock');
const thresholdInput = document.querySelector('#product-threshold');
const saveButton = document.querySelector('#save-product');
const cancelButton = document.querySelector('#cancel-edit');
const formStatus = document.querySelector('#form-status');
const inventoryTable = document.querySelector('#inventory-table');
const inventoryRows = document.querySelector('#inventory-rows');
const inventoryStatus = document.querySelector('#inventory-status');
const inventoryActionStatus = document.querySelector('#inventory-action-status');
const archivePanel = document.querySelector('#archived-products-panel');
const archivedProducts = document.querySelector('#archived-products');
const barcodeForm = document.querySelector('#barcode-form');
const barcodeInput = document.querySelector('#product-barcode');
const lookupButton = document.querySelector('#lookup-barcode');
const barcodeStatus = document.querySelector('#barcode-status');
let editingId = null;
let saving = false;
let currentLookup = 0;

function requestProducts(path = '', options) {
  return getJson('/api/products' + path, options);
}

function clearLookup() {
  currentLookup++;
  barcodeForm.reset();
  barcodeStatus.textContent = '';
  lookupButton.disabled = false;
  barcodeInput.readOnly = false;
}

function beginEdit(product) {
  if (saving) return;
  clearLookup();
  barcodeForm.hidden = true;
  editingId = product.id;
  heading.textContent = 'Edit product';
  saveButton.textContent = 'Save changes';
  cancelButton.hidden = false;
  formStatus.textContent = '';
  nameInput.value = product.name;
  priceInput.value = (product.price_centavos / 100).toFixed(2);
  stockInput.value = product.stock_quantity;
  thresholdInput.value = product.low_stock_threshold;
  nameInput.focus();
}

function resetForm() {
  editingId = null;
  clearLookup();
  barcodeForm.hidden = false;
  form.reset();
  heading.textContent = 'Add product';
  saveButton.textContent = 'Add product';
  cancelButton.hidden = true;
  nameInput.focus();
}

async function loadProducts() {
  try {
    const products = await requestProducts();
    inventoryRows.replaceChildren();
    for (const product of products) {
      const row = inventoryRows.insertRow();
      for (const value of [product.name, formatPrice(product.price_centavos)]) {
        const cell = row.insertCell();
        cell.className = 'px-2 py-3 break-words';
        cell.textContent = value;
      }
      const stock = row.insertCell();
      stock.className = 'px-2 py-3';
      stock.textContent = product.stock_quantity;
      if (product.is_low_stock) {
        const alert = document.createElement('span');
        alert.className = 'mt-1 block w-fit rounded-sm bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-950';
        alert.textContent = product.stock_quantity === 0 ? 'Out of stock' : 'Low stock';
        stock.append(alert);
      }
      const action = row.insertCell();
      action.className = 'owner-only py-2 pl-2 text-right';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'rounded-md px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-50';
      edit.textContent = 'Edit';
      edit.setAttribute('aria-label', 'Edit ' + product.name);
      edit.addEventListener('click', () => beginEdit(product));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'rounded-md px-2 py-1 font-medium text-red-700 hover:bg-red-50';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + product.name);
      remove.addEventListener('click', () => {
        if (!saving && window.confirm('Remove ' + product.name + ' from Inventory and Sales?')) {
          changeArchivedProduct(product, remove, true);
        }
      });
      action.append(edit, remove);
    }
    inventoryTable.hidden = products.length === 0;
    const lowStockCount = products.filter((product) => product.is_low_stock).length;
    if (products.length === 0) {
      inventoryStatus.textContent = 'No products yet.';
    } else if (lowStockCount === 1) {
      inventoryStatus.textContent = '1 product needs restocking.';
    } else if (lowStockCount > 1) {
      inventoryStatus.textContent = lowStockCount + ' products need restocking.';
    } else {
      inventoryStatus.textContent = '';
    }
  } catch (error) {
    inventoryStatus.textContent = 'Could not load products. ' + error.message;
  }
}

async function loadArchivedProducts() {
  try {
    const products = await requestProducts('/archived');
    archivedProducts.replaceChildren();
    for (const product of products) {
      const row = document.createElement('li');
      row.className = 'flex items-center justify-between gap-3 py-2 text-sm';
      const name = document.createElement('span');
      name.textContent = product.name;
      const restore = document.createElement('button');
      restore.type = 'button';
      restore.className = 'rounded-md px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-50';
      restore.textContent = 'Restore';
      restore.setAttribute('aria-label', 'Restore ' + product.name);
      restore.addEventListener('click', () => changeArchivedProduct(product, restore, false));
      row.append(name, restore);
      archivedProducts.append(row);
    }
    if (!products.length) {
      const empty = document.createElement('li');
      empty.className = 'py-2 text-sm text-stone-700';
      empty.textContent = 'No removed products.';
      archivedProducts.append(empty);
    }
  } catch (error) {
    inventoryActionStatus.textContent = error.message;
  }
}

async function changeArchivedProduct(product, button, remove) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await requestProducts('/' + product.id + (remove ? '' : '/restore'), {
      method: remove ? 'DELETE' : 'PATCH',
    });
    if (remove && editingId === product.id) resetForm();
    inventoryActionStatus.textContent = product.name + (remove ? ' was removed.' : ' was restored.');
    await loadProducts();
    if (archivePanel.open) await loadArchivedProducts();
  } catch (error) {
    inventoryActionStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

archivePanel.addEventListener('toggle', () => {
  if (archivePanel.open) loadArchivedProducts();
});

cancelButton.addEventListener('click', () => {
  resetForm();
  formStatus.textContent = '';
});

barcodeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (lookupButton.disabled || saving || editingId !== null) return;
  const barcode = barcodeInput.value.trim();
  if (!/^(?:\d{8}|\d{12,14})$/.test(barcode)) {
    barcodeStatus.textContent = 'Enter an 8, 12, 13, or 14-digit barcode.';
    return;
  }
  const request = ++currentLookup;
  const previousName = nameInput.value;
  lookupButton.disabled = true;
  barcodeInput.readOnly = true;
  barcodeStatus.textContent = 'Looking up barcode.';
  try {
    const product = await getJson('/api/barcodes/' + barcode);
    if (request !== currentLookup || saving) return;
    if (previousName === nameInput.value) {
      nameInput.value = product.name;
      barcodeStatus.textContent = 'Product name filled in. Enter the price and stock.';
    } else {
      barcodeStatus.textContent = 'Found ' + product.name + '. Your typed name was kept.';
    }
  } catch (error) {
    if (request === currentLookup && !saving) {
      barcodeStatus.textContent = error.status ? error.message : 'Could not look up the barcode. Enter the product name manually.';
    }
  } finally {
    if (request === currentLookup) {
      lookupButton.disabled = false;
      barcodeInput.readOnly = false;
    }
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saving) return;
  const updating = editingId !== null;
  const payload = {
    name: nameInput.value,
    price_centavos: Math.round(priceInput.valueAsNumber * 100),
    stock_quantity: stockInput.valueAsNumber,
    low_stock_threshold: thresholdInput.valueAsNumber,
  };

  saving = true;
  if (lookupButton.disabled) clearLookup();
  saveButton.disabled = true;
  cancelButton.disabled = true;
  formStatus.textContent = 'Saving…';
  try {
    await requestProducts(updating ? '/' + editingId : '', {
      method: updating ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    resetForm();
    formStatus.textContent = updating ? 'Product updated.' : 'Product added.';
    await loadProducts();
  } catch (error) {
    formStatus.textContent = 'Could not save product. ' + error.message;
  } finally {
    saving = false;
    saveButton.disabled = false;
    cancelButton.disabled = false;
  }
});

loadProducts();
