# Multi-Role Approval Workflow, Self-Provisioned Social Login, and SMTP Email Delivery

We will implement a 5-stage AR-01 licensing workflow (`submitted` → `association_approved` → `license_issued`, plus `association_rejected` / `nbtc_rejected`) backed by SQLite tables (`users`, `station_applications`, `application_events`) inside `/app/data/gateway.db`, with uploaded **Station License** files stored in `/app/data/licenses/`. Anyone signing in via Google or LINE OAuth (or email/password) starts with the `applicant` role, and an **Administrator** promotes trusted accounts to `control_association` (with 1 or more assigned provinces) or `nbtc_officer` in `/admin`. Email notifications (with AR-01 PDF and **Station License** attachments) are sent via configurable SMTP (`nodemailer`) with credentials encrypted at rest using AES-256-GCM.

## Considered Options

- **Pre-assigned email allowlist for Social Login**: Rejected in favor of self-provisioned `applicant` accounts promoted by an **Administrator**, because LINE Login accounts do not always expose an email address and self-registration simplifies onboarding for provincial associations.
- **External SSO (Authentik) + proprietary Email API (Resend/SendGrid)**: Rejected to keep user management, province assignment, OAuth settings, and SMTP configuration self-contained inside `/admin` with zero vendor lock-in.

## Consequences

- `ADMIN_PASSWORD` continues to work as a break-glass Super Admin login so an **Administrator** can never be locked out if OAuth or database users are misconfigured.
- Email delivery failures never roll back database state transitions; each email attempt is logged in `application_events` and **NBTC Officers** / **Administrators** can trigger a manual resend.
