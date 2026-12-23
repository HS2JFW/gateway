# Use Google Sheets via Service Account as the Read-Only Source of Truth

We will keep the existing Google Sheet (~200 rows) as the single source of truth for **Gateway Station** data and read it server-side through the Google Sheets API using a read-only Service Account, paired with a short TTL cache (~5 minutes) and stale-while-revalidate fallback. This preserves the team's existing spreadsheet editing workflow without building an admin CMS or database, while allowing the Sheet itself to remain private and enforcing a server-side column allowlist before serving data to the public web app.

## Considered Options

- **Migrate to a database (e.g., PostgreSQL / Supabase)**: Rejected because ~200 rows do not justify database hosting or building a separate data-entry UI when maintainers already work comfortably in Google Sheets.
- **Publish the Google Sheet as public CSV/JSON**: Rejected because exposing the Sheet directly prevents column-level privacy filtering and makes it harder to keep internal or unverified columns private.

## Consequences

- Every Sheet row must pass through a server-side validation and normalization layer so malformed coordinates, inconsistent province names, or mixed date formats never break the map UI.
- If the Google Sheets API is temporarily unavailable, the server continues serving the last known good cached snapshot rather than returning an error.
