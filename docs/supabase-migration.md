# Supabase database migration

Firebase Authentication and Discord login stay unchanged. Business data lives in Supabase Postgres (`app_data.documents`), receipt images remain in Cloudflare R2, and OAuth/rate-limit state remains in the Cloudflare Durable Object.

Production uses Supabase project `ddqukbyrnkskahljtojf` with `DATABASE_PROVIDER=supabase`. Local development remains on the Firestore/Auth emulators. The original production Firestore database is preserved.

## Storage and access

- `app_data.documents` stores each document's full path and JSON object in a private schema. The table has no browser access; the Worker verifies the Firebase ID token and group membership before reading or writing.
- Production connects through the `SUPABASE_DB` Hyperdrive binding declared in `wrangler.jsonc`. Never add that remote binding to the `local` environment in `wrangler.jsonc`.
- Financial transactions use PostgreSQL `SERIALIZABLE` isolation with conflict retries.

## Configuration

Use the `.dev.vars.production.json` template in [integrations.md](integrations.md#production-secrets-file) and fill in `SUPABASE_DATABASE_URL` from the Supabase project's **Connect** dialog. Copy a PostgreSQL URI (not the HTTPS project URL) and percent-encode special password characters. Use a direct or session-pooler URI for the migration CLI; the Worker uses Hyperdrive.

Check connectivity and create the private schema/table:

```powershell
pnpm migrate:supabase check
pnpm migrate:supabase schema
```

## Export, import and verify

Use a new snapshot filename for each export:

```powershell
pnpm migrate:supabase export --snapshot artifacts/migration/firestore-final.json
pnpm migrate:supabase import --snapshot artifacts/migration/firestore-final.json
pnpm migrate:supabase verify --snapshot artifacts/migration/firestore-final.json
```

- Default source project: `split-food-bill`; override with `--project`. Use `--secrets` for another secrets file.
- Local testing requires `--mode local` with the demo project and loopback emulators/database.
- Snapshots contain private app data and must stay outside Git. Keep every export filename distinct.
- Import aborts on conflicting or unexpected target data and is safe to retry when the target already contains the same records.
- `verify` compares every path, JSON field and the snapshot checksum.

## Production cutover

1. Stop writes and pause API traffic, or deploy with `DATABASE_MAINTENANCE=true` while still on Firestore.
2. Export a final snapshot to a new filename.
3. Import the snapshot into an empty Supabase target and require exact verification.
4. Deploy with `DATABASE_PROVIDER=supabase` (keep `DATABASE_MAINTENANCE=true` during deployment).
5. Turn off maintenance mode and verify login, group selection, balances, bills/images, ledger history and permission denials.
6. Keep the Firestore database and frozen snapshot until the new deployment is stable.

Do not enable automatic deployment of the provider switch before data is verified. After Supabase accepts new writes, do not switch back to Firestore without reconciling those changes. Historical deployment details and the completed cutover are recorded in the migration artifacts; the switch was completed on October 28, 2026.

## Verification

```powershell
pnpm check
pnpm check:worker
pnpm test
pnpm build:worker
```

Integration tests need a disposable PostgreSQL database ending in `_test`:

```powershell
$env:LOCAL_DATABASE_TEST_URL = 'postgresql://postgres:local-migration-tests-only@127.0.0.1:54329/lunchroom_test'
pnpm test:supabase
```
