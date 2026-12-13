import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const defaultPath = fileURLToPath(new URL('../../data/store.sqlite', import.meta.url));
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export function openDatabase(filename = process.env.DATABASE_PATH || defaultPath) {
  if (filename !== ':memory:') {
    mkdirSync(dirname(filename), { recursive: true });
  }

  const database = new DatabaseSync(filename);
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('owner', 'helper')),
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE IF NOT EXISTS disabled_users (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
      ) STRICT;

      CREATE TABLE IF NOT EXISTS demo_seed_runs (
        name TEXT PRIMARY KEY
      ) STRICT;

      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(trim(name)) > 0),
        price_centavos INTEGER NOT NULL CHECK (price_centavos > 0),
        stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
        low_stock_threshold INTEGER NOT NULL DEFAULT ${DEFAULT_LOW_STOCK_THRESHOLD} CHECK (low_stock_threshold >= 0)
      ) STRICT;

      CREATE TABLE IF NOT EXISTS archived_products (
        product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE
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

      CREATE TABLE IF NOT EXISTS utang_sales (
        sale_id INTEGER PRIMARY KEY REFERENCES sales(id),
        customer_name TEXT NOT NULL CHECK (length(trim(customer_name)) BETWEEN 1 AND 120),
        initial_paid_centavos INTEGER NOT NULL CHECK (initial_paid_centavos >= 0)
      ) STRICT;

      CREATE TABLE IF NOT EXISTS utang_payments (
        id INTEGER PRIMARY KEY,
        sale_id INTEGER NOT NULL REFERENCES utang_sales(sale_id),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos > 0),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        request_id TEXT,
        UNIQUE (sale_id, request_id)
      ) STRICT;

      CREATE TABLE IF NOT EXISTS utang_checkouts (
        reference TEXT PRIMARY KEY,
        sale_id INTEGER NOT NULL REFERENCES utang_sales(sale_id),
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos > 0),
        session_id TEXT NOT NULL UNIQUE
      ) STRICT;

      CREATE TABLE IF NOT EXISTS sales_checkouts (
        reference TEXT PRIMARY KEY,
        amount_centavos INTEGER NOT NULL CHECK (amount_centavos > 0),
        items_json TEXT NOT NULL,
        session_id TEXT NOT NULL UNIQUE,
        sale_id INTEGER UNIQUE REFERENCES sales(id)
      ) STRICT;

      CREATE INDEX IF NOT EXISTS sales_by_date ON sales(created_at);
      CREATE INDEX IF NOT EXISTS utang_payments_by_date ON utang_payments(created_at);

      CREATE VIEW IF NOT EXISTS utang_balances AS
        SELECT credit.sale_id, credit.customer_name, sale.created_at, sale.total_centavos,
          credit.initial_paid_centavos,
          sale.total_centavos - credit.initial_paid_centavos - COALESCE((
            SELECT SUM(payment.amount_centavos) FROM utang_payments AS payment
            WHERE payment.sale_id = credit.sale_id
          ), 0) AS balance_centavos
        FROM utang_sales AS credit JOIN sales AS sale ON sale.id = credit.sale_id;
    `);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

export function withWriteTransaction(database, write) {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
