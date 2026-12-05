import { hashAccountPassword } from './accounts.js';
import { withWriteTransaction } from './database.js';

// Product name, sample price in pesos, starting stock before the demo sales.
const catalog = [
  ['Lucky Me! Pancit Canton Original', 15, 24],
  ['Youngstown Sardines in Tomato Sauce', 28, 18],
  ['Sinandomeng Rice, 1 kg', 55, 20],
  ['Nescafé Creamy White Sachet', 9, 30],
  ['White Sugar, 250 g repack', 22, 16],
  ['CDO Corned Beef', 50, 12],
  ['Minola Cooking Oil', 38, 14],
  ['Datu Puti Soy Sauce', 18, 12],
  ['Datu Puti Vinegar', 16, 10],
  ['Bear Brand Powdered Milk Sachet', 14, 18],
  ['SkyFlakes Crackers', 12, 20],
  ['Fita Crackers', 10, 22],
  ['Wilkins Distilled Water', 15, 24],
  ['Coca-Cola, small bottle', 20, 18],
  ['Sunsilk Shampoo Sachet', 7, 30],
  ['Surf Detergent Sachet', 8, 28],
  ['Safeguard Bar Soap', 28, 8],
  ['Colgate Toothpaste Sachet', 8, 6],
  ['Joy Dishwashing Liquid Sachet', 9, 5],
  ['Matchbox', 5, 3],
];

const seedName = 'cs03-defense';
const hour = 60 * 60 * 1000;
const sampleNumber = (index) => String(index + 1).padStart(2, '0');

export function demoAccountIdentity(role, index) {
  const owner = role === 'owner';
  const label = owner ? 'Maki' : index % 2 === 0 ? 'Tol' : 'Tian';
  const number = owner ? index + 1 : Math.floor(index / 2) + 1;
  return { username: label.toLowerCase() + number, displayName: label + ' ' + number, role };
}

async function prepareDemoAccounts(password) {
  const users = [];
  for (let index = 0; index < 20; index += 2) {
    const batch = [];
    for (const role of ['owner', 'helper']) {
      for (const offset of [0, 1]) {
        const identity = demoAccountIdentity(role, index + offset);
        batch.push(hashAccountPassword(password).then(({ salt, hash }) => ({
          ...identity,
          salt,
          hash,
        })));
      }
    }
    users.push(...await Promise.all(batch));
  }
  return users;
}

export async function seedDemoData(database, { password, now = Date.now() } = {}) {
  const seeded = database.prepare('SELECT 1 FROM demo_seed_runs WHERE name = ?');
  if (seeded.get(seedName)) return false;
  if (!password) throw new Error('Set DEMO_ACCOUNT_PASSWORD before seeding a new database.');
  const users = await prepareDemoAccounts(password);

  return withWriteTransaction(database, () => {
    if (seeded.get(seedName)) return false;
    const insertUser = database.prepare(`
      INSERT INTO users (username, display_name, role, password_salt, password_hash)
      VALUES (?, ?, ?, ?, ?)
    `);
    const findUser = database.prepare('SELECT id FROM users WHERE username = ?');
    for (const user of users) {
      if (findUser.get(user.username)) {
        throw new Error('The demo username ' + user.username + ' already exists. No sample data was added.');
      }
      insertUser.run(user.username, user.displayName, user.role, user.salt, user.hash);
    }
    insertDemoSales(database, now);
    database.prepare('INSERT INTO demo_seed_runs (name) VALUES (?)').run(seedName);
    return true;
  });
}

function insertDemoSales(database, now) {
  const today = new Date(now + 8 * hour).toISOString().slice(0, 10);
  const midnight = Date.parse(today + 'T00:00:00+08:00');
  const timestamp = (daysAgo, localHour, index) => new Date(
    Math.min(now, midnight + (localHour - daysAgo * 24) * hour + index * 60_000),
  ).toISOString();

  const insertProduct = database.prepare(`
    INSERT INTO products (name, price_centavos, stock_quantity) VALUES (?, ?, ?)
  `);
  const insertSale = database.prepare('INSERT INTO sales (total_centavos, created_at) VALUES (?, ?)');
  const insertItem = database.prepare(`
    INSERT INTO sale_items (sale_id, product_id, product_name, quantity, unit_price_centavos)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertCredit = database.prepare('INSERT INTO utang_sales VALUES (?, ?, ?)');
  const insertPayment = database.prepare(`
    INSERT INTO utang_payments (sale_id, amount_centavos, created_at) VALUES (?, ?, ?)
  `);

  const sales = [];
  for (const [index, [name, pesos, startingStock]] of catalog.entries()) {
    const price = pesos * 100;
    const productId = insertProduct.run(name, price, startingStock - 3).lastInsertRowid;
    const product = { productId, name, price };
    const creditDay = 1 + index % 6;
    sales.push({ ...product, quantity: 1, date: timestamp(index % 7, 10, index) });
    sales.push({
      ...product,
      quantity: 2,
      date: timestamp(creditDay, 13, index),
      credit: {
        customer: 'Demo Customer ' + sampleNumber(index),
        paidUpfront: price * 6 / 5,
        payment: index < 5 ? price * 4 / 5 : price * 2 / 5,
        paymentDate: timestamp(creditDay - 1, 15, index),
      },
    });
  }

  sales.sort((left, right) => left.date.localeCompare(right.date));
  for (const { productId, name, price, quantity, date, credit } of sales) {
    const saleId = insertSale.run(price * quantity, date).lastInsertRowid;
    insertItem.run(saleId, productId, name, quantity, price);
    if (credit) {
      insertCredit.run(saleId, credit.customer, credit.paidUpfront);
      insertPayment.run(saleId, credit.payment, credit.paymentDate);
    }
  }
}
