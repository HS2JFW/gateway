# Persist Admin Configuration and Coverage Overlays in a Docker Volume

We will store runtime system configuration (`config.json`, with sensitive credentials encrypted using AES-256-GCM) and uploaded **Coverage Overlays** (`coverage/`) on a persistent Docker volume mounted at `/app/data` on Coolify rather than adding a relational database or external object storage. Runtime settings saved by an **Administrator** override environment variable defaults, while keeping the deployment lightweight and single-container for a small team managing ~200 stations.

## Considered Options

- **PostgreSQL + S3/Object Storage**: Rejected because ~200 stations and a small set of admin settings do not justify managing database migrations and external bucket credentials when a single Coolify persistent volume solves persistence directly.
- **Environment variables only (no runtime persistence)**: Rejected because updating Google Sheet settings, network colors, column allowlists, or uploading Radio Mobile `.zip` files would require manual Coolify redeploys every time.

## Consequences

- Uploaded **Coverage Overlays** must be served through a dynamic route (`/api/coverage/[filename]`) rather than Next.js static `public/` serving so newly uploaded files appear immediately without rebuilding.
- The deployment assumes a single running container instance sharing the `/app/data` mount (standard for Coolify single-server hosting).
