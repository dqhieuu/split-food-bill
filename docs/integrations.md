# Integrations setup

SvelteKit frontend on Vercel, Cloudflare Worker backend, Firebase Authentication, Discord OAuth/bot APIs, and Supabase Postgres via Hyperdrive. Local development uses the Firebase Auth emulator and a local PostgreSQL database.

## Local development

```powershell
pnpm i
pnpm dev
```

Use Node.js 26, Java 21+, and Docker Desktop for the automatic local PostgreSQL container (or point `SUPABASE_DATABASE_URL` at an existing local PostgreSQL server). `pnpm dev` starts the Firebase Auth emulator, seeds local data in PostgreSQL, runs Wrangler (`127.0.0.1:8787`), and starts Vite (`127.0.0.1:5173`). Log in with a mock Discord account.

Alternatively, run processes separately with `pnpm emulators`, `pnpm seed:local`, `pnpm dev:worker`, and `pnpm dev:web`.

- Seeded admin: Minh An (`discord_100000000000000001`).
- With **Giao diện QA** enabled, **Thành viên & quản lý** includes a local Discord REPL for `/balance` and QR payment flows via `POST /api/discord/repl` (local only, no bot/token needed).

## Production secrets file

Create `.dev.vars.production.json` from this template and fill in the values as you complete the setup steps. Do not commit the filled file.

```json
{
	"FIREBASE_CLIENT_EMAIL": "",
	"FIREBASE_PRIVATE_KEY": "",
	"DISCORD_CLIENT_ID": "",
	"DISCORD_CLIENT_SECRET": "",
	"DISCORD_BOT_TOKEN": "",
	"DISCORD_PUBLIC_KEY": "",
	"DISCORD_ADMIN_IDS": "",
	"DISCORD_GUILD_IDS": ""
}
```

- `FIREBASE_PRIVATE_KEY`: service-account private key, with newlines escaped or serialized as JSON.
- `DISCORD_GUILD_IDS`: optional; leave blank to allow all servers.

## Connect Discord

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications), then copy its client ID and OAuth client secret into `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in `.dev.vars.production.json`.
2. Enable the bot and **Server Members Intent** (`GUILD_MEMBERS`). Copy the bot token into `DISCORD_BOT_TOKEN` in `.dev.vars.production.json`, then invite the bot to your server with the `bot` scope (it needs permission to send DMs).
3. Under OAuth2, add `https://YOUR-WORKER-HOST/auth/callback` as a redirect URI.
4. Under General Information, copy the **Public Key** (64-character hex string) into `DISCORD_PUBLIC_KEY` in `.dev.vars.production.json`.
5. Under General Information, set **Interactions Endpoint URL** to `https://YOUR-WORKER-HOST/discord/interactions`.
6. After deploying the Worker, register `/balance`:

   ```powershell
   pnpm discord:register-commands
   # or for one server:
   pnpm discord:register-commands --guild <guildId>
   ```

7. Enable Developer Mode, copy admin Discord IDs, and set them in `DISCORD_ADMIN_IDS` (comma-separated) in `.dev.vars.production.json`. Optionally restrict servers with `DISCORD_GUILD_IDS` in `.dev.vars.production.json`.

## Connect Firebase

1. Create a Firebase project and register a web app.
2. Enable Firebase Authentication with email/password and anonymous sign-in disabled. Add your frontend domain under Authorized domains.
3. Copy the web app's `projectId`, `apiKey` and `authDomain` into `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY` and `FIREBASE_AUTH_DOMAIN` in `wrangler.jsonc` (see [Configure Cloudflare](#configure-cloudflare)).
4. Create a Google service account, download a JSON key, and copy its `client_email` and `private_key` into `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` in `.dev.vars.production.json`.

## Supabase database

All application data is stored in Supabase PostgreSQL using the private `app_data.documents` schema defined in [supabase/migrations/202610280001_documents.sql](../supabase/migrations/202610280001_documents.sql). Production connects through the `SUPABASE_DB` Hyperdrive binding in `wrangler.jsonc`. Local development applies the SQL migrations automatically during `pnpm seed:local`; set `SUPABASE_DATABASE_URL` in `.dev.vars` to use a different local PostgreSQL server. `SUPABASE_DATABASE_URL` (with `SUPABASE_DB_CA` if needed) also overrides the direct connection outside Cloudflare Workers.

## Configure Cloudflare

1. Edit the top-level production `vars` in `wrangler.jsonc`:

| Variable               | Production value                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `APP_ENV`              | `production`                                                                         |
| `FRONTEND_ORIGIN`      | Exact HTTPS frontend origin, e.g. `https://food.example.com`, with no trailing slash |
| `FIREBASE_PROJECT_ID`  | Real Firebase project ID                                                             |
| `FIREBASE_API_KEY`     | Public Firebase web API key                                                          |
| `FIREBASE_AUTH_DOMAIN` | Usually `<project>.firebaseapp.com`                                                  |

2. Confirm the Worker has a stable public URL (with `workers_dev: true`, enable it under Workers & Pages → Settings → Domains & Routes if needed).
3. Confirm `.dev.vars.production.json` is filled in from the template above.
4. Check and deploy:

```powershell
pnpm exec wrangler login
pnpm check:worker
pnpm build:worker
pnpm deploy:worker --secrets-file .dev.vars.production.json
```

After deployment, confirm `https://YOUR-WORKER-HOST/health` responds successfully.

## Connect Vercel

1. Import this repository into Vercel using the repository root and SvelteKit framework detection.
2. Set Project Settings → Environments → Production → Branch Tracking to `master`.
3. In Vercel Project Settings → Environment Variables, set `VITE_WORKER_API_URL=https://YOUR-WORKER-HOST` (optionally `VITE_APP_ENV=production`), then redeploy so the build picks it up.
4. In `wrangler.jsonc`, set `FRONTEND_ORIGIN` to the same frontend domain.
5. Keep Firebase service-account, Discord and Cloudflare secrets on Cloudflare only; Vercel needs only the Worker URL.

For previews that require login, use a separate staging Worker, Firebase project and frontend origin.

## Auth, data and roles

- Login uses Discord OAuth followed by a one-use handoff to a Firebase custom token. The browser sends Firebase ID tokens to `/api/*`; the Worker verifies them and derives the actor from the token.
- Firebase UID and storage IDs are `discord_<snowflake>`.
- **Global admin:** create groups and list bot servers/members. **Group admin:** manage members, roles, profiles, sync, import, notifications and debt simplification. **Active group member:** read group state, create bills, update their own profile and confirm their own QR payments. Inactive members cannot access group data.
- `DISCORD_ADMIN_IDS` grants global admin on login/import; existing roles are preserved until changed in trusted database administration.
- Storage paths: `users/{userId}`, `groups/{groupId}`, `discordGuilds/{guildId}`, and group subcollections `members`, `bills`, `ledger`, `receipts`, `settlements`, `archives`, `audit`. Discord QR flow state uses `discordQrPayments/{id}` and `discordBalanceSessions/{id}`.
- Bank suggestions are bundled locally from VietQR; QR payloads are generated locally with no third-party QR lookup.
- Bill notifications use Discord DM outbox receipts; one recipient failure never rolls back a bill or debt entry. Local mode simulates delivery.

## API permissions

All `/api/*` routes require `Authorization: Bearer <Firebase ID token>`. Request JSON cannot override the authenticated actor.

| Method / path                                                    | Access                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------- |
| `GET /health`, `GET /config`                                     | Public configuration/health                                         |
| `GET /auth/discord`, `GET /auth/callback`, `POST /auth/exchange` | OAuth flow                                                          |
| `POST /discord/interactions`                                     | Discord webhook verified with Ed25519 (`DISCORD_PUBLIC_KEY`)        |
| `GET/POST /auth/mock`                                            | Loopback local environment only                                     |
| `POST /api/discord/repl`                                         | Signed-in local user only; bypasses Discord signatures locally      |
| `GET /api/session`                                               | Signed-in user; returns active groups and selection                 |
| `POST /api/groups`                                               | Global admin; `{name, discordGuildId}`                              |
| `POST /api/groups/{id}/select`                                   | Active group member; remembers selection                            |
| `GET /api/groups/{id}/state`                                     | Active group member                                                 |
| `POST /api/groups/{id}/commands/{command}`                       | Active membership plus command-specific role                        |
| `GET /api/discord/guilds`                                        | Global admin; `?groupId=` also permits an active group admin        |
| `GET /api/discord/guilds/{guildId}/members`                      | Global admin or active group admin with matching `?groupId=`        |
| `POST /api/admin/database-reset`                                 | Start: global admin; continue: verified UID of the initiating admin |

## Database reset

Global admins can reset all application data from group management by typing `XÓA TOÀN BỘ`. It recursively deletes all collections/documents, including unknown collections; Firebase Auth identities, Worker secrets and Durable Object state remain. The initiating admin is recreated on next login if listed in `DISCORD_ADMIN_IDS`. In-progress checkpoints expire after one hour.

## Verification

```powershell
pnpm check
pnpm check:worker
pnpm test
pnpm build
pnpm build:worker
# Requires the local development stack:
pnpm test:e2e
```

Current limits: Discord group creation/sync supports up to 200 members, transactions up to 450 changed documents, and frontend state polls every 15 seconds while visible. Real Discord/Firebase credentials and permissions must be verified in staging.
