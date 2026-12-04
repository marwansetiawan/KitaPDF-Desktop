# KitaPDF privacy-first analytics

This Worker accepts optional app events, stores only daily aggregate counts by
country/event/tool/OS/version in D1, and serves an admin dashboard. It does not
store source IP addresses, device IDs, file names, or document content. Cloudflare
still processes connection metadata, including source IP, to route the request and
derive the country code.

The app's analytics endpoint is intentionally blank until a Worker has been
deployed. No telemetry is sent from a build with an empty endpoint.

## Private dashboard hosting

The `/admin` dashboard is served by the Worker and protected by Cloudflare
Access. Keep this same-origin setup for the private dashboard: the GitHub
repository holds the source, and GitHub Actions deploys the Worker after
Cloudflare credentials are added as repository secrets. Do not commit Cloudflare
API tokens or account credentials.

GitHub Pages is a separate static host and is not the current dashboard target.
Its default site is public, and moving this UI there would require a separate
authentication and API-origin design to preserve private access. The current
Worker dashboard can be opened at `/admin` on its Access-protected hostname.

## Deploy

1. Create a Cloudflare D1 database named `kitapdf-analytics`:

   ```sh
   npx wrangler d1 create kitapdf-analytics
   ```

   Save the returned database ID securely; it is required by the deployment
   workflow, which applies the migration automatically.

2. Add a custom hostname for the Worker and create a Cloudflare Access
   self-hosted application for that hostname. Require email one-time PIN and
   allow only the administrator email address(es). Protect `/admin*` and
   `/api/dashboard*`. The Worker independently validates the Access JWT.
3. Configure these GitHub repository **Actions secrets**:

   - `CLOUDFLARE_API_TOKEN` — token with permissions to deploy Workers and
     manage D1 in the target account.
   - `CLOUDFLARE_ACCOUNT_ID`
   - `ANALYTICS_D1_DATABASE_ID`
   - `ANALYTICS_ACCESS_TEAM_DOMAIN` — for example,
     `your-team.cloudflareaccess.com`.
   - `ANALYTICS_ACCESS_AUD` — audience tag from the Access application.
   - `ANALYTICS_ADMIN_HOSTNAME` — the custom hostname routed to the Worker.

   The workflow intentionally skips deployment until all six secrets exist.
   Once configured, changes to `analytics/` on `main` automatically apply
   migrations and deploy the Worker. A manual run is also available from the
   repository Actions tab.

4. Add a Cloudflare rate-limiting rule for `POST /api/events`. The endpoint is
   public by design so desktop users do not need an account or API secret.
5. After deployment, set `ANALYTICS_ENDPOINT` in
   `src/js/analytics-config.js` to `https://<admin-hostname>/api/events`, rebuild,
   and distribute the app. The app asks for opt-in before sending any events.
6. Open `https://<admin-hostname>/admin` and sign in using an allowlisted email.

The deployment workflow never commits or logs the generated Wrangler config.
It contains account-specific IDs and is created only on the ephemeral runner.

The scheduled Worker task removes aggregate rows older than 90 days. A user can
withdraw consent in the app at any time; this stops future events. Previously
stored totals are aggregated and cannot be associated with an individual
installation.

The previous app version sent events to a Google Apps Script endpoint without an
opt-in prompt. This Worker does not migrate or delete that older data. Disable
the old Apps Script deployment and review/delete its stored data separately;
older installed app versions may continue sending to it until they are updated.

## Event contract

The app sends only `event`, `tool`, `os`, and `version`. The Worker derives a
two-letter country code from Cloudflare request metadata and increments an
aggregate counter. Accepted events are `app_launched`, `tool_used`,
`tool_success`, and `tool_error`; document contents and file metadata are never
part of this contract.
