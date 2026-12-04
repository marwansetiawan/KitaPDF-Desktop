# KitaPDF privacy-first analytics

This Worker accepts optional app events, stores only daily aggregate counts by
country/event/tool/OS/version in D1, and serves an admin dashboard. It does not
store source IP addresses, device IDs, file names, or document content. Cloudflare
still processes connection metadata, including source IP, to route the request and
derive the country code.

The app's analytics endpoint is intentionally blank until a Worker has been
deployed. No telemetry is sent from a build with an empty endpoint.

## Private dashboard hosting

The dashboard stays on the Cloudflare Worker `workers.dev` hostname; GitHub
Actions deploys it from this repository. A GitHub OAuth App authenticates the
administrator, and the Worker only creates a session after GitHub confirms the
configured, verified admin email. The session is signed with an HMAC secret and
stored in a Secure, HttpOnly, SameSite=Lax cookie for eight hours. No custom
domain or GitHub Pages site is required.

The OAuth client secret, allowlisted email, and session-signing key are runtime
secrets. Do not put them in source, commit them, or send them in chat.

## Deploy

1. Create a Cloudflare account and enable its `workers.dev` subdomain. Create a
   Cloudflare D1 database named `kitapdf-analytics`:

   ```sh
   npx wrangler d1 create kitapdf-analytics
   ```

   Save the returned database ID securely. Add these three GitHub repository
   **Actions secrets** to permit the first Worker deployment:

   - `CLOUDFLARE_API_TOKEN` — token with permissions to deploy Workers and
     manage D1 in the target account.
   - `CLOUDFLARE_ACCOUNT_ID`
   - `ANALYTICS_D1_DATABASE_ID`

   The workflow deploys the Worker and applies D1 migrations. Until OAuth
   secrets are configured, the dashboard displays a locked setup screen.

2. After the first deployment, copy the Worker URL from the GitHub Actions log.
   In GitHub **Settings → Developer settings → OAuth Apps**, create an OAuth App
   with that URL as its homepage and `https://<worker-url>/auth/callback` as its
   callback URL. The app requests only the `user:email` scope.

3. Add these four GitHub Actions secrets:

   - `ANALYTICS_GITHUB_OAUTH_CLIENT_ID`
   - `ANALYTICS_GITHUB_OAUTH_CLIENT_SECRET`
   - `DASHBOARD_ADMIN_EMAIL` — the administrator's verified GitHub email.
   - `DASHBOARD_SESSION_SECRET` — at least 32 random characters. Generate one
     locally, for example with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

   The next deployment transfers these values directly into Worker secrets.
   Changes to `analytics/` on `main` automatically deploy; a manual run is also
   available from the repository Actions tab.

4. Configure a Cloudflare rate-limiting rule for `POST /api/events`. This
   endpoint is public by design so desktop users do not need an account or API
   secret.
5. After deployment, set `ANALYTICS_ENDPOINT` in
   `src/js/analytics-config.js` to `https://<worker-url>/api/events`, rebuild,
   and distribute the app. The app asks for opt-in before sending any events.
6. Open `https://<worker-url>/admin` and sign in through GitHub. Only the email
   configured in `DASHBOARD_ADMIN_EMAIL` is authorized.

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
