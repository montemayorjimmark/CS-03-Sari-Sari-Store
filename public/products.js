const form = document.querySelector('#product-form');
const heading = document.querySelector('#product-form-heading');
const nameInput = document.querySelector('#product-name');
const priceInput = document.querySelector('#product-price');
const stockInput = document.querySelector('#product-stock');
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
      for (const value of [product.name, peso.format(product.price_centavos / 100), product.stock_quantity]) {
        const cell = row.insertCell();
        cell.className = 'px-2 py-3 break-words';
        cell.textContent = value;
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
    inventoryStatus.textContent = products.length === 0 ? 'No products yet.' : '';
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
