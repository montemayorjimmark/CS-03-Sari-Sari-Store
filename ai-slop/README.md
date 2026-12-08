# AI-generated Inventory comparison draft

ChatGPT/Codex generated this draft after the engineered app was built because the original first-prompt output was not preserved. It is a newly generated comparison baseline for the Inventory screen and cash-sale stock deduction.

## Open the draft

From the project root, install the project dependencies with `npm install` if needed, then start the draft.

```powershell
node ai-slop/server.js
```

Open [the draft Inventory page](http://127.0.0.1:3001/) on your computer. For a phone-sized screenshot, use the browser's device toolbar. Match the viewport and crop to the engineered screenshot for the same device. The draft uses in-memory sample data and resets when restarted.

## Compare stock behavior

```powershell
node ai-slop/compare-stock.js before
node ai-slop/compare-stock.js after
```

The same scenarios run against both versions. Selling 2 of 3 units succeeds in both. When asked to sell 5 of 3 units, the draft records a sale and leaves −2 units. The engineered app rejects the sale, leaves 3 units, and records no sale. The `before` command exits with a failing test for the second scenario.
