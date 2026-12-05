# CS-03 Sari-Sari Store Inventory and Utang Ledger

ELEC3 Group 4 case study for managing products, sales, and customer credit.

## Local setup

Use Node.js 22.13 or newer. From the project folder in PowerShell, run:

```powershell
Copy-Item .env.example .env
npm run setup:owner
npm start
```

Before running `npm run setup:owner` on a fresh database, fill `INITIAL_OWNER_USERNAME`, `INITIAL_OWNER_NAME`, and `INITIAL_OWNER_PASSWORD` in the local `.env`. Use a unique password with at least 12 characters. The command can create only the first owner. You can clear the three setup values after the account has been saved.

`npm start` installs the dependencies, builds the Tailwind stylesheet, and starts the app. Open `http://localhost:3000` to sign in or `http://localhost:3000/api/health` for the server status. Change `PORT` in `.env` if needed for `npm run dev`. Production hosting uses HTTPS and `NODE_ENV=production` so session cookies are marked Secure.

After installing dependencies, use `npm run dev` to restart the server when source files change, `npm run build:css` to rebuild the stylesheet, and `npm test` to check that the home page and health endpoint respond.

The server creates a local SQLite database at `data/store.sqlite` on startup. Every clone has its own database file, which Git ignores. Product prices are stored as whole centavos so currency calculations use integers.

### Store accounts

| Role | Access |
| --- | --- |
| Owner | View and edit inventory, look up barcodes, record sales and utang payments, view reports, and create staff accounts. |
| Helper | View inventory, record sales, and review and collect utang balances. |

An owner can create an Owner or Helper account on the **Accounts** page. The API uses `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, and the owner-only `GET` and `POST /api/auth/users`. Passwords use salted scrypt hashes, and the SQLite session table stores hashes of session tokens.

Owners can deactivate other accounts. This signs those users out and blocks new sign-ins. Restore them under **Deactivated accounts**. The account currently signed in cannot deactivate itself. The owner-only routes are `DELETE /api/auth/users/:id`, `GET /api/auth/users/disabled`, and `PATCH /api/auth/users/:id/restore`.

### Demo data for the defense

On a fresh demo database, set `DEMO_ACCOUNT_PASSWORD` in `.env` to a password of at least 12 characters, then run `npm run seed`. Use `maki1` through `maki20` for Owners and `tol1` through `tol10` plus `tian1` through `tian10` for Helpers. All seeded accounts use the configured demo password. Share demo credentials privately with the panel.

| Data | Records added |
| --- | ---: |
| Demo owners | 20 |
| Demo helpers | 20 |
| Products | 20 |
| Sales and sale items | 40 each |
| Utang sales | 20 |
| Subsequent utang payments | 20 |

The seed uses familiar product names with fictional prices and customers. Its sales and payments cover the seven Manila calendar days ending on the first seed date. Run it again on the same database and it skips the completed seed, preserving any edits, deletions, or existing records. Owners can continue adding products and accounts manually.

Use the home page to add, list, and edit products. The page uses these JSON endpoints:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/products` | List products |
| GET | `/api/products/:id` | Look up a product |
| POST | `/api/products` | Add a product |
| PUT | `/api/products/:id` | Update a product |
| DELETE | `/api/products/:id` | Remove a product from inventory and checkout while keeping sale history (owner only) |
| GET | `/api/products/archived` | List removed products (owner only) |
| PATCH | `/api/products/:id/restore` | Restore a removed product (owner only) |

For POST and PUT, send `name`, `price_centavos`, and `stock_quantity`. For example, a product priced at ₱13.50 with five units in stock uses `{"name":"Instant noodles","price_centavos":1350,"stock_quantity":5}`.

Send `low_stock_threshold` to set the alert limit for a product. The default for new products is five units. An update can omit the threshold to keep the existing value. The API returns `is_low_stock: true` when stock is at or below the threshold. Zero units display as **Out of stock**.

When adding a product, enter its optional barcode and choose **Look up** to fill the product name. Set the store price and stock yourself. If the product is missing or the service is unavailable, enter its name manually.

The backend endpoint `GET /api/barcodes/:code` uses the [Open Food Facts product API](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/) for product names. It needs no API key. The server identifies itself, times out after five seconds, and caches results. It returns HTTP 400 for an invalid code, 404 when no name is found, or 503 when the provider is unavailable. [Open Food Facts data and licensing](https://world.openfoodfacts.org/data)

To record a cash sale, send `POST /api/sales` with a body such as `{"items":[{"product_id":1,"quantity":3}]}`. The server calculates prices from inventory and returns the saved sale and its line items with HTTP 201. It returns HTTP 400 for invalid input, 404 for a missing product, or 409 for insufficient stock. The sale and stock deduction are saved in one transaction.

Open [Sales](http://localhost:3000/sales.html) to add products to a cash sale and review recent transactions. `GET /api/sales` returns the 50 most recent sales with their recorded line items, newest first. The sales page sends `expected_total_centavos` with a new sale, so a changed price returns HTTP 409 and gives the cashier a chance to review the updated total.

### Utang API

On the Sales page, choose **Utang**, enter the customer name and any amount paid upfront, and review the balance before recording the sale. Open the **Utang Ledger** to review a credit sale, enter a payment, and see its updated balance and payment history.

The ledger shows the original sale date in Manila time. Unpaid sales appear first, newest to oldest, followed by settled sales in the same date order.

To record an unpaid sale, send `payment_method: "utang"`, `customer_name`, and optionally `initial_paid_centavos` with the usual `items` in `POST /api/sales`. The upfront amount defaults to zero and must be less than the sale total. The sale, stock deduction, and utang record are saved together. Omitting the payment method records an ordinary cash sale.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/utang` | List credit sales and remaining balances |
| GET | `/api/utang/:id` | Read an utang sale and its payment history by sale ID |
| POST | `/api/utang/:id/payments` | Record a partial or full payment |

For a payment, send `amount_centavos` as a positive integer. An amount above the remaining balance returns HTTP 409. To safely retry the same payment, include the same optional `request_id` in both requests.

### Sales reports

Open [Reports](http://localhost:3000/reports.html) and choose a date or month. Sales appear on the original sale date. Later utang payments appear as collections on the day the store received them. Cash received combines checkout cash and later collections. The closing utang balance shows what the store was owed at the end of the selected period. All cutoffs use Manila time.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/reports/sales?period=day&date=2026-12-06` | Daily report as JSON |
| GET | `/api/reports/sales?period=month&date=2026-12` | Monthly report as JSON |
| GET | `/api/reports/sales.csv?period=month&date=2026-12` | Download the same report as CSV |
