# CS-03 Sari-Sari Store Inventory and Credit (Utang) Ledger

A single-store web app for inventory, cash and utang sales, collections, and sales reports.

**Live URL:** The hosted demo is pending. [GitHub repo](https://github.com/montemayorjimmark/CS-03-Sari-Sari-Store) · [Local app](http://localhost:3000/)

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
| Reports | Compare daily or monthly sales with cash received and download a CSV. Cutoffs use Manila time. |
| Accounts | Sign in, create a helper, and verify that the helper cannot edit inventory or view reports. |
| Barcode lookup | Fill a product name when Open Food Facts finds a match. Manual entry is available. |

Desktop and mobile screenshots are pending capture. Live page links for the local demo are [Inventory](http://localhost:3000/), [Sales](http://localhost:3000/sales.html), [Utang Ledger](http://localhost:3000/utang.html), and [Reports](http://localhost:3000/reports.html).

## 4. Tech stack

| Layer | Tools |
| --- | --- |
| Runtime and backend | Node.js 22.13 or newer, JavaScript ES modules, Express 5 |
| Data | SQLite through Node's built-in `node:sqlite` module |
| Frontend | HTML, browser JavaScript, Tailwind CSS 4, Chart.js 4 |
| npm packages | `express`, `morgan`, `tailwindcss`, `@tailwindcss/cli`, and `chart.js` |
| Tests | Node's built-in `node:test` and `node:assert/strict` |
| Collaboration | Git and GitHub pull requests |
| Hosting | Local Express server and Render Blueprint. Live deployment is pending. |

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

Cash is the default payment method. Checkout may also send `expected_total_centavos` to detect a changed price. A repeated payment request with the same `request_id` returns the original payment. Error responses have an `error` field. The routes use 400 for invalid input, 401 for a missing or invalid login, 403 for denied access, 404 for missing records, 409 for conflicts, and 503 when barcode lookup is unavailable.

## 8. External APIs and payments

| Service | Purpose | API key | Behavior |
| --- | --- | --- | --- |
| [Open Food Facts](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/) | Look up product names by barcode | None | The backend sends an app User-Agent, times out after five seconds, caches results, and suggests manual entry when no name is available. |

[Open Food Facts data and licensing](https://world.openfoodfacts.org/data). Automated tests use mocked provider responses. Live provider verification is pending.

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

Run `npm test`. Coverage includes role permissions, account deactivation and restore, product archiving, stock deduction and rollback, utang payments, ledger ordering, Manila report cutoffs, CSV totals, and barcode success and failure using mocks. [Latest test output](docs/test-results.txt). The screenshot for presentation is pending. Mark Neilson's overpayment test is in `test/utang.test.js`.

## 13. Deployment

Hosted deployment is pending. Create a Render Blueprint from [`render.yaml`](render.yaml) and enter a demo account password of at least 12 characters in the dashboard. The Blueprint uses `npm ci` to install and build, starts the Node server, and checks `/api/health`. It enables startup seeding for an empty database. Verify a sale, both roles, CSV download, and live barcode lookup on the hosted app. Publish the live URL in this README, the repository About box, and the group sign-up sheet.

The free service uses local SQLite for fictional demo data. If Render resets the filesystem, startup seeding recreates the sample data. Changes to stock, sales, and utang made during a demo are lost when that file resets. On a service with a persistent disk, set `DATABASE_PATH` to the SQLite file inside the disk mount.

## 14. AI-generated vs. engineered comparison

The [Architecture comparison](http://localhost:3000/architecture#comparison) lists screenshots and checks for the first AI output and the engineered app. The repository also has a functional pre-polish version at `2639ca0` and a UI polish commit at `8894a61`. The required unreviewed first-prompt baseline, matched phone and desktop screenshots, slide comparison, and test evidence against both versions are pending.

| Criterion | Pre-polish baseline | Current version |
| --- | --- | --- |
| Code structure | Each feature already had its own page and module. | Screens share navigation styling and accessible focus styles. |
| Readability | Standard stone colors and utility classes. | Consistent green accents, clearer table headings, and distinct selected navigation. |
| Validation | Product, sale, and payment input already validated. | Restores and removals show success or failure and have role checks. |
| Error handling | JSON errors and payment retry handling. | Clear messages for removing products and deactivating accounts. |
| Security | Owner and Helper session checks. | Deactivation revokes sessions and blocks sign-in. |
| Accessibility | Labels and status messages on common forms. | Visible keyboard focus and clearer navigation state. |
| Responsiveness | Basic responsive grids. | Navigation wraps and tables can scroll horizontally. |
| Performance | Local SQLite and cached barcode requests. | Same storage and cache. No benchmark has been collected. |
| Tests | Stock, sales, reports, and authentication tests. | Added checks for removal, restore, and ledger sort order. |
| Documentation | Setup and endpoint notes. | Architecture page, full endpoint table, and topic mapping. |

## 15. AI usage disclosure

ChatGPT/Codex helped scaffold features, revise the UI, implement and run tests, and draft documentation. The group reviews the changes and prepares to explain them during the defense.

## 16. Contributors

| Member | GitHub username | Contribution |
| --- | --- | --- |
| Jim Mark Montemayor | `montemayorjimmark` | Group lead, app implementation, and project integration. |
| Christian James Santos Abalos | `christianabalos` | Insufficient-stock validation test, merged in PR #1. |
| Mark Neilson Correa Tol | `miwa-cmd` | Overpayment test for the utang ledger in `test/utang.test.js`. |
