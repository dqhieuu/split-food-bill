import type { DurableObjectNamespace, R2Bucket, Hyperdrive } from '@cloudflare/workers-types';
export interface Env {
	APP_ENV: 'local' | 'production';
	FRONTEND_ORIGIN: string;
	SUPABASE_DATABASE_URL?: string;
	SUPABASE_DB_CA?: string;
	/** Cloudflare-managed connection pool with verified TLS to Supabase. */
	SUPABASE_DB?: Hyperdrive;
	FIREBASE_PROJECT_ID: string;
	FIREBASE_API_KEY: string;
	FIREBASE_AUTH_DOMAIN: string;
	FIREBASE_AUTH_EMULATOR_HOST?: string;
	FIREBASE_CLIENT_EMAIL?: string;
	FIREBASE_PRIVATE_KEY?: string;
	DISCORD_CLIENT_ID?: string;
	DISCORD_CLIENT_SECRET?: string;
	DISCORD_BOT_TOKEN?: string;
	/** Hex-encoded Ed25519 application public key for verifying Discord Interactions webhook signatures. */
	DISCORD_PUBLIC_KEY?: string;
	DISCORD_ADMIN_IDS?: string;
	DISCORD_GUILD_IDS?: string;
	AUTH_SESSIONS: DurableObjectNamespace;
	/** Receipt photos; optional so the ledger keeps working before the bucket is provisioned. */
	BILL_IMAGES?: R2Bucket;
}
export function isLocal(env: Env) {
	return env.APP_ENV === 'local';
}
/** Local dev may be opened through either loopback hostname, e.g. localhost or 127.0.0.1. */
export function isAllowedFrontendOrigin(
	origin: string,
	env: Pick<Env, 'APP_ENV' | 'FRONTEND_ORIGIN'>
) {
	if (origin === env.FRONTEND_ORIGIN) return true;
	if (env.APP_ENV !== 'local') return false;
	try {
		const candidate = new URL(origin);
		const frontend = new URL(env.FRONTEND_ORIGIN);
		const loopback = (hostname: string) => hostname === '127.0.0.1' || hostname === 'localhost';
		return (
			candidate.protocol === frontend.protocol &&
			candidate.port === frontend.port &&
			loopback(candidate.hostname) &&
			loopback(frontend.hostname)
		);
	} catch {
		return false;
	}
}
export function assertEnvironment(env: Env, request: Request) {
	if (!env.SUPABASE_DATABASE_URL && !env.SUPABASE_DB)
		throw new Error('Supabase database connection is not configured.');
	if (isLocal(env)) {
		if (
			!['127.0.0.1', 'localhost'].includes(new URL(request.url).hostname) ||
			env.FIREBASE_PROJECT_ID !== 'demo-split-food-bill' ||
			env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099'
		)
			throw new Error('Local mocks require loopback hosts and the demo Firebase project.');
	} else if (
		env.APP_ENV !== 'production' ||
		env.FIREBASE_AUTH_EMULATOR_HOST ||
		env.FIREBASE_PROJECT_ID === 'demo-split-food-bill' ||
		env.FIREBASE_PROJECT_ID.startsWith('configure-') ||
		!env.FIREBASE_API_KEY ||
		env.FIREBASE_API_KEY.startsWith('configure-') ||
		!env.FIREBASE_AUTH_DOMAIN ||
		env.FIREBASE_AUTH_DOMAIN.startsWith('configure-') ||
		env.FRONTEND_ORIGIN.includes('.invalid') ||
		!env.FRONTEND_ORIGIN.startsWith('https://') ||
		!env.FIREBASE_CLIENT_EMAIL ||
		!env.FIREBASE_PRIVATE_KEY ||
		!env.DISCORD_CLIENT_ID ||
		!env.DISCORD_CLIENT_SECRET ||
		!env.DISCORD_BOT_TOKEN
	) {
		throw new Error('Production services are not fully configured.');
	}
}
