# Store AR-01 Station Applications in SQLite and Render PDFs via Headless Chromium

We will store **Station Application** records (AR-01, คท.0-566/00) in a SQLite database at `/app/data/gateway.db` on the existing Coolify persistent volume, and render the 6-page Thai AR-01 PDF server-side using Headless Chromium (`puppeteer-core` + Alpine `chromium`) from an A4 HTML/CSS template with embedded Sarabun fonts. Chromium's HarfBuzz text shaping engine renders Thai OpenType GPOS mark-to-base positioning (upper vowels, lower vowels, and stacked tone marks) accurately without glyph shifting or collisions, while still delivering a direct `.pdf` file download across desktop and mobile browsers.

## Considered Options

- **`pdf-lib` with `@pdf-lib/fontkit` and Sarabun TTF**: We did this first and dropped it because `pdf-lib` does not apply OpenType GPOS `xOffset`/`yOffset` positioning for combining marks, causing Thai upper/lower vowels and tone marks to jump and misalign.
- **Browser Print-to-PDF only**: Rejected because printed output varies across mobile browsers and OS print dialogs, and does not provide a single-click `.pdf` file download.

## Consequences

- The production Alpine Docker image installs `chromium` and `harfbuzz` (~180 MB increase) and sets `CHROMIUM_PATH=/usr/bin/chromium-browser`.
- Fonts (`Sarabun-Regular.ttf`, `Sarabun-Bold.ttf`) are embedded as Base64 `@font-face` data URIs so PDF rendering requires zero external network requests.
