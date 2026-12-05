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
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
let editingId = null;
let saving = false;

async function requestProducts(path = '', options) {
  const response = await fetch('/api/products' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'The request could not be completed.');
  return data;
}

function beginEdit(product) {
  if (saving) return;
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
      for (const value of [product.name, peso.format(product.price_centavos / 100)]) {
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
      action.className = 'py-2 pl-2 text-right';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'rounded-md px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-50';
      edit.textContent = 'Edit';
      edit.setAttribute('aria-label', 'Edit ' + product.name);
      edit.addEventListener('click', () => beginEdit(product));
      action.append(edit);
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

cancelButton.addEventListener('click', () => {
  resetForm();
  formStatus.textContent = '';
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
