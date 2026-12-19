# Chia tiền ăn

A bill splitting app for Vietnamese Discord users. In fact, you can't use this app if you don't have a Discord account, and most features only work if you are in Vietnam.

Tech used:

- **Frontend:** PWA/SPA with SvelteKit/Svelte 5, shadcn, Tailwind
- **Backend:** Firebase for authentication, Supabase for database, Cloudflare Worker for backend logic

Discord OAuth is the only login method.

## Run locally

Expected development environment: Node.js 26+, Java 21+.

pnpm 12+ is the package manager for this project. You can install pnpm by running `npx get-pnpm`.

To run the app locally:

```powershell
pnpm i
pnpm dev
```

`pnpm dev` starts Firebase Auth/Firestore emulators, seeds fictional data, runs the Worker locally with Wrangler, and starts Vite. After that, you can open [the app](http://127.0.0.1:5173).

| Service                | Address               |
| ---------------------- | --------------------- |
| Frontend               | http://127.0.0.1:5173 |
| Worker API             | http://127.0.0.1:8787 |
| Firebase emulator UI   | http://127.0.0.1:4000 |
| Firestore emulator     | 127.0.0.1:8080        |
| Firebase Auth emulator | 127.0.0.1:9099        |

## Setup integrations (for production deployment)

See [docs/integrations.md](docs/integrations.md) for Discord, Firebase, Cloudflare and Vercel setup.

## Import production data to local database for easier testing

To reproduce a group's production data locally, export production data from **Dữ liệu & lưu trữ → Tải bản sao JSON**. Then run

```powershell
pnpm restore:local "C:\path\to\bill-splitting-backup.json"
```

This replaces all seven data collections for `groups/local` in the Firestore emulator.

## Testing

Run unit and end-to-end tests:

```powershell
pnpm test          # Vitest unit tests (tests/unit)
# With pnpm dev running:
pnpm test:e2e      # Playwright browser E2E tests (tests/e2e)
```

Optional static typechecks and production build checks (useful before committing or deploying, not required to run tests):

```powershell
pnpm check         # Typecheck Svelte templates and frontend/test TypeScript
pnpm check:worker  # Typecheck Cloudflare Worker TypeScript (worker/src)
pnpm build         # Verify SvelteKit production build
pnpm build:worker  # Dry-run Wrangler Worker bundle into artifacts/worker-build
```

To run the Supabase store integration tests (`tests/integration/supabase-store.test.ts`), set `LOCAL_DATABASE_TEST_URL` to a disposable local PostgreSQL database whose name ends in `_test`, then run `pnpm test:supabase`.

To start the services separately, run `pnpm emulators`, then `pnpm seed:local`, then start `pnpm dev:worker` and `pnpm dev:web`.
