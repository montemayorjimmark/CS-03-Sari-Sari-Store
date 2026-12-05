# CS-03 Sari-Sari Store Inventory and Utang Ledger

ELEC3 Group 4 case study for managing products, sales, and customer credit.

## Local setup

Use Node.js 22.13 or newer. From the project folder in PowerShell, run:

```powershell
Copy-Item .env.example .env
npm start
```

`npm start` installs the dependencies, builds the Tailwind stylesheet, and starts the app. Open `http://localhost:3000` for the home page or `http://localhost:3000/api/health` for the server status. Change `PORT` in `.env` if needed for `npm run dev`.

After installing dependencies, use `npm run dev` to restart the server when source files change, `npm run build:css` to rebuild the stylesheet, and `npm test` to check that the home page and health endpoint respond.

The server creates a local SQLite database at `data/store.sqlite` on startup. Every clone has its own database file, which Git ignores. Product prices are stored as whole centavos so currency calculations use integers.
