import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../worker/src/index';
import type { Env } from '../../worker/src/env';
import { createStore } from '../../worker/src/database';
import { InteractionResponseType, InteractionType } from '../../worker/src/discord-interactions';

vi.mock('../../worker/src/database', () => ({ createStore: vi.fn() }));
vi.mock('../../worker/src/oauth', () => ({ oauth: vi.fn(async () => null) }));
vi.mock('../../worker/src/identity', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../worker/src/identity')>();
	return {
		...actual,
		authenticatedUser: vi.fn(async () => ({
			id: 'discord_100000000000000001',
			role: 'admin'
		})),
		sessionOperation: vi.fn(async () => null)
	};
});

function localEnv(overrides: Partial<Env> = {}): Env {
	return {
		APP_ENV: 'local',
		FRONTEND_ORIGIN: 'http://127.0.0.1:5173',
		SUPABASE_DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54329/split_food_bill_test',
		FIREBASE_PROJECT_ID: 'demo-split-food-bill',
		FIREBASE_API_KEY: 'demo-split-food-bill-key',
		FIREBASE_AUTH_DOMAIN: 'localhost',
		FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
		...overrides
	} as Env;
}

function productionEnv(): Env {
	return {
		APP_ENV: 'production',
		FRONTEND_ORIGIN: 'https://app.example',
		SUPABASE_DATABASE_URL: 'postgresql://user:pass@db.example/test',
		FIREBASE_PROJECT_ID: 'real-project',
		FIREBASE_API_KEY: 'real-api-key',
		FIREBASE_AUTH_DOMAIN: 'real-project.firebaseapp.com',
		FIREBASE_CLIENT_EMAIL: 'service@real-project.iam.gserviceaccount.com',
		FIREBASE_PRIVATE_KEY: 'private-key',
		DISCORD_CLIENT_ID: '999000000000000001',
		DISCORD_CLIENT_SECRET: 'secret',
		DISCORD_BOT_TOKEN: 'bot-token'
	} as Env;
}

function memoryStore() {
	return {
		async get<T>() {
			return null as T | null;
		},
		async getMany<T>() {
			return new Map<string, T | null>();
		},
		async list<T>() {
			return [] as T[];
		},
		write: vi.fn(),
		delete: vi.fn(),
		commit: vi.fn(async () => {}),
		transaction: vi.fn(),
		collectionIds: vi.fn(),
		documentPaths: vi.fn(),
		close: vi.fn(async () => {})
	};
}

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(createStore).mockReturnValue(memoryStore() as unknown as ReturnType<typeof createStore>);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('local Discord REPL endpoint', () => {
	it('handles interaction payloads locally without a Discord signature or public key', async () => {
		const response = await worker.fetch(
			new Request('http://127.0.0.1:8787/api/discord/repl', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ type: InteractionType.PING })
			}),
			localEnv()
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ type: InteractionResponseType.PONG });

		const command = await worker.fetch(
			new Request('http://127.0.0.1:8787/api/discord/repl', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					type: InteractionType.APPLICATION_COMMAND,
					user: { id: '100000000000000001' },
					data: { name: 'balance' }
				})
			}),
			localEnv()
		);
		expect(command.status).toBe(200);
		expect(await command.json()).toMatchObject({
			type: InteractionResponseType.CHANNEL_MESSAGE_WITH_SOURCE,
			data: { content: 'Bạn đang không ở trong nhóm ăn uống nào.' }
		});
	});

	it('rejects invalid interaction payloads', async () => {
		const response = await worker.fetch(
			new Request('http://127.0.0.1:8787/api/discord/repl', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(null)
			}),
			localEnv()
		);
		expect(response.status).toBe(400);
	});

	it('is unavailable in production', async () => {
		const response = await worker.fetch(
			new Request('https://worker.example/api/discord/repl', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ type: InteractionType.PING })
			}),
			productionEnv()
		);
		expect(response.status).toBe(404);
	});
});
