import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyGachaState, type GachaState } from '../../src/lib/domain/check-in';
import { held, keyOf } from '../../src/lib/domain/farm/cards';
import { newFarm } from '../../src/lib/domain/farm/layout';
import type { CardKey, FarmGroup, FarmState, TradeOffer } from '../../src/lib/domain/farm/types';
import { CARDS } from '../../src/lib/domain/gacha';
import type { GlobalUser } from '../../src/lib/domain/types';
import {
	RESET_CONFIRMATION,
	continueDatabaseReset,
	startDatabaseReset
} from '../../worker/src/database-reset';
import type { Env } from '../../worker/src/env';
import { farmAction } from '../../worker/src/farm';
import { sessionOperation } from '../../worker/src/identity';
import { SupabaseStore } from '../../worker/src/supabase-store';

vi.mock('../../worker/src/identity', () => ({ sessionOperation: vi.fn() }));

const url = process.env.LOCAL_DATABASE_TEST_URL;
if (
	!url ||
	!['127.0.0.1', 'localhost'].includes(new URL(url).hostname) ||
	!new URL(url).pathname.endsWith('_test')
)
	throw new Error(
		'Set LOCAL_DATABASE_TEST_URL to a disposable loopback PostgreSQL database ending in _test.'
	);
const env = { APP_ENV: 'local', SUPABASE_DATABASE_URL: url, DISCORD_ADMIN_IDS: '100000000000000001' } as Env;
const people = Array.from(
	{ length: 14 },
	(_, i) => `discord_1000000000000000${String(i + 1).padStart(2, '0')}`
);
const [an, binh, chi] = people;
/** One store a member: in production every request has its own connections. */
const stores = new Map(people.map((uid) => [uid, new SupabaseStore(env)]));
const store = stores.get(an)!;
const now = new Date('2026-12-23T05:00:00Z');
const [c1, c2, c3, c4, c5] = CARDS.filter(({ kind, rank }) => kind === 'dog' && rank === 'C').map(({ id }) =>
	keyOf(id, 'plain')
);
const path = (collection: string, uid: string) => `groups/lunch/${collection}/${uid}`;

const act = (uid: string, action: string, body: object, random = () => 0) =>
	farmAction(stores.get(uid)!, 'lunch', uid, action, body, now, random);
const farmOf = async (uid: string) => (await store.get<FarmState>(path('farm', uid)))!;
const count = async (uid: string, key: CardKey) =>
	held((await store.get<GachaState>(path('gacha', uid)))!, await farmOf(uid), key);
const total = async (key: CardKey) => {
	const counts = await Promise.all([an, binh, chi].map((uid) => count(uid, key)));
	return counts.reduce((sum, copies) => sum + copies, 0);
};
const raid = (uid: string, key: CardKey) =>
	act(uid, 'raid', { uid: binh, key, tools: [], revenge: false, requestId: crypto.randomUUID() });
const reason = (result: PromiseSettledResult<unknown>) =>
	result.status === 'rejected' ? { status: result.reason.status, message: result.reason.message } : null;

/** Everybody has an open farm with the same cards, three dogs out and a full wallet. */
async function village(cards: Partial<Record<CardKey, number>>) {
	const collection = emptyGachaState();
	for (const [key, copies] of Object.entries(cards))
		collection.cards[key.split(':')[0]] = { first: '2026-12-01', copies: { plain: copies } };
	await store.commit([
		store.write('groups/lunch', { id: 'lunch', version: 0 }),
		...people.flatMap((uid) => [
			store.write(path('members', uid), { id: uid, active: true, role: 'member' }),
			store.write(path('gacha', uid), collection),
			store.write(path('farm', uid), {
				...newFarm(uid, now.getTime()),
				autoFill: false,
				level: 5,
				bones: 1_000_000,
				made: { sell: 1_000_000 },
				dogs: [c1, c2, c3, c4]
			})
		])
	]);
}

beforeAll(async () => {
	await store.pool.query(await readFile('supabase/migrations/202610280001_documents.sql', 'utf8'));
});
beforeEach(async () => {
	await store.pool.query('truncate app_data.documents');
});
afterAll(async () => {
	await Promise.all([...stores.values()].map((each) => each.close()));
});

describe('the farm on a real database', () => {
	it('lets one of two thieves in and leaves the other the attempt', async () => {
		await village({ [c1]: 1, [c2]: 1, [c3]: 1, [c4]: 1 });
		const results = await Promise.allSettled([raid(an, c1), raid(chi, c2)]);
		expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
		expect(results.map(reason)).toContainEqual({ status: 409, message: 'Trại này đang được bảo vệ.' });
		const attempts = await Promise.all([an, chi].map(async (uid) => (await farmOf(uid)).raids.count));
		expect(attempts.sort()).toEqual([0, 1]);
		expect((await farmOf(binh)).dogs).toHaveLength(3);
		expect([await total(c1), await total(c2)]).toEqual([3, 3]);
	});

	it('never copies or loses a dog when a raid crosses a trade of it', async () => {
		for (let round = 0; round < 6; round++) {
			await store.pool.query('truncate app_data.documents');
			await village({ [c1]: 2, [c2]: 1, [c3]: 1, [c4]: 1, [c5]: 2 });
			const { result } = await act(chi, 'offer', { to: binh, give: c5, want: c1 });
			const { id } = (result as { offer: TradeOffer }).offer;
			const [theft, trade] = await Promise.allSettled([raid(an, c1), act(binh, 'accept', { id })]);
			expect(reason(theft)).toBeNull();
			// The raid takes the first copy; whether a spare is left for the trade depends on who came first.
			if (trade.status === 'rejected') {
				expect(reason(trade)!.status).toBe(409);
				expect(await store.get(path('farmTrades', id))).toMatchObject({ state: 'cancelled' });
			}
			expect(await count(binh, c1)).toBe(trade.status === 'fulfilled' ? 0 : 1);
			expect([await total(c1), await total(c5)]).toEqual([6, 6]);
		}
	});

	it('takes the gifts of fourteen members at once', async () => {
		await village({ [c1]: 1 });
		for (let round = 1; round <= 3; round++) {
			const from = Date.now();
			const results = await Promise.allSettled(people.map((uid) => act(uid, 'temple', { bones: 1000 })));
			expect(results.map(reason).filter(Boolean)).toEqual([]);
			expect(Date.now() - from).toBeLessThan(3500);
			expect((await store.get<FarmGroup>(path('farmGroup', 'all')))!.temple).toBe(14_000 * round);
		}
		for (const uid of people) expect((await farmOf(uid)).bones).toBe(997_000);
	});

	it('plays a request id once, even when it arrives twice at the same moment', async () => {
		await village({ [c1]: 1, [c2]: 9 });
		const body = {
			key: c1,
			from: 0,
			power: 1,
			fodder: [{ key: c2, count: 3 }],
			dust: 0,
			keepCharm: false,
			lifeCharm: false,
			requestId: crypto.randomUUID()
		};
		const second = new SupabaseStore(env);
		try {
			const draws = [0.1, 0.9];
			const [one, two] = await Promise.all(
				[store, second].map((each, index) =>
					farmAction(each, 'lunch', an, 'smash', body, now, () => draws[index])
				)
			);
			expect(two.result).toEqual(one.result);
		} finally {
			await second.close();
		}
		expect(await count(an, c2)).toBe(6);
		expect((await farmOf(an)).plus).toEqual({ [c1]: 1 });
	});

	it('disappears completely with a database reset', async () => {
		await village({ [c1]: 1, [c2]: 2, [c3]: 1, [c4]: 1, [c5]: 2 });
		await act(an, 'offer', { to: binh, give: c5, want: c2 });
		await act(an, 'temple', { bones: 1000 });
		const collections = ['farm', 'farmGroup', 'farmLog', 'farmTrades'];
		expect((await store.collectionIds('groups/lunch')).items).toEqual(expect.arrayContaining(collections));

		const saved = new Map<string, unknown>();
		vi.mocked(sessionOperation).mockImplementation(async (_env, op, key, extra = {}) => {
			const { value = true } = extra as { value?: unknown };
			if (op === 'get') return structuredClone(saved.get(key) ?? null);
			if (op === 'claim' && saved.has(key)) return false;
			if (op === 'take') return saved.delete(key);
			saved.set(key, structuredClone(value));
			return true;
		});
		const admin = { id: an, role: 'admin' } as GlobalUser;
		await store.commit([store.write(`users/${an}`, admin)]);
		await startDatabaseReset(store, env, admin, 'reset', RESET_CONFIRMATION);
		for (let step = 0; step < 100; step++)
			if ((await continueDatabaseReset(store, env, an, 'reset')).status === 'complete') break;
		const left = await store.pool.query('select path from app_data.documents');
		expect(left.rows).toEqual([]);
	});
});
