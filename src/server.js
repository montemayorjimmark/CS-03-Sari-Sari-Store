import { createApp } from './app.js';
import { openDatabase } from './db/database.js';
import { seedDemoData } from './db/demo-data.js';

const port = Number(process.env.PORT ?? 3000);
const database = openDatabase();

try {
  if (process.env.SEED_DEMO_ON_START === 'true') {
    const { hasStoreData } = database.prepare(`
      SELECT EXISTS (SELECT 1 FROM users)
          OR EXISTS (SELECT 1 FROM products)
          OR EXISTS (SELECT 1 FROM sales) AS hasStoreData
    `).get();
    if (!hasStoreData && await seedDemoData(database, { password: process.env.DEMO_ACCOUNT_PASSWORD })) {
      console.log('Demo data added to the empty store database.');
    }
  }
} catch (error) {
  database.close();
  throw new Error(`Could not prepare the demo database. ${error.message}`, { cause: error });
}

const server = createApp(database).listen(port, (error) => {
  if (error) {
    const message = error.code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Stop the other server or set PORT to a different number.`
      : error.message;
    console.error(`Could not start CS-03. ${message}`);
    database.close();
    process.exitCode = 1;
    return;
  }

  console.log(`CS-03 is available at http://localhost:${port}`);
});
server.once('close', () => database.close());
