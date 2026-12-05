import { openDatabase } from './database.js';
import { seedDemoData } from './demo-data.js';

const database = openDatabase();
try {
  const inserted = await seedDemoData(database, { password: process.env.DEMO_ACCOUNT_PASSWORD });
  console.log(inserted
    ? 'Demo data added: 40 accounts, 20 products, 40 sales, and 20 utang payments.'
    : 'Demo data was already seeded. Existing records were left as they are.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  database.close();
}
