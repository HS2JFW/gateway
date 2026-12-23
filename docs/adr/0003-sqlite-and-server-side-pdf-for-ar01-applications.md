# Store AR-01 Station Applications in SQLite and Generate PDFs Server-Side

We will store **Station Application** records (AR-01, คท.0-566/00) in a SQLite database at `/app/data/gateway.db` on the existing Coolify persistent volume, and generate the 6-page Thai AR-01 PDF server-side using `pdf-lib` with embedded Thai Sarabun fonts. This keeps deployment single-container without adding a separate database service or a heavy headless Chromium runtime, while preserving relational querying, status workflow, and deterministic PDF output across desktop and mobile devices.

## Considered Options

- **PostgreSQL + Headless Chromium (Puppeteer/Playwright)**: Rejected because adding a separate database server and a ~300 MB Chromium binary significantly increases Coolify memory and operational overhead for hundreds of applications per year.
- **Browser Print-to-PDF only**: Rejected because printed layouts vary across mobile browsers and operating systems, making official multi-page Thai government forms unreliable.

## Consequences

- SQLite runs inside the same `/app/data` persistent volume as `config.json` and uploaded **Coverage Overlays**, so backing up `/app/data` captures all runtime state.
- Application PDFs contain personal data (PDPA) and must only be downloadable via either an authenticated **Administrator** session or a high-entropy per-submission download token issued at submission time.
