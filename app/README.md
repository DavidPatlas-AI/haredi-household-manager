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

- Home: month balance, income/expenses, quick add (`+`)
- History: edit/delete, filter by month and category
- Reports: category doughnut + month-over-month bars
- Ma'aser calculator (10% / chomesh 20%)
- Holiday budgets (planned vs actual)
- Gemach loans and repayments
- Savings goals, monthly category limits, recurring expenses
- Hebrew calendar month via `Intl` (offline)
- Backup/restore JSON; CSV and Excel import/export
- PWA: `manifest.webmanifest` + `sw.js` for install/offline

## Languages

Toggle **עב / RU** in the header. UI strings and category labels are fully translated.
