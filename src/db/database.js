import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const defaultPath = fileURLToPath(new URL('../../data/store.sqlite', import.meta.url));
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export function openDatabase(filename = defaultPath) {
  if (filename !== ':memory:') {
    mkdirSync(dirname(filename), { recursive: true });
  }

  const database = new DatabaseSync(filename);
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0),
        price_centavos INTEGER NOT NULL CHECK (price_centavos > 0),
        stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
        low_stock_threshold INTEGER NOT NULL DEFAULT ${DEFAULT_LOW_STOCK_THRESHOLD} CHECK (low_stock_threshold >= 0)
      ) STRICT;

      CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY,
        total_centavos INTEGER NOT NULL CHECK (total_centavos > 0),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      ) STRICT;

      CREATE TABLE IF NOT EXISTS sale_items (
        sale_id INTEGER NOT NULL REFERENCES sales(id),
        product_id INTEGER NOT NULL REFERENCES products(id),
        product_name TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        unit_price_centavos INTEGER NOT NULL CHECK (unit_price_centavos > 0),
        PRIMARY KEY (sale_id, product_id)
      ) STRICT;
    `);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
