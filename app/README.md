# תקציב משפחתי חרדי — Haredi household budget

Static web app (Hebrew default, optional Russian). All data stays on the device (`localStorage`). No server, no paid services, no external CDNs — Chart.js and SheetJS are vendored under `vendor/`.

## Netlify publish folder

**Publish directory: `app/`** (the contents of this folder are the site root).

If the Netlify site is linked to the whole repository, set **Base directory** to `app`, or use the repo-root `netlify.toml` (already sets `base = "app"`). There is **no build step** — output is these static files as-is.

## Run locally

Any static file server from this folder:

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
