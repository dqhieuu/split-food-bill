import { expect, type Page, type Route } from '@playwright/test';
import { registerHooks } from 'node:module';
import { ZodError } from 'zod';
import type { FinishId, GachaState } from '../../src/lib/domain/check-in';
import type { CardKey, FarmState, LogEntry } from '../../src/lib/domain/farm/types';
import type { Env } from '../../worker/src/env';
import type { DataStore, Write } from '../../worker/src/store';

// The card catalogue is a JSON import that the bundler allows and plain Node does not, so the rules are loaded late.
registerHooks({
	load: (url, context, next) =>
		next(url, url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context)
});
const { ACHIEVEMENTS } = await import('../../src/lib/domain/achievement-list');
const { emptyGachaState } = await import('../../src/lib/domain/check-in');
const { held } = await import('../../src/lib/domain/farm/cards');
const { newFarm } = await import('../../src/lib/domain/farm/layout');
const { DomainError } = await import('../../src/lib/domain/ledger');
const { farmAction, farmRoute } = await import('../../worker/src/farm');
const { gachaRoute } = await import('../../worker/src/gacha');
const { farmCheat } = await import('../../worker/src/farm/cheat');
const { customToken } = await import('../../worker/src/identity');
export const { ITEMS } = await import('../../src/lib/domain/farm/items');
export const { LEVELS } = await import('../../src/lib/domain/farm/levels');
export const { smashOdds } = await import('../../src/lib/domain/farm/smash');
export const { CARDS } = await import('../../src/lib/domain/gacha');

/**
 * The whole app behind the page, in memory: the Worker's own farm and gacha rules on made-up members. Nothing reaches
 * the Worker, so nothing is read from or written to anybody's group.
 */
export const AN = 'discord_100000000000000001';
export const BINH = 'discord_100000000000000002';
export const CHI = 'discord_100000000000000003';
const NAMES: Record<string, string> = { [AN]: 'An', [BINH]: 'Bình', [CHI]: 'Chi' };
/** Wednesday, noon in Vietnam. */
export const START = Date.parse('2026-12-23T05:00:00Z');
export const TODAY = '2026-12-23';

export type Cards = Partial<Record<CardKey, number>>;
type Sent = { action: string; body: Record<string, unknown>; status: number; result?: unknown };

/** Repeatable numbers in [0, 1). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

function gachaOf(cards: Cards): GachaState {
	const state = emptyGachaState();
	for (const [key, count] of Object.entries(cards)) {
		const [cardId, finish] = key.split(':');
		state.cards[cardId] ??= { first: '2026-12-01', copies: {} };
		state.cards[cardId].copies[finish as FinishId] = count;
	}
	// Every badge already announced, so no badge news covers the page.
	state.badgesSeen = Object.fromEntries(ACHIEVEMENTS.map(({ id }) => [id, 5]));
	return state;
}

export function farmServer(seed = 67) {
	const documents = new Map<string, object>([['groups/local', { id: 'local', version: 1 }]]);
	for (const uid of [AN, BINH, CHI])
		documents.set(`groups/local/members/${uid}`, { id: uid, active: true, role: 'member' });
	const get = async (key: string) => structuredClone(documents.get(key) ?? null);
	let queue: Promise<unknown> = Promise.resolve();
	const store = {
		get,
		getMany: async (keys: string[]) =>
			new Map(await Promise.all(keys.map(async (key) => [key, await get(key)] as const))),
		list: async (path: string) =>
			[...documents.keys()]
				.filter((key) => key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/'))
				.sort()
				.map((key) => structuredClone(documents.get(key))),
		write: (key: string, value: object) => ({ path: key, value }),
		delete: (key: string) => ({ path: key, delete: true }),
		transaction: (operation: (tx: string, writes: Write[]) => Promise<unknown>) => {
			const run = queue.then(async () => {
				const writes: Write[] = [];
				const result = await operation('tx', writes);
				for (const write of writes)
					if ('value' in write) documents.set(write.path, JSON.parse(JSON.stringify(write.value)));
					else documents.delete(write.path);
				return result;
			});
			queue = run.catch(() => {});
			return run;
		}
	} as unknown as DataStore;

	const chance = seeded(seed);
	let script: number[] = [];
	/** The next draws are the scripted ones, then the seeded ones again. */
	const random = () => script.shift() ?? chance();
	const farm = (uid = AN) => documents.get(`groups/local/farm/${uid}`) as FarmState;
	const gacha = (uid = AN) => documents.get(`groups/local/gacha/${uid}`) as GachaState;
	let requests = 0;

	const server = {
		now: START,
		/** A build of the Worker from before the farm. */
		missing: false,
		/** The date the gacha tells the page, or '' for the real one. */
		gachaDay: '',
		/** The action whose next answer is lost on the way back, after the server has done it. */
		lose: '',
		sent: [] as Sent[],
		/** Requests nothing here answers; a test fails if there are any. */
		strays: [] as string[],
		farm,
		gacha,
		script: (...numbers: number[]) => (script = numbers),
		count: (key: CardKey, uid = AN) => held(gacha(uid), farm(uid), key),
		cards(uid: string, cards: Cards) {
			documents.set(`groups/local/gacha/${uid}`, gachaOf(cards));
		},
		/** A member with these cards and a farm that is already open. */
		settle(uid: string, cards: Cards, state: Partial<FarmState> = {}) {
			server.cards(uid, cards);
			documents.set(`groups/local/farm/${uid}`, {
				...newFarm(uid, START),
				autoFill: false,
				seenAt: START - 1,
				...state
			});
		},
		diary(uid: string, entries: LogEntry[]) {
			documents.set(`groups/local/farmLog/${uid}`, { entries, days: [] });
		},
		/** What another member does meanwhile. */
		act(uid: string, action: string, body: object = {}, at?: number) {
			const played = ['raid', 'box', 'smash', 'swap'].includes(action);
			const requestId = `00000000-0000-4000-8000-${String(++requests).padStart(12, '0')}`;
			return farmAction(
				store,
				'local',
				uid,
				action,
				played ? { ...body, requestId } : body,
				new Date(at ?? server.now),
				random
			);
		},
		install
	};

	async function answer(route: Route, work: () => Promise<unknown>) {
		try {
			await route.fulfill({ json: await work() });
			return 200;
		} catch (error) {
			const status = error instanceof DomainError ? error.status : error instanceof ZodError ? 400 : 500;
			await route.fulfill({ status, json: { message: (error as Error).message } });
			return status;
		}
	}

	async function farmRequest(route: Route) {
		if (server.missing) return route.fulfill({ status: 404, json: { message: 'Không tìm thấy API.' } });
		const request = route.request();
		const action = new URL(request.url()).pathname.split('/farm')[1].slice(1) || undefined;
		if (request.method() === 'GET')
			return void (await answer(route, () =>
				farmRoute(store, 'local', AN, action, new Request(request.url()), new Date(server.now))
			));
		const sent: Sent = { action: action!, body: request.postDataJSON(), status: 0 };
		server.sent.push(sent);
		const work = async () => {
			// As on a local Worker, cheats are asked first.
			const cheated = await farmCheat(
				store,
				'local',
				AN,
				action,
				new Request(request.url(), { method: 'POST', body: request.postData() }),
				new Date(server.now)
			);
			if (cheated) return cheated;
			const reply = await farmAction(store, 'local', AN, action!, sent.body, new Date(server.now), random);
			sent.result = reply.result;
			return reply;
		};
		if (server.lose === action) {
			server.lose = '';
			await work();
			sent.status = 0;
			return route.abort('connectionreset');
		}
		sent.status = await answer(route, work);
	}

	async function gachaRequest(route: Route) {
		const request = route.request();
		const action = new URL(request.url()).pathname.split('/gacha')[1].slice(1) || undefined;
		await answer(route, async () => {
			const reply = await gachaRoute(
				store,
				'local',
				AN,
				action,
				new Request(request.url(), { method: request.method(), body: request.postData() })
			);
			return server.gachaDay ? { ...reply, today: server.gachaDay } : reply;
		});
	}

	/** Signs in as An with every request to the Worker answered here. */
	async function install(page: Page, path = '/gacha') {
		const at = new Date(START).toISOString();
		const members = Object.entries(NAMES).map(([id, name], index) => ({
			id,
			name,
			color: '#44735a',
			active: true,
			role: index ? 'member' : 'admin',
			bankCode: '',
			bankAccount: ''
		}));
		const group = {
			id: 'local',
			name: 'Nhóm mẫu',
			discordGuildId: 'guild',
			createdBy: AN,
			createdAt: at,
			version: 1
		};
		const state = {
			version: 1,
			members,
			ledger: [],
			bills: [],
			receipts: [],
			settlements: [],
			archives: [],
			audit: []
		};
		const user = {
			id: AN,
			discordId: AN.slice(8),
			name: 'An',
			username: 'an',
			role: 'admin',
			// The auth emulator refuses a profile without a photo address.
			avatarUrl: '/gacha/back.webp',
			email: '',
			createdAt: at,
			updatedAt: at,
			preferences: { discordBillNotifications: true }
		};
		// Last added wins, so this only sees what nothing below answers.
		await page.route(
			(url) => url.port === '8787',
			(route) => {
				server.strays.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
				return route.abort();
			}
		);
		const json = (body: unknown) => (route: Route) => route.fulfill({ json: body });
		await page.route(
			'**/config',
			json({
				mode: 'local',
				firebase: {
					apiKey: 'demo-split-food-bill-key',
					projectId: 'demo-split-food-bill',
					authDomain: 'localhost'
				},
				authEmulatorUrl: 'http://127.0.0.1:9099'
			})
		);
		const token = await customToken({ APP_ENV: 'local' } as Env, AN);
		await page.route('**/auth/exchange', json({ token }));
		await page.route(
			'**/api/session',
			json({ user, groups: [{ ...group, role: 'admin' }], selectedGroupId: 'local' })
		);
		await page.route('**/api/groups/local/select', json({}));
		await page.route('**/api/preferences', json({ preferences: user.preferences }));
		await page.route('**/api/groups/local/state*', json({ state, actor: AN, group }));
		await page.route('**/api/groups/local/gacha**', gachaRequest);
		await page.route('**/api/groups/local/farm**', farmRequest);
		await page.addInitScript(() => sessionStorage.setItem('discord-login-verifier', 'a'.repeat(43)));
		await page.goto(`${path}#auth_code=${'a'.repeat(43)}`);
		await expect(page.locator('.account-button')).toContainText('An', { timeout: 25_000 });
		await expect(page.locator('.loading-panel')).toHaveCount(0, { timeout: 25_000 });
	}

	return server;
}
export type FarmServer = ReturnType<typeof farmServer>;
