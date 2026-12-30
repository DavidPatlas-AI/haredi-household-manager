# תקציב משפחתי חרדי — Haredi household budget

Static web app (Hebrew default, optional Russian). Solo use keeps all data on the device (`localStorage`). An optional shared household encrypts the budget in the browser and syncs ciphertext through a Netlify Function. No paid services and no external CDNs — Chart.js, SheetJS, and the QR encoder are vendored under `vendor/`.

## Netlify publish folder

Repo-root `netlify.toml` sets **base** to `app` and **publish** to `dist`. The build copies the static files into `app/dist`.

**Functions folder: `app/netlify/functions/`** (`household.mjs`, served at `/api/household`).

Shared-account design: `SHARED_ACCOUNT.md`.

## Run locally

Solo mode works from any static file server in this folder. Shared sync needs the local API server from the repo root:

```bash
node scripts/local-sync-server.mjs
```

Or a static server alone:

```bash
cd app
python3 -m http.server 8080
```

Open `http://localhost:8080`.  
Or open `index.html` directly in a browser (service worker needs http/https, not `file://`).

## Features

- Mesila (מסילה) category tree: monthly/yearly income and expenses, Hebrew labels from the forms, Russian translations; older category ids stay valid but hidden
- Home: monthly balance, Mesila yearly + weighted balances (with/without debt repayments), yearly and multi-year fund set-asides
- Quick add (`+`) with searchable, grouped category picker (~2 taps)
- Planned vs actual per category; expense classification מצוה / חיוני / מועיל / מותרות with a report
- Debts screen: loans/gemach/credit, overdue bills, other debts, assets vs liabilities
- History: edit/delete, filter by month and category
- Reports: category doughnut, month-over-month, classification breakdown
- Ma'aser calculator (10% / chomesh 20%)
- Holiday budgets, gemach loans, savings goals, monthly limits, recurring expenses
- Hebrew calendar month via `Intl` (offline)
- Backup/restore JSON (v1 and v2); CSV and Excel import/export with duplicate detection
- PWA: `manifest.webmanifest` + `sw.js` for install/offline

Category source notes: `data/mesila-structure.md`, `data/mesila-categories.json`.

## Languages

Toggle **עב / RU** in the header. UI strings and category labels are fully translated.
