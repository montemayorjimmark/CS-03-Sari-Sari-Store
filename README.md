# CS-03 Sari-Sari Store Inventory and Credit (Utang) Ledger

A single-store web app for inventory, cash and utang sales, collections, and sales reports.

**Live URL:** [Sari-Sari Store on Render](https://cs-03-sari-sari-store.onrender.com/) · [GitHub repo](https://github.com/montemayorjimmark/CS-03-Sari-Sari-Store)

## 2. Problem, objectives, and intended users

Sari-sari store staff can lose track of stock and unpaid purchases when they keep separate paper records. The app records each sale with its stock deduction, shows what each customer owes, and lists later collections in the correct reporting period.

| User | Responsibilities |
| --- | --- |
| Store Owner | Manage products and user accounts, look up barcodes, use checkout and the ledger, and review or export reports. |
| Store Helper | View stock, record sales, and record payments for existing utang sales. |

## 3. Features

| Feature | What to show |
| --- | --- |
| Inventory | Add or edit a product, set its low-stock threshold, remove it, and restore it without losing past sales. |
| Sales | Build a cart, record a cash or utang sale, and see the stock deduction and sale in history. |
| Utang Ledger | See dated sales with unpaid entries first. Record a partial payment and check the remaining balance. |
| Reports | Compare daily or monthly sales with cash received and download a CSV or formatted Excel workbook. Cutoffs use Manila time. |
| Accounts | Sign in, create a helper, and verify that the helper cannot edit inventory or view reports. |
| Barcode lookup | Fill a product name when Open Food Facts finds a match. Manual entry is available. |

| Inventory | Sales | Utang Ledger |
| --- | --- | --- |
| ![Inventory](public/screenshots/after-desktop.png) | ![Sales](public/screenshots/sales.png) | ![Utang Ledger](public/screenshots/utang.png) |

See [Reports](public/screenshots/reports.png), [Accounts](public/screenshots/accounts.png), and the [phone Inventory screenshot](public/screenshots/after-phone.jpg).

## 4. Tech stack

| Layer | Tools |
| --- | --- |
| Runtime and backend | Node.js 22.13 or newer, JavaScript ES modules, Express 5 |
| Data | SQLite through Node's built-in `node:sqlite` module |
| Frontend | HTML, browser JavaScript, Tailwind CSS 4, Chart.js 4 |
| npm packages | `express`, `morgan`, `tailwindcss`, `@tailwindcss/cli`, `chart.js`, and `write-excel-file` |
| Tests | Node's built-in `node:test` and `node:assert/strict` |
| Collaboration | Git and GitHub pull requests |
| Hosting | Local Express server and [Render Blueprint deployment](https://cs-03-sari-sari-store.onrender.com/) |

## 5. System architecture

Open [the architecture page](http://localhost:3000/architecture) in the running app or [the repository copy](docs/architecture.html). It includes the system layers, status legend, deployment pipeline, cash or utang sale flow, and later payment flow.

```mermaid
flowchart TD
    Staff["Owner and helper"] --> Pages["HTML and JavaScript pages"]
    Pages -->|Same-origin JSON| Express["Express routes and role middleware"]
    Express -->|Prepared SQL| DB["SQLite store database"]
    Express -->|Barcode lookup via HTTPS| API["Open Food Facts"]
```

## 6. Course topics map

| Syllabus topic | File and function or example |
| --- | --- |
| JavaScript fundamentals | [`src/db/sales.js`](src/db/sales.js), `saveSale` uses variables, totals, arrays, objects, a loop, and stock conditions. |
| Functions and methods | [`src/db/products.js`](src/db/products.js), `productValues` and `withStockStatus` use parameters, return values, type checks, and string methods. `createProductStore` returns arrow methods and maps results. |
| Callbacks | [`src/server.js`](src/server.js) registers a Node server `close` event listener. [`public/sales.js`](public/sales.js) uses event listeners and array callbacks for checkout. |
| Sync and async code | [`src/db/database.js`](src/db/database.js), `withWriteTransaction` uses synchronous SQLite statements for a short write. [`src/db/accounts.js`](src/db/accounts.js), `signIn` awaits password hashing. [`src/routes/reports.js`](src/routes/reports.js) uses async file operations for CSV export. |
| Promises | [`src/services/barcode.js`](src/services/barcode.js), `lookupBarcode` chains `.then()`, `.catch()`, and `.finally()`. `loadProduct` uses `async/await`. |
| Error handling | [`src/db/database.js`](src/db/database.js), `withWriteTransaction` rolls back on an exception. [`src/app.js`](src/app.js), `handleApiError` returns JSON. [`src/routes/reports.js`](src/routes/reports.js) cleans up CSV files in `finally`. |
| Modules | [`src/app.js`](src/app.js) imports separate route, database, and service modules. [`package.json`](package.json) declares `"type": "module"`. CommonJS uses `require` and `module.exports`, which this project can explain during the defense. |
| npm | [`package.json`](package.json) declares dependencies and run, test, and seed scripts. [`package-lock.json`](package-lock.json) records resolved versions. |
| Built-in modules | [`src/routes/reports.js`](src/routes/reports.js) uses `node:fs/promises` and `node:path` to create a temporary CSV. [`src/db/accounts.js`](src/db/accounts.js) uses `node:crypto` for password hashes and sessions. |
| HTTP and REST | [`src/routes/products.js`](src/routes/products.js) uses GET, POST, PUT, DELETE, and PATCH with JSON routes and status codes. |
| Middleware | [`src/app.js`](src/app.js) uses Morgan to log the HTTP method, response status, and duration. Express and app middleware handle JSON, static files, sessions, roles, and errors. |
| Git and GitHub | Feature commits on `main` and Christian's test in [PR #1](https://github.com/montemayorjimmark/CS-03-Sari-Sari-Store/pull/1). |

## 7. RESTful API

The examples show selected response fields. Send JSON with `Content-Type: application/json` on POST and PUT. Protected requests use the session cookie set by login.

| Method | Path | Purpose | Request body | Example response | Role |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/health` | Check the server | — | `200 {"status":"ok"}` | Public |
| POST | `/api/auth/login` | Start a session | `{"username":"maki1","password":"<demo password>"}` | `200 {"username":"maki1","role":"owner"}` plus session cookie | Public |
| GET | `/api/auth/me` | Read current user | — | `200 {"username":"maki1","role":"owner"}` | Owner or Helper |
| POST | `/api/auth/logout` | End the session | — | `204` | Owner or Helper |
| GET | `/api/auth/users` | List active staff | — | `200 [{"id":1,"role":"owner"}]` | Owner |
| POST | `/api/auth/users` | Create staff account | `{"username":"new-helper","display_name":"Demo Helper","role":"helper","password":"<12+ characters>"}` | `201 {"username":"new-helper","role":"helper"}` | Owner |
| GET | `/api/auth/users/disabled` | List deactivated accounts | — | `200 [{"id":4,"username":"new-helper"}]` | Owner |
| DELETE | `/api/auth/users/:id` | Deactivate account and revoke sessions | — | `204` | Owner |
| PATCH | `/api/auth/users/:id/restore` | Restore a deactivated account | — | `204` | Owner |
| GET | `/api/products` | List active products | — | `200 [{"id":1,"name":"Instant noodles","stock_quantity":5}]` | Owner or Helper |
| GET | `/api/products/:id` | View a product | — | `200 {"id":1,"price_centavos":1500,"is_low_stock":true}` | Owner or Helper |
| POST | `/api/products` | Add a product | `{"name":"Instant noodles","price_centavos":1500,"stock_quantity":5,"low_stock_threshold":5}` | `201 {"id":1,"name":"Instant noodles"}` | Owner |
| PUT | `/api/products/:id` | Edit a product | Same fields as POST, with threshold optional | `200 {"id":1,"stock_quantity":8}` | Owner |
| GET | `/api/products/archived` | List removed products | — | `200 [{"id":1,"name":"Instant noodles"}]` | Owner |
| DELETE | `/api/products/:id` | Remove product from inventory and checkout | — | `204` | Owner |
| PATCH | `/api/products/:id/restore` | Restore product | — | `204` | Owner |
| GET | `/api/barcodes/:code` | Look up a name | — | `200 {"barcode":"012345678901","name":"Example product"}` | Owner |
| GET | `/api/sales` | List recent sales and items | — | `200 [{"id":1,"total_centavos":10000,"items":[]}]` | Owner or Helper |
| POST | `/api/sales` | Save a cash or utang sale | `{"items":[{"product_id":1,"quantity":2}],"payment_method":"utang","customer_name":"Demo Customer","initial_paid_centavos":6000}` | `201 {"id":1,"total_centavos":10000,"utang":{"balance_centavos":4000}}` | Owner or Helper |
| GET | `/api/utang` | List unpaid, then settled credit sales | — | `200 [{"sale_id":1,"balance_centavos":4000}]` | Owner or Helper |
| GET | `/api/utang/:id` | Read credit balance and payment history | — | `200 {"sale_id":1,"balance_centavos":4000,"payments":[]}` | Owner or Helper |
| POST | `/api/utang/:id/payments` | Pay part or all of the balance | `{"amount_centavos":2000,"request_id":"demo-payment-01"}` | `201 {"payment":{"amount_centavos":2000},"utang":{"balance_centavos":2000}}` | Owner or Helper |
| GET | `/api/reports/sales?period=day&date=2026-12-06` | Daily or monthly report as JSON | — | `200 {"period":"day","time_zone":"Asia/Manila","totals":{},"rows":[]}` | Owner |
| GET | `/api/reports/sales.csv?period=month&date=2026-12` | Download the same report | — | `200 text/csv` attachment | Owner |
| GET | `/api/reports/sales.xlsx?period=month&date=2026-12` | Download the same report as an Excel workbook | - | `200` XLSX attachment | Owner |

Cash is the default payment method. Checkout may also send `expected_total_centavos` to detect a changed price. A repeated payment request with the same `request_id` returns the original payment. Error responses have an `error` field. The routes use 400 for invalid input, 401 for a missing or invalid login, 403 for denied access, 404 for missing records, 409 for conflicts, and 503 when barcode lookup is unavailable.

## 8. External APIs and payments

| Service | Purpose | API key | Behavior |
| --- | --- | --- | --- |
| [Open Food Facts](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/) | Look up product names by barcode | None | The backend sends an app User-Agent, times out after five seconds, caches results, and suggests manual entry when no name is available. |

[Open Food Facts data and licensing](https://world.openfoodfacts.org/data). Automated tests use mocked provider responses. The team checked live barcode lookup and product-name autofill on Render.

Store staff record money they received in person. A hosted payment provider is pending instructor confirmation for CS-03.

## 9. Installation and run

Requires Git and Node.js 22.13 or newer. Run from the project folder in PowerShell:

```powershell
npm ci
Copy-Item .env.example .env
```

Copy the example only for a new setup. Edit `.env` to configure a first owner and, for a demo database, the demo-account password. Then run:

```powershell
npm run setup:owner
npm run seed
npm start
```

Open [localhost:3000](http://localhost:3000). `npm start` installs dependencies through `prestart`, builds CSS through `postinstall`, and starts the server. Use `npm run dev` for automatic restarts, or `npm run build:css` to rebuild styles. Run the owner setup once or use a seeded demo-owner login.

## 10. Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port. Defaults to 3000. |
| `INITIAL_OWNER_USERNAME` | First owner username for `npm run setup:owner`. |
| `INITIAL_OWNER_NAME` | First owner display name for setup. |
| `INITIAL_OWNER_PASSWORD` | First owner password, at least 12 characters on setup. |
| `DEMO_ACCOUNT_PASSWORD` | Password used when seeding a new demo database, at least 12 characters. |
| `SEED_DEMO_ON_START` | Set to `true` to load sample data on startup if the database is empty. Defaults to off. |
| `DATABASE_PATH` | Optional SQLite file path. Defaults to `data/store.sqlite` in the project. |
| `NODE_ENV` | Set to `production` on an HTTPS host to enable Secure session cookies. |

See [`.env.example`](.env.example) for local settings. The host sets `NODE_ENV`. Keep actual credentials in a local ignored `.env` or in the hosting service's secret settings.

## 11. Database setup and sample data

The server initializes the schema in [`src/db/database.js`](src/db/database.js) and saves the file at `data/store.sqlite`. Product prices, totals, and payments are stored as whole centavos. Run `npm run seed` once per demo database. The completed seed preserves subsequent edits or deletions when rerun.

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : signs_in
    USERS ||--o| DISABLED_USERS : can_be
    PRODUCTS ||--o| ARCHIVED_PRODUCTS : can_be
    PRODUCTS ||--o{ SALE_ITEMS : appears_in
    SALES ||--|{ SALE_ITEMS : contains
    SALES ||--o| UTANG_SALES : may_create
    UTANG_SALES ||--o{ UTANG_PAYMENTS : receives
```

| Sample records | Seed count |
| --- | ---: |
| Owners (`maki1`–`maki20`) | 20 |
| Helpers (`tol1`–`tol10`, `tian1`–`tian10`) | 20 |
| Products | 20 |
| Sales | 40 |
| Sale items | 40 |
| Utang sales | 20 |
| Utang payments | 20 |

For panel access, use the test accounts `maki1` (Owner) and `tian1` (Helper) with the configured demo password shared privately. The seed uses fictional customers, simulated prices, and activity across seven Manila calendar days. Sessions and removal records are created by app actions.

## 12. Testing

Run `npm test`. Coverage includes role permissions, account deactivation and restore, product archiving, stock deduction and rollback, utang payments, ledger ordering, Manila report cutoffs, CSV and Excel exports, and barcode success and failure using mocks. [Latest test output](docs/test-results.txt). Mark Neilson's overpayment test is in `test/utang.test.js`.

![Summary rendered from test output. 21 regular tests passed, and the engineered version passed both comparison tests.](docs/test-results.png)

## 13. Deployment

The app is [live on Render](https://cs-03-sari-sari-store.onrender.com/). To reproduce the setup, create a Render Blueprint from [`render.yaml`](render.yaml) and enter a demo account password of at least 12 characters in the dashboard. The Blueprint uses `npm ci` to install and build, starts the Node server, checks `/api/health`, and seeds an empty database on startup.

The free service uses local SQLite for fictional demo data. If Render resets the filesystem, startup seeding recreates the sample data. Changes to stock, sales, and utang made during a demo are lost when that file resets. On a service with a persistent disk, set `DATABASE_PATH` to the SQLite file inside the disk mount.

## 14. AI-generated vs. engineered comparison

The [Architecture comparison](https://cs-03-sari-sari-store.onrender.com/architecture#comparison) covers Inventory and cash-sale stock deduction. The [AI-generated draft](ai-slop/README.md) was created after the app was built because the first-prompt output was not saved. The desktop captures are both 1920 × 1080. The draft phone capture uses browser preview, and the final capture uses an actual phone.

| Inventory view | Before · Recreated AI draft | After · Engineered app |
| --- | --- | --- |
| Desktop | ![Draft Inventory on desktop](public/screenshots/before-desktop.png) | ![Engineered Inventory on desktop](public/screenshots/after-desktop.png) |
| Phone | ![Draft Inventory in phone preview](public/screenshots/before-phone.png) | ![Engineered Inventory on a phone](public/screenshots/after-phone.jpg) |

[Draft checkout](public/screenshots/before-sale.png) · [Engineered checkout](public/screenshots/sales.png) · [Shared stock-check commands](ai-slop/README.md#compare-stock-behavior) · [Comparison slides](docs/ai-comparison.pptx)

| Criterion | Recreated AI draft | Engineered app |
| --- | --- | --- |
| Code structure | One Inventory page and a small in-memory store. | Separate pages, REST routes, and SQLite store modules. |
| Readability | Inventory and checkout share a plain page. | Inventory and Sales have distinct screens and a consistent navigation. |
| Validation | A sale can leave stock below zero. | Checkout validates quantities and rejects sales that exceed stock. |
| Error handling | The sale form assumes a successful response. | The API sends a JSON error and the checkout displays it. |
| Security | Local-only sample app has no staff roles. | Sessions and role checks protect live routes. |
| Accessibility | Fields have labels and default browser controls. | Fields have labels, visible keyboard focus, and clear navigation state. |
| Responsiveness | One stacked layout at both sizes. | Desktop panels stack on phones, and tables can scroll horizontally. |
| Performance | Data lives in memory and clears on restart. | SQLite persists data while its file exists. Barcode results are cached. No timing benchmark was run. |
| Tests | 1 of 2 shared stock checks passed. Overselling left −2 units and recorded a sale. | Both checks passed. The failed sale leaves 3 units and records no sale. |
| Documentation | Local startup and comparison commands. | Architecture, API table, setup, and course-topic map. |

## 15. AI usage disclosure

ChatGPT/Codex helped scaffold features, revise the UI, implement and run tests, and draft documentation. The group reviews the changes and prepares to explain them during the defense.

## 16. Contributors

| Member | GitHub username | Contribution |
| --- | --- | --- |
| Jim Mark Montemayor | `montemayorjimmark` | Group lead, app implementation, and project integration. |
| Christian James Santos Abalos | `christianabalos` | Insufficient-stock validation test, merged in PR #1. |
| Mark Neilson Correa Tol | `miwa-cmd` | Overpayment test for the utang ledger in `test/utang.test.js`. |

### Optional Xendit test checkout

Set `XENDIT_TEST_KEY` to a Xendit development key and `XENDIT_WEBHOOK_TOKEN`
to the token from the Xendit dashboard. Render supplies the return origin.
For other hosts, set `XENDIT_RETURN_ORIGIN` to the HTTPS origin of your app.
Configure the Payment Session Completed webhook to use
`https://YOUR-APP-HOST/api/demo-payments/webhook` in the test dashboard.

Open an unpaid sale in the Utang Ledger, enter a payment amount, and select
**Pay online (Demo)**. Choose an available test method on the hosted checkout.
The ledger records the payment and displays its reference after server
verification. If the balance changed during checkout and can no longer cover
the payment, the app rejects the ledger update. Use test instruments only.

On the Sales page, add products and select **Pay online (Demo)** as the payment
method. The app verifies availability and pricing before opening Xendit and
again when recording the confirmed demo sale. Until confirmation, the cart does
not deduct stock. If prices or availability change during checkout, review the
sale instead of submitting a second payment. The sales history shows the demo
payment reference once the sale is recorded.

If Xendit rejects Payment Session creation with HTTP 403, the app tries a
test Payment Link. To receive confirmations from this fallback, configure the
Payment Link webhook in Xendit Test Mode to the same URL as Payment Session
Completed. The return page also checks the provider directly.
