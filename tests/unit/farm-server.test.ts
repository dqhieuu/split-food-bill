import { afterEach, describe, expect, it, vi } from 'vitest';
import { FARM_EVENTS, RAID_EVENTS } from '../../src/lib/domain/farm/events';
import { held, keyOf } from '../../src/lib/domain/farm/cards';
import { DAY_MS, HOUR_MS } from '../../src/lib/domain/farm/config';
import { newFarm } from '../../src/lib/domain/farm/layout';
import { inDays, trophyPrice, upgradePrice } from '../../src/lib/domain/farm/levels';
import { raidChance } from '../../src/lib/domain/farm/raid';
import { itemPrice } from '../../src/lib/domain/farm/shop';
import { LOG_TYPES } from '../../src/lib/domain/farm/log';
import type {
	CardKey,
	DayTotal,
	FarmGroup,
	FarmReply,
	FarmState,
	LogEntry,
	Neighbour,
	PotReply,
	RaidReply,
	SmashReply,
	TradeOffer
} from '../../src/lib/domain/farm/types';
import { emptyGachaState } from '../../src/lib/domain/check-in';
import { CARDS, type RankId } from '../../src/lib/domain/gacha';
import { farmAction, farmRoute, readFarm } from '../../worker/src/farm';
import type { DataStore, Write } from '../../worker/src/store';

const an = 'discord_100000000000000001';
const binh = 'discord_100000000000000002';
const chi = 'discord_100000000000000003';
const gone = 'discord_100000000000000004';
/** Wednesday, noon in Vietnam. */
const start = Date.parse('2026-12-23T05:00:00Z');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const of = (kind: 'dog' | 'food', rank: RankId) =>
	CARDS.filter((card) => card.kind === kind && card.rank === rank).map((card) => card.id);
const plain = (cardId: string) => keyOf(cardId, 'plain');
const [c1, c2, c3, c4, c5, c6] = of('dog', 'C').map(plain);
const [u1] = of('dog', 'U').map(plain);
const food = plain(of('food', 'C')[0]);
const ur = plain(of('dog', 'UR')[0]);

/** Repeatable numbers in [0, 1). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}
/** Plays the given numbers, then fails: a test that draws more than it says is wrong. */
const exactly =
	(...numbers: number[]) =>
	() => {
		if (!numbers.length) throw new Error('Unexpected draw');
		return numbers.shift()!;
	};
const never = exactly();

type Cards = Partial<Record<CardKey, number>>;
const gachaOf = (cards: Cards) => {
	const state = emptyGachaState();
	for (const [key, count] of Object.entries(cards)) {
		const [cardId, finish] = key.split(':');
		state.cards[cardId] ??= { first: '2026-12-01', copies: {} };
		state.cards[cardId].copies[finish as 'plain'] = count;
	}
	return state;
};

function fixture() {
	const documents = new Map<string, object>([['groups/lunch', { id: 'lunch', version: 7 }]]);
	for (const uid of [an, binh, chi, gone])
		documents.set(`groups/lunch/members/${uid}`, { id: uid, active: uid !== gone, role: 'member' });
	const written: string[] = [];
	/** Commits that still fail, and with which PostgreSQL code. */
	const trouble = { left: 0, code: '40001', attempts: 0 };
	let queue: Promise<unknown> = Promise.resolve();
	const get = async (key: string) => structuredClone(documents.get(key) ?? null);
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
		// One at a time, as serializable transactions behave after their retries.
		transaction: (operation: (tx: string, writes: Write[]) => Promise<unknown>) => {
			const run = queue.then(async () => {
				const writes: Write[] = [];
				const result = await operation('tx', writes);
				trouble.attempts++;
				if (trouble.left-- > 0) throw Object.assign(new Error('Too busy'), { code: trouble.code });
				expect(new Set(writes.map(({ path }) => path)).size).toBe(writes.length);
				for (const write of writes) {
					if ('value' in write) documents.set(write.path, JSON.parse(JSON.stringify(write.value)));
					else documents.delete(write.path);
					written.push(write.path);
				}
				return result;
			});
			queue = run.catch(() => {});
			return run;
		}
	} as unknown as DataStore;

	const farm = (uid: string) => documents.get(`groups/lunch/farm/${uid}`) as FarmState & { thief?: string };
	const log = (uid: string) =>
		(documents.get(`groups/lunch/farmLog/${uid}`) as { entries: LogEntry[] } | undefined)?.entries ?? [];
	const group = () => documents.get('groups/lunch/farmGroup/all') as FarmGroup;
	const count = (uid: string, key: CardKey) =>
		held(documents.get(`groups/lunch/gacha/${uid}`) as ReturnType<typeof gachaOf>, farm(uid), key);
	let requests = 0;
	return {
		store,
		documents,
		written,
		trouble,
		farm,
		log,
		days: (uid: string) =>
			(documents.get(`groups/lunch/farmLog/${uid}`) as { days?: DayTotal[] } | undefined)?.days ?? [],
		group,
		count,
		/** A member with these rolled cards and a farm that is already open. */
		settle(uid: string, cards: Cards, state: Partial<FarmState> = {}) {
			documents.set(`groups/lunch/gacha/${uid}`, gachaOf(cards));
			documents.set(`groups/lunch/farm/${uid}`, {
				...newFarm(uid, start),
				autoFill: false,
				seenAt: start - 1,
				...state
			});
		},
		act: (uid: string, action: string, body: object = {}, at = start, random: () => number = never) =>
			farmAction(store, 'lunch', uid, action, body, new Date(at), random),
		/** Adds a fresh request id. */
		play: (uid: string, action: string, body: object = {}, at = start, random: () => number = never) =>
			farmAction(store, 'lunch', uid, action, { ...body, requestId: id(++requests) }, new Date(at), random),
		read: (uid: string, action?: string, at = start) =>
			farmRoute(store, 'lunch', uid, action, new Request('http://localhost/'), new Date(at))
	};
}
type Fixture = ReturnType<typeof fixture>;
const types = (entries: LogEntry[]) => entries.map(({ type }) => type);
const balanced = ({ made, burnt, bones }: FarmState) => {
	const sum = (record: object) => Object.values(record).reduce((total, value) => total + value, 0);
	return sum(made) - sum(burnt) === bones;
};
/** Bones that came from nowhere the ledger knows would hide mistakes, so tests write them down too. */
const rich = (bones: number): Partial<FarmState> => ({ bones, made: { sell: bones } });

describe('opening the farm', () => {
	it('answers null before the first visit and refuses everything else', async () => {
		const { read, act, store, written } = fixture();
		expect(await read(an)).toEqual({ farm: null });
		await expect(act(an, 'collect')).rejects.toMatchObject({ status: 409 });
		expect(written).toEqual([]);
		await expect(readFarm(store, 'lunch', gone)).rejects.toMatchObject({ status: 403 });
	});

	it('builds the farm, fills it, and never touches the cards', async () => {
		const { act, documents, written, farm, log } = fixture();
		documents.set(`groups/lunch/gacha/${an}`, gachaOf({ [c1]: 1, [c2]: 2, [c3]: 1 }));
		const reply = await act(an, 'visit');
		expect(reply.farm).toMatchObject({ level: 1, bones: 0, dogs: [c1, c2] });
		expect(types(reply.news)).toEqual(['open', 'auto-in', 'auto-in']);
		expect(farm(an).dogs).toHaveLength(2);
		expect(log(an)).toHaveLength(3);
		expect(written).toEqual([`groups/lunch/farm/${an}`, `groups/lunch/farmLog/${an}`]);
	});

	it('is closed to inactive members and strangers, whatever they ask', async () => {
		const { act, read } = fixture();
		for (const uid of [gone, 'discord_9']) {
			for (const action of ['visit', 'collect', 'claim'])
				await expect(act(uid, action)).rejects.toMatchObject({ status: 403 });
			for (const action of [undefined, 'neighbours', 'log', 'group', 'trades'])
				await expect(read(uid, action)).rejects.toMatchObject({ status: 403 });
		}
	});

	it('answers unknown actions and methods with 404', async () => {
		const { store, read } = fixture();
		await expect(read(an, 'visit')).rejects.toMatchObject({ status: 404 });
		await expect(read(an, 'toString')).rejects.toMatchObject({ status: 404 });
		const post = (action?: string) =>
			farmRoute(store, 'lunch', an, action, new Request('http://localhost/', { method: 'POST', body: '{}' }));
		await expect(post('neighbours')).rejects.toMatchObject({ status: 404 });
		await expect(post('constructor')).rejects.toMatchObject({ status: 404 });
		await expect(post()).rejects.toMatchObject({ status: 404 });
		expect((await post('visit')) as FarmReply).toMatchObject({ farm: { uid: an } });
	});

	it('pays one storage and at most four events after weeks away', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1, [c2]: 1 }, { dogs: [c1, c2] });
		const later = start + 60 * DAY_MS;
		// Every six-hour turn has an event, always the first one: nothing happens in it.
		const reply = await f.act(an, 'collect', {}, later, () => 0);
		expect(reply.result).toEqual({ bones: 20_000, lost: 0 });
		expect(types(reply.news)).toEqual(['event', 'event', 'event', 'event']);
		expect(reply.news.map(({ at }) => at)).toEqual([18, 12, 6, 0].map((hours) => later - hours * HOUR_MS));
		expect(balanced(f.farm(an))).toBe(true);
	});

	it('decides events once: asking again draws nothing new', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1 }, { dogs: [c1] });
		const later = start + 7 * HOUR_MS;
		expect((await f.act(an, 'visit', {}, later, () => 0)).news).toHaveLength(1);
		expect((await f.act(an, 'visit', {}, later + 1, never)).news).toEqual([]);
	});

	it('writes every event with bones to the bones tab too', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1, [c2]: 1 }, { dogs: [c1, c2], ...rich(1000) });
		await f.act(an, 'visit', {}, start + 12 * DAY_MS, seeded(4));
		const events = f.log(an).filter(({ type, bones }) => type === 'event' && bones);
		const ledger = f.log(an).filter(({ tab }) => tab === 'bones');
		expect(events.length).toBeGreaterThan(0);
		expect(ledger.map(({ bones }) => bones)).toEqual(events.map(({ bones }) => bones));
		expect(ledger[0].balance).toBe(f.farm(an).bones);
	});

	it('tells the whole group about a group-wide event and names somebody else in it', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1 }, { dogs: [c1] });
		const possible = FARM_EVENTS.filter(({ needs }) => !needs);
		const total = possible.reduce((sum, { weight }) => sum + weight, 0);
		const before = possible.slice(
			0,
			possible.findIndex(({ blame }) => blame)
		);
		const warden = (before.reduce((sum, { weight }) => sum + weight, 0) + 0.5) / total;
		await f.act(an, 'visit', {}, start + 6 * HOUR_MS, exactly(0, warden, 0.99));
		expect(f.group().feed).toMatchObject([{ type: 'feed-event', event: 'warden', who: an, other: chi }]);
		expect(f.log(an)[0]).toMatchObject({ type: 'event', event: 'warden', other: chi });
	});

	it('leaves the group document alone when nothing concerns the group', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1 }, { dogs: [c1] });
		await f.act(an, 'collect', {}, start + DAY_MS, () => 0.6);
		expect(f.written.some((path) => path.includes('farmGroup'))).toBe(false);
	});
});

describe('asking twice', () => {
	it('gives a lost reply again and spends nothing twice', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1, [c2]: 9 }, { level: 5, ...rich(1_000_000) });
		const body = {
			key: c1,
			from: 0,
			power: 1,
			fodder: [{ key: c2, count: 3 }],
			dust: 0,
			keepCharm: false,
			lifeCharm: false,
			requestId: id(900)
		};
		const [first, again] = await Promise.all([1, 2].map(() => f.act(an, 'smash', body, start, () => 0.1)));
		expect(first.result).toMatchObject({ outcome: 'up', from: 0, to: 1 });
		expect(again.result).toEqual(first.result);
		expect(again.farm).toEqual(first.farm);
		expect(first.farm.replies).toEqual([]);
		expect(f.count(an, c2)).toBe(6);
		// The id of a smash cannot buy anything else.
		await expect(f.act(an, 'box', { requestId: id(900) })).rejects.toMatchObject({ status: 409 });

		// By now the dog is at +2, but the question was already answered at +0.
		await f.play(an, 'smash', { ...body, from: 1 }, start, () => 0);
		const { bones } = f.farm(an);
		expect((await f.act(an, 'smash', body)).result).toEqual(first.result);
		expect(f.farm(an)).toMatchObject({ bones, plus: { [c1]: 2 } });
		expect(f.count(an, c2)).toBe(3);
	});

	it('repeats a pot reply exactly, also after more plays', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 41, [ur]: 5 }, { level: 5 });
		const cards = [
			...Array.from({ length: 40 }, () => ({ cardId: c1.split(':')[0], finish: 'plain' })),
			...Array.from({ length: 4 }, () => ({ cardId: ur.split(':')[0], finish: 'plain' }))
		];
		const body = { cards, requestId: id(901) };
		const first = await f.act(an, 'pot', body, start, seeded(3));
		const { pot, results } = first.result as PotReply;
		expect(results).toHaveLength(44);
		expect(pot!.size).toBe(44);
		expect(pot!.cards).toHaveLength(results.filter(({ after }) => !after.burnt).length);
		const taken = await f.play(an, 'take');
		expect((taken.result as PotReply).taken).toEqual(pot!.cards);
		expect((await f.act(an, 'pot', body)).result).toEqual(first.result);
		expect(f.farm(an).pot).toBeNull();
	});

	it('keeps the last ten replies only', async () => {
		const f = fixture();
		f.settle(an, {}, { boxes: { plain: 12 }, boxesAt: start });
		for (let i = 0; i < 12; i++) await f.play(an, 'box', {}, start, seeded(i));
		expect(f.farm(an).replies).toHaveLength(10);
	});
});

describe('requests from an old tab', () => {
	it.each([
		['sell', { cards: [{ key: 'cun-khong-co:plain', count: 1 }] }],
		['eat', { key: 'constructor:plain' }],
		['use', { item: 'toString' }],
		['layout', { dogs: ['cun-khong-co:foil'] }],
		['wishes', { cards: ['cun-khong-co'] }],
		['cook', { recipe: '__proto__' }],
		['pot', { cards: [{ cardId: 'cun-khong-co', finish: 'plain' }], requestId: id(1) }],
		['raid', { uid: 'discord_9', key: c1, tools: [], revenge: false, requestId: id(1) }],
		['offer', { to: 'discord_9', give: c1, want: c2 }]
	])('answers %s with a clear refusal and changes nothing', async (action, body) => {
		const f = fixture();
		f.settle(an, { [c1]: 3 }, { level: 20 });
		const refusal = await f.act(an, action, body, start, seeded(1)).catch((error) => error);
		expect(refusal.name).toBe('Error');
		expect(refusal.status).toBeGreaterThanOrEqual(400);
		expect(refusal.status).toBeLessThan(500);
		expect(refusal.message).toMatch(/Không/);
		expect(f.written).toEqual([]);
	});

	it.each([
		['collect', { bones: 5 }],
		['sell', { cards: [{ key: c1, count: 1.5 }] }],
		['sell', { cards: [{ key: c1, count: -1 }] }],
		['temple', { bones: 0 }],
		['box', {}],
		['low', { cards: [], goal: 'rank', requestId: id(1) }],
		['low', { cards: [{ key: c1, count: 0 }], goal: 'rank', requestId: id(1) }],
		['low', { key: c1, count: 2, goal: 'rank', requestId: id(1) }],
		[
			'smash',
			{
				key: c1,
				from: 0,
				power: 1,
				fodder: [],
				dust: 1,
				keepCharm: false,
				lifeCharm: false,
				chance: 1,
				requestId: id(1)
			}
		],
		['smash', { key: c1, fodder: [], dust: 1, keepCharm: false, lifeCharm: false, requestId: id(1) }],
		['boil', { keep: [0], requestId: id(1) }],
		['pot', { cards: Array(2001).fill({ cardId: c1.split(':')[0], finish: 'plain' }), requestId: id(1) }],
		['raid', { uid: 'a/b', key: c1, tools: [], revenge: false, requestId: id(1) }],
		['name', { key: c1, name: 'a\nb' }]
	])('rejects %s that says more than it may: %o', async (action, body) => {
		const f = fixture();
		f.settle(an, { [c1]: 3 }, { level: 20, ...rich(1_000_000) });
		await expect(f.act(an, action, body)).rejects.toThrow();
		expect(f.written).toEqual([]);
	});
});

describe('bones', () => {
	it('upgrades one level at a time, even when tapped twice', async () => {
		const f = fixture();
		f.settle(an, {}, rich(1_000_000));
		await f.act(an, 'upgrade', { level: 2 });
		await expect(f.act(an, 'upgrade', { level: 2 })).rejects.toMatchObject({ status: 409 });
		expect(f.farm(an)).toMatchObject({ level: 2, bones: 1_000_000 - upgradePrice(1)! });
		expect(f.log(an).slice(0, 2)).toMatchObject([
			{ type: 'spend-upgrade', bones: -21_700, balance: 978_300, value: 2 },
			{ type: 'upgrade', value: 2 }
		]);
		f.settle(an, {});
		await expect(f.act(an, 'upgrade', { level: 2 })).rejects.toMatchObject({ message: 'Không đủ xương.' });
	});

	it('sells spares only, counting the same card twice', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 4 });
		const twice = [
			{ key: c1, count: 2 },
			{ key: c1, count: 2 }
		];
		await expect(f.act(an, 'sell', { cards: twice })).rejects.toMatchObject({ status: 409 });
		expect((await f.act(an, 'sell', { cards: [{ key: c1, count: 3 }] })).result).toEqual({ bones: 60_000 });
		expect(f.count(an, c1)).toBe(1);
	});

	it('refuses a sale that does not fit in the wallet', async () => {
		const f = fixture();
		f.settle(an, { [ur]: 3 }, rich(86_000_000));
		await expect(f.act(an, 'sell', { cards: [{ key: ur, count: 1 }] })).rejects.toMatchObject({
			status: 409
		});
		expect(f.written).toEqual([]);
	});

	it('works out achievements by itself, five levels a day', async () => {
		const f = fixture();
		f.settle(an, {});
		f.documents.set(`groups/lunch/gacha/${an}`, {
			...gachaOf(Object.fromEntries(CARDS.map((card) => [plain(card.id), 60]))),
			totalRolls: 5000,
			checkIns: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']
		});
		const { claimed } = (await f.act(an, 'claim')).result as { claimed: unknown[] };
		expect(claimed).toHaveLength(5);
		expect(((await f.act(an, 'claim')).result as { claimed: unknown[] }).claimed).toEqual([]);
		expect(f.farm(an).bones).toBe(50_000);
		const next = (await f.act(an, 'claim', {}, start + DAY_MS, () => 0.6)).result as { claimed: unknown[] };
		expect(next.claimed).toHaveLength(5);
		expect(new Set(f.written.filter((path) => path.includes('gacha')))).toEqual(new Set());
	});

	it('buys from today’s shelf once', async () => {
		const f = fixture();
		f.settle(an, {}, { level: 7, ...rich(5_000_000) });
		const { farm } = await f.act(an, 'upgrade', { level: 8 }, start, seeded(5));
		expect(farm.shop).toMatchObject({ date: '2026-12-23', bought: [false, false, false] });
		const price = itemPrice(8, farm.shop.items[1]);
		await expect(f.act(an, 'buy', { slot: 1, date: '2026-12-23', price: price - 1 })).rejects.toMatchObject({
			status: 409
		});
		await f.act(an, 'buy', { slot: 1, date: '2026-12-23', price });
		expect(f.farm(an).items).toEqual({ [farm.shop.items[1]]: 1 });
		await expect(f.act(an, 'buy', { slot: 1, date: '2026-12-23' })).rejects.toMatchObject({ status: 409 });
		await expect(f.act(an, 'buy', { slot: 5, date: '2026-12-23' })).rejects.toMatchObject({ status: 409 });
		await expect(
			f.act(an, 'buy', { slot: 0, date: '2026-12-23' }, start + DAY_MS, () => 0.6)
		).rejects.toMatchObject({ status: 409 });
	});

	it('sells stars, names and clothes', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1 }, { level: 67, ...rich(80_000_000) });
		await f.act(an, 'visit', {}, start, seeded(1));
		await f.act(an, 'trophy');
		expect(f.farm(an)).toMatchObject({ trophies: 1, bones: 80_000_000 - trophyPrice(0) });
		await f.act(an, 'name', { key: c1, name: '  Lu  ' });
		expect(f.farm(an).names).toEqual({ [c1]: 'Lu' });
		// One picture made of two emoji and an invisible joiner.
		await f.act(an, 'name', { key: c1, name: '👨‍🍳 Bếp' });
		expect(f.farm(an).names).toEqual({ [c1]: '👨‍🍳 Bếp' });
		await f.act(an, 'wear', { key: c1, hat: 'non-la', dye: 'vang-kim' });
		const { bones, burnt } = f.farm(an);
		expect(burnt).toMatchObject({ dye: expect.any(Number), dress: expect.any(Number) });
		// The same clothes again, and taking them off, cost nothing.
		const spent = f.farm(an).bones;
		for (const [asked, body] of [
			['wear', { key: c1, hat: 'mu-len', price: 1 }],
			['name', { key: c1, name: 'Mực', price: 1 }],
			['trophy', { price: 1 }]
		] as const)
			await expect(f.act(an, asked, body)).rejects.toMatchObject({ status: 409, message: /Giá đã đổi/ });
		expect(f.farm(an).bones).toBe(spent);
		await f.act(an, 'wear', { key: c1, hat: 'non-la' });
		await f.act(an, 'wear', { key: c1, hat: null });
		await f.act(an, 'name', { key: c1, name: '' });
		expect(f.farm(an)).toMatchObject({ bones, names: {}, wear: { [c1]: { dye: 'vang-kim' } } });
		await expect(f.act(an, 'wear', { key: c1, hat: 'toString' })).rejects.toMatchObject({ status: 400 });
		await expect(f.act(an, 'wear', { key: c2, hat: 'non-la' })).rejects.toMatchObject({ status: 409 });
	});
});

describe('the furnace', () => {
	const smash = (extra = {}) => ({
		key: c1,
		from: 0,
		power: 1,
		fodder: [{ key: c2, count: 3 }],
		dust: 0,
		keepCharm: false,
		lifeCharm: false,
		...extra
	});

	it('breaks the dog for good and cleans up after it', async () => {
		const f = fixture();
		f.settle(
			an,
			{ [ur]: 1, [c1]: 1, [c2]: 200, [u1]: 1 },
			{
				level: 5,
				...rich(1_000_000),
				dogs: [ur, u1],
				pinned: [ur],
				allowed: [ur],
				plus: { [ur]: 9 },
				gps: ur,
				names: { [ur]: 'Lu' }
			}
		);
		const { result, farm } = await f.play(
			an,
			'smash',
			smash({ key: ur, from: 9, fodder: [{ key: c2, count: 45 }] }),
			start,
			() => 0.99999
		);
		expect(result).toMatchObject({ outcome: 'break', from: 9, to: 0 });
		expect(farm).toMatchObject({ pinned: [], allowed: [], plus: {}, gps: null, dogs: [u1] });
		expect(f.count(an, ur)).toBe(0);
		expect(f.group().feed).toMatchObject([{ type: 'feed-broken', who: an, key: ur, value: 9 }]);
		expect(f.log(an).map(({ type }) => type)).toContain('smash-break');
	});

	it('puts a spare in the place of a broken dog, at +0', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 2, [c2]: 9 }, { level: 5, ...rich(1_000_000), dogs: [c1], plus: { [c1]: 30 } });
		const { farm } = await f.play(an, 'smash', smash({ from: 30 }), start, () => 0.99999);
		expect(farm).toMatchObject({ dogs: [c1], plus: {} });
	});

	it('uses charms, dust and a dish once each', async () => {
		const f = fixture();
		f.settle(
			an,
			{ [c1]: 1, [c2]: 2 },
			{
				level: 5,
				...rich(1_000_000),
				plus: { [c1]: 20 },
				dust: 5,
				items: { 'keep-charm': 1, 'life-charm': 1 },
				spice: { power: 1.5, left: 2, safe: false }
			}
		);
		const body = smash({ from: 20, power: 1.5, fodder: [], dust: 3, keepCharm: true, lifeCharm: true });
		const { result, farm } = await f.play(an, 'smash', body, start, () => 0.99999);
		expect(result).toMatchObject({ outcome: 'keep', to: 20, odds: { drop: 0, break: 0 } });
		expect(farm).toMatchObject({ dust: 2, items: {}, spice: { left: 1 }, plus: { [c1]: 20 } });
		await expect(f.play(an, 'smash', body)).rejects.toMatchObject({ status: 409 });
		await expect(f.play(an, 'smash', smash({ from: 20, power: 1.5, fodder: [] }))).rejects.toMatchObject({
			status: 400
		});
	});

	it('tells the group from +8 on and remembers the best', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1, [c2]: 9 }, { level: 5, ...rich(1_000_000), plus: { [c1]: 7 } });
		await f.play(an, 'smash', smash({ from: 7 }), start, () => 0);
		expect(f.farm(an)).toMatchObject({
			best: 8,
			plus: { [c1]: 8 },
			smashes: [{ kind: 'smash', result: 'up' }]
		});
		expect(f.group().feed).toMatchObject([{ type: 'feed-plus', value: 8 }]);
	});

	it('leaves working dogs, food and last copies alone', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1, [c2]: 3, [food]: 9 }, { level: 5, ...rich(1_000_000), guards: [c1] });
		await expect(f.play(an, 'smash', smash())).rejects.toMatchObject({ status: 409 });
		await expect(f.play(an, 'smash', smash({ key: c2 }))).rejects.toMatchObject({ status: 409 });
		await expect(
			f.play(an, 'smash', smash({ key: c2, fodder: [{ key: food, count: 3 }] }))
		).rejects.toMatchObject({ status: 400 });
		expect(f.written).toEqual([]);
	});

	it('refuses a smash whose odds are no longer the ones on the page, and spends nothing', async () => {
		const f = fixture();
		const spice = { power: 1.5, left: 2, safe: false };
		f.settle(an, { [c1]: 1, [c2]: 9 }, { level: 5, ...rich(1_000_000), plus: { [c1]: 14 }, spice });
		const changed = { status: 409, message: 'Cấp cộng đã đổi. Vui lòng xem lại tỉ lệ.' };
		for (const seen of [{ from: 0, power: 1.5 }, { from: 15, power: 1.5 }, { from: 14 }])
			await expect(f.play(an, 'smash', smash(seen))).rejects.toMatchObject(changed);
		expect(f.written).toEqual([]);
		await f.play(an, 'smash', smash({ from: 14, power: 1.5 }), start, () => 0);
		expect(f.farm(an).plus).toEqual({ [c1]: 15 });
	});

	it('refuses a fee above the one on the button', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1, [c2]: 9 }, { level: 5, ...rich(1_000_000) });
		await expect(f.play(an, 'smash', smash({ price: inDays(4, 0.1) }))).rejects.toMatchObject({
			status: 409,
			message: /Giá/
		});
		expect(f.written).toEqual([]);
		await f.play(an, 'smash', smash({ price: inDays(5, 0.1) }), start, () => 0);
		// A price that went down is nothing to ask about.
		await f.play(an, 'smash', smash({ from: 1, price: inDays(9, 0.1) }), start, () => 0);
		expect(f.farm(an).burnt.smash).toBe(2 * inDays(5, 0.1));
	});

	it('boils only the pot the page showed, because the places of the cards change', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 9 }, { level: 2 });
		const cards = Array.from({ length: 3 }, () => ({ cardId: c1.split(':')[0], finish: 'plain' }));
		const { pot } = (await f.play(an, 'pot', { cards }, start, () => 0)).result as PotReply;
		const seen = { at: pot!.at, round: pot!.round };
		const body = { keep: [0, 1], ...seen, requestId: id(902) };
		const first = await f.act(an, 'boil', body, start + 1, () => 0);
		expect((first.result as PotReply).pot).toMatchObject({ ...seen, round: 2 });
		const changed = { status: 409, message: 'Nồi đã đổi. Vui lòng xem lại rồi chọn lại.' };
		await expect(f.play(an, 'boil', { keep: [0], ...seen }, start + 2)).rejects.toMatchObject(changed);
		expect((await f.act(an, 'boil', body, start + 3)).result).toEqual(first.result);
		// A new pot of the same size after the same number of rounds is another pot.
		await f.play(an, 'take', {}, start + 4);
		await f.play(an, 'pot', { cards }, start + 5, () => 0);
		await expect(f.play(an, 'boil', { keep: [0], ...seen }, start + 6)).rejects.toMatchObject(changed);
		expect(f.farm(an).pot).toMatchObject({ round: 1, cards: { length: 3 } });
	});

	it('boils on what stays, hands out the rest, and tells about an Ultra Rare', async () => {
		const f = fixture();
		const ssr = plain(of('dog', 'SSR')[0]);
		f.settle(an, { [ssr]: 4 }, { level: 2 });
		const card = { cardId: ssr.split(':')[0], finish: 'plain' };
		// Each of three cards rises one rank only: one draw for the outcome, one for the new dog.
		const reply = await f.play(an, 'pot', { cards: [card, card, card] }, start, () => 0);
		const { pot } = reply.result as PotReply;
		expect(pot).toMatchObject({ size: 3, round: 1, cards: Array(3).fill({ cardId: ur.split(':')[0] }) });
		expect(types(f.group().feed)).toEqual(['feed-ur', 'feed-ur', 'feed-ur']);
		await expect(f.play(an, 'pot', { cards: [card] })).rejects.toMatchObject({ status: 409 });
		const seen = { at: pot!.at, round: 1 };
		await expect(f.play(an, 'boil', { keep: [7], ...seen })).rejects.toMatchObject({ status: 409 });
		const next = await f.play(an, 'boil', { keep: [0], ...seen }, start, () => 0.9999);
		expect((next.result as PotReply).results[0].after.burnt).toBe(true);
		expect((next.result as PotReply).taken).toHaveLength(2);
		expect(f.count(an, ur)).toBe(2);
		expect(f.farm(an).pot).toBeNull();
		await expect(f.play(an, 'take')).rejects.toMatchObject({ status: 409 });
	});

	it('cooks on low heat and swaps', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 20, [u1]: 1 }, { level: 2 });
		const low = await f.play(an, 'low', { cards: [{ key: c1, count: 9 }], goal: 'rank' }, start, () => 0);
		expect(low.result).toMatchObject({ used: 9, made: Array(3).fill({ finish: 'plain' }) });
		expect(f.count(an, c1)).toBe(11);
		const swap = { key: ur, fodder: [{ key: c1, count: 10 }] };
		expect((await f.play(an, 'swap', swap, start, () => 0)).result).toMatchObject({ won: true, key: ur });
		expect(f.count(an, ur)).toBe(1);
		await expect(f.play(an, 'swap', swap)).rejects.toMatchObject({ status: 409 });
		expect(f.farm(an).smashes.map(({ kind }) => kind)).toEqual(['swap', 'low']);
	});

	it('mixes spares of one rank and printing on low heat, dishes too', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 4, [c2]: 3, [food]: 6 }, { level: 2 });
		const mix = [
			{ key: c1, count: 2 },
			{ key: c2, count: 2 },
			{ key: food, count: 4 },
			{ key: c1, count: 1 }
		];
		// Nine cards at 7.5 each: one for certain, the extra one missed, the first draw lands on the dish.
		const reply = await f.play(an, 'low', { cards: mix, goal: 'finish' }, start, exactly(0.99, 0.6));
		const colour = keyOf(food.split(':')[0], 'color');
		expect(reply.result).toEqual({ used: 9, made: [{ cardId: food.split(':')[0], finish: 'color' }] });
		expect([c1, c2, food, colour].map((key) => f.count(an, key))).toEqual([1, 1, 2, 1]);
		const [line] = f.log(an);
		expect(line).toMatchObject({ type: 'low', value: 1, event: 'C:plain' });
		expect(line.chance).toBeCloseTo(0.2, 10);
		expect(line.key).toBeUndefined();
		expect(f.farm(an).smashes[0]).toMatchObject({ kind: 'low', result: '1' });
	});

	it('refuses a mixed low heat with other ranks, other printings, too many cards or a last copy', async () => {
		const f = fixture();
		const shiny = keyOf(c1.split(':')[0], 'foil');
		f.settle(an, { [c1]: 1500, [c2]: 1500, [u1]: 5, [shiny]: 5 }, { level: 2 });
		const cook = (...cards: [CardKey, number][]) =>
			f
				.play(an, 'low', { cards: cards.map(([key, count]) => ({ key, count })), goal: 'rank' })
				.catch((error) => error);
		expect(await cook([c1, 3], [u1, 3])).toMatchObject({ status: 400, message: /cùng bậc/ });
		expect(await cook([c1, 3], [shiny, 3])).toMatchObject({ status: 400, message: /cùng kiểu in/ });
		expect(await cook([c1, 1200], [c2, 801])).toMatchObject({ status: 400, message: /2\.000/ });
		expect(await cook([c1, 1000], [c1, 500])).toMatchObject({ status: 409, message: /Không đủ bản trùng/ });
		expect(f.written).toEqual([]);
	});
});

describe('the bag', () => {
	it('opens boxes and merges three of a kind', async () => {
		const f = fixture();
		f.settle(
			an,
			{},
			{
				level: 10,
				shop: { date: '2027-01-01', items: [], bought: [] },
				items: { ball: 3 },
				boxes: { great: 1 }
			}
		);
		const { result } = await f.play(an, 'box', {}, start, () => 0);
		expect(result).toMatchObject({ kind: 'great', kept: 1 });
		await expect(f.play(an, 'box')).rejects.toMatchObject({ status: 409 });
		const merged = await f.play(an, 'merge', { items: ['ball', 'ball', 'ball'] }, start, () => 0);
		expect(merged.result).toEqual({ item: 'lock', kept: 1 });
		expect(f.farm(an).items).not.toHaveProperty('ball');
		await expect(f.play(an, 'merge', { items: ['ball', 'ball', 'ball'] })).rejects.toMatchObject({
			status: 409
		});
	});

	it('uses everything that has a use, once', async () => {
		const f = fixture();
		const items = [
			'banana',
			'fence',
			'stone-dog',
			'mask',
			'feed',
			'clover',
			'clock',
			'magnet',
			'fortune',
			'shovel',
			'core',
			'ball',
			'gps'
		] as const;
		f.settle(an, { [c1]: 1 }, { level: 5, items: Object.fromEntries(items.map((item) => [item, 1])) });
		for (const item of items) await f.act(an, 'use', { item, ...(item === 'gps' && { key: c1 }) });
		expect(f.farm(an)).toMatchObject({
			items: {},
			traps: ['banana'],
			fenceUntil: start + DAY_MS,
			wardUntil: start + DAY_MS,
			maskUntil: start + DAY_MS,
			luckUntil: start + DAY_MS,
			clockUntil: start + 3 * DAY_MS,
			magnetUntil: start + 3 * DAY_MS,
			fortune: 3,
			boxes: { plain: 1 },
			dust: 10,
			gps: c1,
			buffs: [{ kind: 'income', value: 0.25 }]
		});
		await expect(f.act(an, 'use', { item: 'ball' })).rejects.toMatchObject({ status: 409 });
	});

	it('keeps what cannot be used now', async () => {
		const f = fixture();
		const items = { sausage: 1, 'keep-charm': 1, flyer: 1, whistle: 1, gps: 1, banana: 2 };
		f.settle(an, {}, { level: 5, items, traps: ['sign'] });
		for (const item of Object.keys(items)) await expect(f.act(an, 'use', { item })).rejects.toThrow();
		expect(f.farm(an).items).toEqual(items);
	});

	it.each<[string, Partial<FarmState>]>([
		['stone-dog', { wardUntil: start + 1 }],
		['fence', { fenceUntil: start + 1 }],
		['mask', { maskUntil: start + 1 }],
		['gps', { gps: c1 }],
		['feed', { buffs: [{ kind: 'income', value: 0.25, until: start + 1 }] }]
	])('keeps a second %s while the first one still works', async (item, state) => {
		const f = fixture();
		f.settle(an, { [c1]: 1, [c2]: 1 }, { level: 5, items: { [item]: 1 }, ...state });
		const body = { item, ...(item === 'gps' && { key: c1 }) };
		await expect(f.act(an, 'use', body)).rejects.toMatchObject({ status: 409, message: /[Dd]ành|rồi/ });
		expect(f.written).toEqual([]);
		// Afterwards, or on another dog, it is welcome.
		await f.act(an, 'use', { ...body, ...(item === 'gps' && { key: c2 }) }, start + 1);
		expect(f.farm(an).items).toEqual({});
	});

	it('pays the time before a boost at the old rate', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 1 }, { dogs: [c1], items: { feed: 1 } });
		await f.act(an, 'use', { item: 'feed' }, start + 5 * HOUR_MS);
		const { result } = await f.act(an, 'collect', {}, start + 5 * HOUR_MS);
		expect(result).toEqual({ bones: Math.floor((10_000 * 5) / 24), lost: 0 });
	});
});

describe('food', () => {
	const kibble = plain('hat-kho');
	it('eats a spare dish once a day', async () => {
		const f = fixture();
		f.settle(an, { [kibble]: 3, [plain('pate-lon')]: 1 });
		await f.act(an, 'eat', { key: kibble });
		expect(f.count(an, kibble)).toBe(2);
		await expect(f.act(an, 'eat', { key: kibble })).rejects.toMatchObject({ status: 409 });
		await expect(f.act(an, 'eat', { key: plain('pate-lon') })).rejects.toMatchObject({ status: 409 });
		await expect(f.act(an, 'eat', { key: c1 })).rejects.toThrow();
	});

	it('uses nothing up when a boost would be wasted', async () => {
		const f = fixture();
		const [weak, puppy] = [plain('com-tron'), ['hat-kho', 'pate-lon', 'com-tron'].map(plain)];
		const buffs = [{ kind: 'income' as const, value: 0.75, until: start + 9 * DAY_MS }];
		f.settle(an, Object.fromEntries(puppy.map((key) => [key, 3])), { buffs, items: { feed: 1 } });
		for (const [action, body] of [
			['eat', { key: weak }],
			['cook', { recipe: 'puppy' }],
			['use', { item: 'feed' }]
		] as const)
			await expect(f.act(an, action, body)).rejects.toMatchObject({ status: 409 });
		expect(f.written).toEqual([]);
		expect(f.count(an, weak)).toBe(3);
		expect(f.farm(an).items).toEqual({ feed: 1 });
	});

	it('throws a birthday party for every open farm, once a week', async () => {
		const f = fixture();
		const dishes = ['banh-sinh-nhat-cun', 'banh-bao-cun', 'puppuccino'].map(plain);
		const cards = Object.fromEntries(dishes.map((key) => [key, 3]));
		f.settle(an, cards);
		f.settle(binh, { [c1]: 1 }, { dogs: [c1], seenAt: start - HOUR_MS });
		await f.act(an, 'cook', { recipe: 'birthday' }, start + 2 * HOUR_MS);
		const buff = { kind: 'income', value: 0.1, until: start + 26 * HOUR_MS };
		expect(f.farm(an).buffs).toEqual([buff]);
		expect(f.farm(binh)).toMatchObject({
			buffs: [buff],
			work: 10_000 * 2 * HOUR_MS,
			seenAt: start - HOUR_MS
		});
		expect(f.documents.has(`groups/lunch/farm/${chi}`)).toBe(false);
		expect(f.group()).toMatchObject({
			party: { week: '2026-12-21' },
			feed: [{ type: 'feed-party', who: an }]
		});
		await expect(f.act(an, 'cook', { recipe: 'birthday' }, start + 2 * HOUR_MS)).rejects.toMatchObject({
			status: 409
		});
		expect(f.count(an, dishes[0])).toBe(2);
	});

	it('pays every guest of the shared feast once for each goal', async () => {
		const f = fixture();
		f.settle(an, { [kibble]: 50 });
		f.settle(binh, { [kibble]: 50 });
		await f.act(an, 'feast', { cards: [{ key: kibble, count: 10 }] });
		expect(f.farm(an).boxes).toEqual({});
		await f.act(binh, 'feast', { cards: [{ key: kibble, count: 5 }] });
		expect(f.farm(an).boxes).toEqual({ plain: 1 });
		expect(f.farm(binh).boxes).toEqual({ plain: 1 });
		await f.act(binh, 'feast', { cards: [{ key: kibble, count: 20 }] });
		expect(f.farm(an).boxes).toEqual({ plain: 1, good: 1 });
		expect(f.log(an)[0]).toMatchObject({ type: 'feast-prize', event: 'good' });
		const { group } = (await f.read(an, 'group', start + 7 * DAY_MS)) as { group: FarmGroup };
		expect(group.feast).toEqual({ week: '2026-12-28', points: {}, paid: [] });
	});
});

describe('the group', () => {
	it('builds the temple together and opens its walls to everyone', async () => {
		const f = fixture();
		f.settle(an, {}, rich(4_000_000));
		f.settle(binh, {}, rich(4_000_000));
		await Promise.all([an, binh].map((uid) => f.act(uid, 'temple', { bones: 3_000_000 })));
		expect(f.group()).toMatchObject({ temple: 6_000_000, feed: [{ type: 'feed-temple', value: 5_000_000 }] });
		await f.act(an, 'era', { era: null, wall: 'luy-tre' });
		expect(f.farm(an).wall).toBe('luy-tre');
		await expect(f.act(an, 'era', { era: null, wall: 'dinh-vang' })).rejects.toMatchObject({ status: 409 });
		await expect(f.act(an, 'era', { era: 1 })).rejects.toMatchObject({ status: 409 });
		f.settle(an, {}, { level: 60, shop: { date: '2027-01-01', items: [], bought: [] } });
		await f.act(an, 'era', { era: 1 });
		expect(f.farm(an).era).toBe(1);
		await expect(f.act(an, 'era', { era: 8 })).rejects.toMatchObject({ status: 409 });
	});

	it('shows neighbours nothing private', async () => {
		const f = fixture();
		f.settle(an, {}, { robbed: { [binh]: start - DAY_MS } });
		f.settle(
			binh,
			{ [c1]: 1, [c2]: 1, [c3]: 1, [c4]: 2 },
			{
				...rich(123),
				dogs: [c1],
				home: [c2],
				sniffer: c3,
				traps: ['banana'],
				items: { drum: 1 },
				plus: { [c1]: 3, [c2]: 9 },
				names: { [c1]: 'Lu', [c2]: 'Kín' },
				wardUntil: start + 5,
				replies: [{ id: id(1), reply: 1 }]
			}
		);
		f.settle(gone, { [c1]: 1 });
		const { neighbours } = (await f.read(an, 'neighbours')) as { neighbours: Neighbour[] };
		expect(neighbours).toEqual([
			{
				uid: binh,
				level: 1,
				dogs: [{ key: c1, plus: 3, name: 'Lu' }],
				guards: [],
				era: null,
				wall: null,
				shieldUntil: start + 5,
				closed: false,
				best: 0,
				trophies: 0,
				wishes: [],
				spares: [c4],
				robAgainAt: start + 6 * DAY_MS
			}
		]);
	});
});

/** The number that draws this raid event. */
function met(eventId: string) {
	const total = RAID_EVENTS.reduce((sum, { weight }) => sum + weight, 0);
	const before = RAID_EVENTS.slice(
		0,
		RAID_EVENTS.findIndex((event) => event.id === eventId)
	);
	return 0.5 + (before.reduce((sum, { weight }) => sum + weight, 0) + 0.5) / total / 2;
}
const quiet = 0;
const team: Cards = { [c1]: 1, [c2]: 1, [c3]: 1, [c4]: 1 };

describe('stealing dogs', () => {
	const village = (owner: Partial<FarmState> = {}, thief: Partial<FarmState> = {}, cards: Cards = team) => {
		const f = fixture();
		const ready = { level: 5, ...rich(1_000_000) };
		f.settle(an, { [c5]: 1 }, { ...ready, ...thief });
		f.settle(binh, cards, { ...ready, dogs: [c1, c2, c3], ...owner });
		return {
			...f,
			raid: (body: object = {}, at = start, random: () => number = exactly(quiet, 0), uid = an) =>
				f.play(uid, 'raid', { uid: binh, key: c1, tools: [], revenge: false, ...body }, at, random)
		};
	};
	type Village = ReturnType<typeof village>;
	const total = (f: Village, key: CardKey) => f.count(an, key) + f.count(binh, key);

	it('moves the dog with its plus level and leaves the total alone', async () => {
		const f = village({ plus: { [c1]: 6 }, traps: ['banana'], pinned: [c1], names: { [c1]: 'Lu' } });
		const { result, farm } = await f.raid();
		expect(result).toMatchObject({
			won: true,
			key: c1,
			event: null,
			fine: 0,
			cancelled: false
		} satisfies Partial<RaidReply>);
		expect(farm.plus).toEqual({ [c1]: 6 });
		expect(f.count(an, c1)).toBe(1);
		expect(total(f, c1)).toBe(1);
		expect(f.farm(binh)).toMatchObject({
			dogs: [c2, c3],
			pinned: [],
			plus: {},
			traps: [],
			shieldUntil: start + 48 * HOUR_MS,
			revenge: { on: an, key: c1 },
			letters: [{ key: c1, from: an }],
			seenAt: start - 1
		});
		expect(f.log(binh)[0]).toMatchObject({ type: 'robbed', who: an, key: c1, value: 6 });
		expect(f.log(an)[0]).toMatchObject({ type: 'raid-won', other: binh });
		expect(f.group().feed).toMatchObject([{ type: 'feed-robbed', who: an, other: binh, key: c1, value: 6 }]);
		expect(f.written.some((path) => path.includes('/gacha/'))).toBe(false);
	});

	it('puts the owner’s spare out at +0 and keeps the thief’s better dog', async () => {
		const f = village({ plus: { [c1]: 6 } }, { plus: { [c1]: 9 } }, { ...team, [c1]: 2 });
		f.documents.set(`groups/lunch/gacha/${an}`, gachaOf({ [c1]: 1 }));
		await f.raid();
		expect(f.farm(binh)).toMatchObject({ plus: {} });
		expect(f.farm(binh).dogs).toContain(c1);
		expect(f.farm(an).plus).toEqual({ [c1]: 9 });
		expect(f.count(an, c1)).toBe(2);
	});

	it('lets one of two thieves in and tells the other, who keeps the attempt', async () => {
		const f = village({ dogs: [c1, c2, c3, c4] });
		f.settle(chi, {}, { level: 5 });
		const [first, second] = await Promise.allSettled([
			f.raid(),
			f.raid({ key: c2 }, start, exactly(quiet, 0), chi)
		]);
		expect(first.status).toBe('fulfilled');
		const refusal = second.status === 'rejected' ? second.reason : null;
		expect([refusal?.status, refusal?.message]).toEqual([409, 'Trại này đang được bảo vệ.']);
		expect(f.farm(chi).raids.count).toBe(0);
		expect(f.farm(binh).dogs).toEqual([c2, c3, c4]);
	});

	it('answers a repeated raid with the first result', async () => {
		const f = village();
		const body = { uid: binh, key: c1, tools: [], revenge: false, requestId: id(77) };
		const first = await f.act(an, 'raid', body, start, exactly(quiet, 0));
		expect((await f.act(an, 'raid', body, start + 1)).result).toEqual(first.result);
		expect(f.count(an, c1)).toBe(1);
	});

	it.each<[string, Partial<FarmState>, Partial<FarmState>, object]>([
		['an indoor dog', { home: [c4] }, {}, { key: c4 }],
		['a guard', { guards: [c4] }, {}, { key: c4 }],
		['a sniffer', { level: 12, sniffer: c4 }, {}, { key: c4 }],
		['two dogs out', { dogs: [c1, c2] }, {}, {}],
		['a small farm', { level: 4 }, {}, {}],
		['a small thief', {}, { level: 4 }, {}],
		['a shield', { shieldUntil: start + 1 }, {}, {}],
		['a stone dog', { wardUntil: start + 1 }, {}, {}],
		['an owner away for days', { seenAt: start - 3 * DAY_MS - 1 }, {}, {}],
		['a second raid today', {}, { raids: { date: '2026-12-23', count: 1 } }, {}],
		['the same house this week', {}, { robbed: { [binh]: start - 6 * DAY_MS } }, {}],
		['no debt', {}, {}, { revenge: true }],
		['a tool that is not there', {}, {}, { tools: ['sack'] }],
		['a trap as a tool', {}, { items: { banana: 1 } }, { tools: ['banana'] }]
	])('is stopped by %s without using up the attempt', async (_, owner, thief, body) => {
		const f = village(owner, thief);
		await expect(f.raid(body)).rejects.toMatchObject({ name: 'Error', status: expect.any(Number) });
		expect(f.written).toEqual([]);
	});

	it('asks again when what anyone can see at the house got harder than the page said', async () => {
		const f = village({ plus: { [c1]: 3 } }, { items: { sack: 1 } });
		const seen = (plus: number, guard = 0) =>
			raidChance({
				guard,
				traps: [],
				fence: false,
				tools: ['sack'],
				key: c1,
				plus,
				thiefLevel: 5,
				ownerLevel: 5
			});
		const raid = (chance: number) => f.raid({ tools: ['sack'], chance });
		await expect(raid(seen(0))).rejects.toMatchObject({ status: 409, message: /xem lại tỉ lệ/ });
		expect(f.written).toEqual([]);
		// Easier than promised is fine, and so is a last digit that another engine rounds differently.
		expect((await raid(seen(3) + 1e-12)).result).toMatchObject({ won: true });
	});

	it('never tells through that question what the owner hides', async () => {
		const f = village({ traps: ['lock'], fenceUntil: start + DAY_MS });
		const plain = { traps: [], fence: false, tools: [], key: c1, plus: 0, thiefLevel: 5, ownerLevel: 5 };
		const { result } = await f.raid({ chance: raidChance({ guard: 0, ...plain }) });
		expect((result as RaidReply).chance).toBeLessThan(0.3);
	});

	it('takes no second mask along while the first one is on', async () => {
		const f = village({}, { items: { mask: 1 }, maskUntil: start + 1 });
		await expect(f.raid({ tools: ['mask'] })).rejects.toMatchObject({ status: 409 });
		expect(f.farm(an)).toMatchObject({ items: { mask: 1 }, raids: { count: 0 } });
	});

	it('says who was bitten even when no bones change hands', async () => {
		const broke = village({}, { bones: 0 });
		const lost = await broke.raid({}, start, exactly(quiet, 0.999));
		expect(lost.result).toMatchObject({ won: false, bitten: true, fine: 0 });
		expect(broke.log(binh).find(({ type }) => type === 'guarded')).toMatchObject({ bones: 0 });

		const quick = village({}, { items: { exciter: 1 } });
		const fled = await quick.raid({ tools: ['exciter'] }, start, exactly(quiet, 0.999));
		expect(fled.result).toMatchObject({ won: false, bitten: false, fine: 0 });
		expect(quick.log(binh).find(({ type }) => type === 'guarded')).not.toHaveProperty('bones');
	});

	it('is closed at the house of someone who left the group', async () => {
		const f = village();
		f.documents.set(`groups/lunch/members/${binh}`, { id: binh, active: false });
		await expect(f.raid()).rejects.toMatchObject({ status: 409 });
	});

	it('bites a thief who fails, half for the owner and half for the fire', async () => {
		const f = village({ guards: [c4], traps: ['lock'] }, { items: { sausage: 1 } });
		const { result } = await f.raid({ tools: ['sausage'] }, start, exactly(met('sneeze'), 0.999));
		const { fine, won, before, chance, bitten } = result as RaidReply;
		expect(won).toBe(false);
		expect(bitten).toBe(true);
		expect(chance).toBeLessThan(before);
		expect(f.farm(an)).toMatchObject({ bones: 1_000_000 - fine, burnt: { raid: fine }, items: {} });
		expect(f.farm(binh)).toMatchObject({ made: { bite: Math.floor(fine / 2) }, traps: [], shieldUntil: 0 });
		expect(f.log(binh).map(({ type }) => type)).toEqual(['earn-bite', 'bite', 'guarded']);
		expect(total(f, c1)).toBe(1);
		expect([an, binh].every((uid) => balanced(f.farm(uid)))).toBe(true);
	});

	it('takes no more than a poor thief has', async () => {
		const f = village({}, { ...rich(100) });
		await f.raid({}, start, exactly(quiet, 0.999));
		expect(f.farm(an).bones).toBe(0);
		expect(f.farm(binh).made.bite).toBe(50);
	});

	it('keeps attempt, tools and traps when the trip is called off', async () => {
		const f = village({ traps: ['banana'] }, { items: { sack: 1 } });
		const { result, farm } = await f.raid({ tools: ['sack'] }, start, exactly(met('wrong-house')));
		expect(result).toMatchObject({ cancelled: true, won: false, fine: 0 });
		expect(farm).toMatchObject({ items: { sack: 1 }, raids: { count: 0 }, robbed: {} });
		expect(f.farm(binh).traps).toEqual(['banana']);
		expect((await f.raid()).result).toMatchObject({ won: true });
	});

	it('checks the bag before anything else, so nobody can feel out a gate', async () => {
		const f = village();
		const draws = { count: 0 };
		const counting = () => (draws.count++, met('wrong-house'));
		await expect(f.raid({ tools: ['sack'] }, start, counting)).rejects.toMatchObject({ status: 409 });
		expect(draws.count).toBe(0);
	});

	it('writes the tools down on both sides once the thief is known', async () => {
		const f = village({}, { items: { sack: 1 } });
		await f.raid({ tools: ['sack'] });
		expect(f.log(an).find(({ type }) => type === 'raid-won')!.tools).toEqual(['sack']);
		expect(f.log(binh).find(({ type }) => type === 'robbed')!.tools).toEqual(['sack']);
	});

	it('fails for certain at a drunk gate, once', async () => {
		const f = village({ drunkGate: true });
		expect((await f.raid({}, start, exactly(quiet, 0))).result).toMatchObject({ won: false, chance: 0 });
		expect(f.farm(binh).drunkGate).toBe(false);
	});

	it('lets time pass at the owner’s farm first, so diary and bones are right', async () => {
		const f = village({}, { seenAt: start });
		await f.raid({}, start + 7 * HOUR_MS, exactly(0.6, 0, 0, quiet, 0));
		expect(f.farm(binh).work).toBe(30_000 * 1.16 * 7 * HOUR_MS);
		expect(f.log(binh).map(({ type }) => type)).toEqual(['robbed', 'event']);
		const { news } = await f.act(binh, 'visit', {}, start + 8 * HOUR_MS, () => 0.99);
		expect(types(news)).toEqual(['event', 'robbed']);
	});

	describe('behind a mask', () => {
		const masked = { maskUntil: start + DAY_MS };
		/** Everything the owner can read, as text. */
		const seenBy = async (f: Village, at = start) =>
			JSON.stringify([
				await f.read(binh, undefined, at),
				await f.read(binh, 'log', at),
				await f.read(binh, 'group', at),
				await f.read(binh, 'trades', at),
				await f.act(binh, 'visit', {}, at, () => 0)
			]);

		it('hides the thief everywhere until a flyer brings the name out', async () => {
			const f = village({ items: { flyer: 1 } }, masked);
			await f.raid();
			expect(await seenBy(f)).not.toContain(an);
			expect(f.farm(binh).revenge).toMatchObject({ on: '', key: c1 });
			// Guessing does not work either.
			const guess = { uid: an, key: c1, tools: [], revenge: true };
			await expect(f.play(binh, 'raid', guess)).rejects.toMatchObject({ status: 409 });
			// The letters do not tell.
			expect(await seenBy(f, start + 5 * HOUR_MS)).not.toContain(an);

			const { farm } = await f.act(binh, 'use', { item: 'flyer' }, start + 5 * HOUR_MS);
			expect(farm).toMatchObject({ revenge: { on: an }, letters: [{ from: an }] });
			expect(farm).not.toHaveProperty('thief');
			expect(f.log(binh).find(({ type }) => type === 'flyer')).toMatchObject({ who: an });
		});

		it('hides a thief who failed, also in the bones tab', async () => {
			const f = village({ guards: [c4] }, masked);
			await f.raid({}, start, exactly(met('mine'), 0.999));
			expect(f.farm(binh).made.bite).toBeGreaterThan(0);
			expect(f.group().feed).toMatchObject([{ type: 'feed-event', event: 'mine' }]);
			expect(await seenBy(f)).not.toContain(an);
		});

		it('gives nothing away through the numbers', async () => {
			const shop = { date: '2027-01-01', items: [], bought: [] };
			// The thief's level decides the fine, the owner's the share.
			const f = village({ level: 23, guards: [c4] }, { ...masked, shop, level: 50, items: { sack: 1 } });
			const { result } = await f.raid({ tools: ['sack'] }, start, exactly(quiet, 0.999));
			const { fine, chance } = result as RaidReply;
			const own = Math.floor(inDays(23, 0.1) / 2);
			expect(f.farm(binh).made.bite).toBe(own);
			expect(own).toBeLessThan(fine / 2);
			expect(f.farm(an).burnt.raid).toBe(fine);
			const guarded = f.log(binh).find(({ type }) => type === 'guarded')!;
			expect(guarded.chance).toBe(Math.round(chance * 100) / 100);
			expect(guarded).not.toHaveProperty('tools');
			expect(guarded).not.toHaveProperty('who');
			expect(f.log(an).find(({ type }) => type === 'raid-lost')).toMatchObject({ chance, tools: ['sack'] });
		});

		it('never pays the owner more than half the fine, and only in tenths of their own share', async () => {
			const f = village({ level: 50 }, { ...masked, level: 5 });
			const { result } = await f.raid({}, start, exactly(quiet, 0.999));
			const { fine } = result as RaidReply;
			const own = Math.floor(inDays(50, 0.1) / 2);
			const { bite = 0 } = f.farm(binh).made;
			expect(bite).toBeLessThanOrEqual(fine / 2);
			expect(Array.from({ length: 11 }, (_, i) => Math.floor((own * i) / 10))).toContain(bite);
		});

		it('renames only the letter of the last thief', async () => {
			const f = village({ items: { flyer: 1 } }, masked, { ...team, [c1]: 2 });
			await f.raid();
			f.settle(chi, {}, { level: 5, maskUntil: start + 9 * DAY_MS });
			const later = start + 49 * HOUR_MS;
			f.farm(binh).eventsAt = later;
			f.farm(chi).eventsAt = later;
			await f.raid({}, later, () => 0, chi);
			await f.act(binh, 'use', { item: 'flyer' }, later + 1, () => 0.99);
			expect(f.farm(binh).letters.map(({ from }) => from)).toEqual(['', chi]);
		});

		it.each<[string, Partial<FarmState>, number]>([
			['shrimp paste', { buffs: [{ kind: 'guard', value: 5, until: start + DAY_MS }] }, quiet],
			['a slipping mask', {}, met('mask-slip')]
		])('is undone by %s', async (_, owner, event) => {
			const f = village(owner, masked);
			await f.raid({}, start, exactly(event, 0));
			expect(f.farm(binh).revenge).toMatchObject({ on: an });
			expect(f.log(binh).map(({ type }) => type)).toContain('unmasked');
			expect(f.group().feed.at(-1)).toMatchObject({ who: an });
		});

		it('is undone by a collar for the owner only', async () => {
			const f = village({ gps: c1 }, masked);
			await f.raid();
			expect(f.farm(binh)).toMatchObject({ gps: c1, revenge: { on: an, key: c1 } });
			expect(f.log(binh)[0]).toMatchObject({ type: 'gps', who: an, key: c1 });
			expect(f.group().feed[0]).not.toHaveProperty('who');
		});
	});

	describe('revenge', () => {
		const debt = { on: binh, key: c1, until: start + DAY_MS };
		it('takes the lost dog back in spite of the seven days, with whistle and collar', async () => {
			const recent = {
				robbed: { [binh]: start - DAY_MS },
				letters: [{ key: c1, from: binh, until: start + 7 * DAY_MS }]
			};
			const f = village({}, { revenge: debt, revengeBonus: 15, gps: c1, ...recent });
			await expect(f.raid({ key: c2, revenge: true })).rejects.toMatchObject({ status: 409 });
			const { result, farm } = await f.raid({ revenge: true });
			expect((result as RaidReply).chance).toBeGreaterThan(0.75);
			expect(farm).toMatchObject({ revenge: null, revengeBonus: 0, letters: [], gps: c1 });
			expect(f.group().feed[0].type).toBe('feed-revenge');
		});

		it('uses the whistle up but keeps the debt after a miss', async () => {
			const f = village({}, { revenge: debt, revengeBonus: 15 });
			const { farm } = await f.raid({ revenge: true }, start, exactly(quiet, 0.999));
			expect(farm).toMatchObject({ revenge: debt, revengeBonus: 0, raids: { count: 1 } });
		});

		it('passes the shield with the drum, but not a stone dog', async () => {
			const thief = { revenge: debt, items: { drum: 1 } };
			const shielded = village({ shieldUntil: start + DAY_MS }, thief);
			await expect(shielded.raid({ revenge: true })).rejects.toMatchObject({ status: 409 });
			await shielded.act(an, 'use', { item: 'drum' });
			expect((await shielded.raid({ revenge: true })).result).toMatchObject({ won: true });
			const warded = village({ wardUntil: start + DAY_MS }, { ...thief, revengeBonus: 30 });
			await expect(warded.raid({ revenge: true })).rejects.toMatchObject({ status: 409 });
		});
	});
});

describe('trading', () => {
	const market = (mine: Partial<FarmState> = {}, theirs: Partial<FarmState> = {}) => {
		const f = fixture();
		const ready = { level: 3, ...rich(1_000_000) };
		f.settle(an, { [c1]: 2, [c3]: 9 }, { ...ready, ...mine });
		f.settle(binh, { [c2]: 2, [c4]: 9 }, { ...ready, ...theirs });
		return f;
	};
	const send = async (f: Fixture, give = c1, want = c2) =>
		((await f.act(an, 'offer', { to: binh, give, want })).result as { offer: TradeOffer }).offer.id;

	it('swaps two spares, takes both fees, and leaves the totals alone', async () => {
		const f = market({ plus: { [c1]: 3 } });
		const offer = await send(f);
		expect((await f.read(binh, 'trades')) as object).toMatchObject({
			offers: [{ id: offer, state: 'open' }]
		});
		expect(((await f.read(chi, 'trades')) as { offers: unknown[] }).offers).toEqual([]);
		expect(f.log(binh)[0]).toMatchObject({ type: 'trade-asked', who: an, key: c1, event: c2 });
		await expect(f.act(an, 'accept', { id: offer })).rejects.toMatchObject({ status: 404 });
		await f.act(binh, 'accept', { id: offer });
		for (const uid of [an, binh]) {
			expect([f.count(uid, c1), f.count(uid, c2)]).toEqual([1, 1]);
			expect(f.farm(uid)).toMatchObject({ trades: { count: 1 }, burnt: { trade: expect.any(Number) } });
			expect(balanced(f.farm(uid))).toBe(true);
			expect(f.log(uid).map(({ type }) => type)).toContain('trade-done');
		}
		expect(f.farm(an).plus).toEqual({ [c1]: 3 });
		expect(f.group().feed).toMatchObject([{ type: 'feed-trade', who: an, other: binh, key: c2, event: c1 }]);
		await expect(f.act(binh, 'accept', { id: offer })).rejects.toMatchObject({ status: 409 });
	});

	it('takes no higher fee than the one on the button', async () => {
		const f = market();
		const offer = await send(f);
		const accept = (level: number) => f.act(binh, 'accept', { id: offer, price: inDays(level, 0.05) });
		await expect(accept(2)).rejects.toMatchObject({ status: 409, message: /Giá/ });
		expect(f.farm(binh).trades.count).toBe(0);
		expect((await accept(3)).result).toMatchObject({ offer: { state: 'done' } });
	});

	it('cancels an offer whose spare is gone and says so', async () => {
		const f = market();
		const offer = await send(f);
		await f.act(an, 'sell', { cards: [{ key: c1, count: 1 }] });
		const before = f.farm(binh);
		await expect(f.act(binh, 'accept', { id: offer })).rejects.toMatchObject({ status: 409 });
		expect(f.documents.get(`groups/lunch/farmTrades/${offer}`)).toMatchObject({ state: 'cancelled' });
		expect(f.farm(binh)).toEqual(before);
		expect(f.log(an)[0]).toMatchObject({ type: 'trade-cancelled', other: binh });
	});

	it('can be declined, taken back, or run out after two days', async () => {
		const f = market();
		await f.act(binh, 'decline', { id: await send(f) });
		expect(f.log(an)[0]).toMatchObject({ type: 'trade-declined', other: binh });
		await f.act(an, 'cancel', { id: await send(f) });
		const last = await send(f);
		const late = start + 2 * DAY_MS + HOUR_MS;
		await expect(f.act(binh, 'accept', { id: last }, late, () => 0.6)).rejects.toMatchObject({ status: 409 });
		expect(((await f.read(an, 'trades', late)) as { offers: unknown[] }).offers).toEqual([]);
		// The next offer sweeps up what is over.
		await f.act(an, 'offer', { to: binh, give: c1, want: c2 }, late, () => 0.6);
		expect([...f.documents.keys()].filter((path) => path.includes('farmTrades'))).toHaveLength(1);
	});

	it('sends ten offers a day at most, taken back or not', async () => {
		const f = market();
		for (let i = 0; i < 10; i++) await f.act(an, 'cancel', { id: await send(f) });
		await expect(send(f)).rejects.toMatchObject({ status: 409 });
		await f.act(an, 'offer', { to: binh, give: c1, want: c2 }, start + DAY_MS, () => 0.6);
		expect(f.farm(an).offers).toEqual({ date: '2026-12-24', count: 1 });
	});

	it('lets time pass at the sender first, so their bones tab stays in order', async () => {
		const f = market();
		f.farm(an).dogs = [c1];
		const offer = await send(f);
		// The third event in the list brings bones.
		await f.act(binh, 'accept', { id: offer }, start + 7 * HOUR_MS, exactly(0.6, 0, 8.5 / 107));
		await f.act(an, 'visit', {}, start + 8 * HOUR_MS);
		const lines = f.log(an).filter(({ tab }) => tab === 'bones');
		expect(types(lines)).toEqual(['spend-trade', 'earn-event']);
		expect(lines[0].balance).toBe(lines[1].balance! + lines[0].bones!);
		expect(lines[0].balance).toBe(f.farm(an).bones);
	});

	it('keeps the wallet of the other side private', async () => {
		const f = market({ ...rich(10) });
		const refusal = await f.act(binh, 'accept', { id: await send(f) }).catch((error) => error);
		expect([refusal.status, refusal.message]).toEqual([409, 'Bên kia chưa đổi được lúc này.']);
	});

	it('hides offers of members who left', async () => {
		const f = market();
		await send(f);
		f.documents.set(`groups/lunch/members/${binh}`, { id: binh, active: false });
		expect(((await f.read(an, 'trades')) as { offers: unknown[] }).offers).toEqual([]);
	});

	it('refuses unequal cards, last copies, repeated offers and a fourth trade', async () => {
		const f = market();
		const offer = (body: object) => f.act(an, 'offer', { to: binh, give: c1, want: c2, ...body });
		await expect(offer({ want: u1 })).rejects.toMatchObject({ status: 400 });
		await expect(offer({ want: keyOf(c2.split(':')[0], 'foil') })).rejects.toMatchObject({ status: 400 });
		await expect(offer({ want: c5 })).rejects.toMatchObject({ status: 409 });
		await expect(offer({ give: c6 })).rejects.toMatchObject({ status: 409 });
		await expect(offer({ to: an })).rejects.toMatchObject({ status: 400 });
		await expect(offer({ to: gone })).rejects.toMatchObject({ status: 409 });
		await send(f);
		await expect(send(f)).rejects.toMatchObject({ status: 409 });
		for (let i = 0; i < 2; i++) await f.act(binh, 'accept', { id: await send(f, c3, c4) });
		const third = await send(f, c3, c4);
		await f.act(binh, 'accept', { id: third });
		await expect(send(f, c3, c4)).rejects.toMatchObject({ status: 409 });
	});
});

it('keeps wishes and the layout, and explains both in the diary', async () => {
	const f = fixture();
	f.settle(an, { [c1]: 1, [c2]: 1, [c3]: 1 }, { level: 5 });
	await f.act(an, 'wishes', { cards: [c4.split(':')[0], c4.split(':')[0]] });
	expect(f.farm(an).wishes).toEqual([c4.split(':')[0]]);
	await f.act(an, 'layout', { dogs: [c1], guards: [c2], home: [c3] });
	expect(f.farm(an)).toMatchObject({ autoFill: false, dogs: [c1], guards: [c2], home: [c3] });
	expect(f.log(an)[0].type).toBe('layout');
	await expect(f.act(an, 'layout', { dogs: [c1, c1] })).rejects.toThrow();
});

it('keeps every book straight through 500 random actions of three members', async () => {
	const f = fixture();
	const random = seeded(67);
	const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
	const people = [an, binh, chi];
	const pool = [...of('dog', 'C'), ...of('dog', 'U'), ...of('food', 'C'), ...of('dog', 'SSR')].map(plain);
	for (const uid of people)
		f.settle(uid, Object.fromEntries(pool.map((key) => [key, 6])), {
			level: 12,
			autoFill: true,
			...rich(5_000_000)
		});
	const gacha = people.map((uid) => JSON.stringify(f.documents.get(`groups/lunch/gacha/${uid}`)));
	const everything = () =>
		pool.reduce((sum, key) => sum + people.reduce((all, uid) => all + f.count(uid, key), 0), 0);
	const offers = (to: string) =>
		[...f.documents.entries()].flatMap(([path, value]) =>
			path.includes('farmTrades') && (value as TradeOffer).to === to ? [(value as TradeOffer).id] : []
		);
	let time = start;
	let done = 0;
	for (let i = 0; i < 500; i++) {
		time += Math.floor(random() * 4 * HOUR_MS);
		const uid = pick(people);
		const other = pick(people.filter((person) => person !== uid));
		const key = pick(pool);
		const farm = f.farm(uid);
		const fodder = [{ key: pick(pool), count: 1 + Math.floor(random() * 3) }];
		const [action, body] = pick<[string, object]>([
			['collect', {}],
			['upgrade', { level: farm.level + 1 }],
			['sell', { cards: fodder }],
			['claim', {}],
			['eat', { key }],
			['temple', { bones: 1000 }],
			['buy', { slot: 0, date: farm.shop.date }],
			['use', { item: pick(Object.keys(farm.items).concat('ball')), key }],
			['box', { requestId: crypto.randomUUID() }],
			[
				'smash',
				{
					key,
					from: farm.plus[key] ?? 0,
					power: farm.spice?.power ?? 1,
					fodder,
					dust: 0,
					keepCharm: false,
					lifeCharm: false,
					requestId: crypto.randomUUID()
				}
			],
			['swap', { key, fodder, requestId: crypto.randomUUID() }],
			['low', { cards: fodder, goal: 'rank', requestId: crypto.randomUUID() }],
			['pot', { cards: [{ cardId: key.split(':')[0], finish: 'plain' }], requestId: crypto.randomUUID() }],
			['take', { requestId: crypto.randomUUID() }],
			[
				'raid',
				{
					uid: other,
					key: pick(f.farm(other).dogs),
					tools: [],
					revenge: false,
					requestId: crypto.randomUUID()
				}
			],
			['name', { key, name: 'Lu' }],
			['offer', { to: other, give: key, want: pick(pool) }],
			['accept', { id: pick([...offers(uid), crypto.randomUUID()]) }],
			['cancel', { id: pick([...offers(other), crypto.randomUUID()]) }]
		]);
		const moves = ['raid', 'accept'].includes(action);
		const before = moves ? everything() : 0;
		// Every commit fails once in a while, so the callback runs twice.
		f.trouble.left = random() < 0.02 ? 1 : 0;
		try {
			await f.act(uid, action, body, time, random);
			done++;
		} catch (error) {
			expect((error as { status?: number }).status, `${action}: ${error}`).toBeGreaterThanOrEqual(400);
		}
		if (moves) expect(everything()).toBe(before);
	}
	expect(done).toBeGreaterThan(200);
	for (const uid of people) {
		const farm = f.farm(uid);
		expect(balanced(farm)).toBe(true);
		expect(Number.isSafeInteger(farm.bones) && farm.bones >= 0).toBe(true);
		const entries = f.log(uid);
		expect(entries.length).toBeLessThanOrEqual(200);
		expect(entries.every(({ type }) => (LOG_TYPES as string[]).includes(type))).toBe(true);
		expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
		// Every line of the bones tab follows from the one before it.
		const lines = entries.filter(({ tab }) => tab === 'bones').reverse();
		expect(lines.at(-1)!.balance).toBe(farm.bones);
		for (let i = 1; i < lines.length; i++)
			expect(lines[i].balance).toBe(lines[i - 1].balance! + lines[i].bones!);
		for (const key of [...farm.dogs, ...farm.guards, ...farm.home])
			expect(f.count(uid, key)).toBeGreaterThan(0);
		expect(farm.smashes.length).toBeLessThanOrEqual(20);
		expect(JSON.stringify(farm).length).toBeLessThan(40_000);
	}
	expect(people.map((uid) => JSON.stringify(f.documents.get(`groups/lunch/gacha/${uid}`)))).toEqual(gacha);
	expect(f.written.some((path) => path.includes('/gacha/'))).toBe(false);
}, 30_000);

describe('a busy moment', () => {
	afterEach(() => vi.useRealTimers());

	it.each(['40001', '40P01'])(
		'waits and tries again after %s, without doing anything twice',
		async (code) => {
			const f = fixture();
			f.settle(an, {}, rich(1_000_000));
			Object.assign(f.trouble, { left: 2, code });
			await f.act(an, 'temple', { bones: 1000 });
			expect(f.trouble.attempts).toBe(3);
			expect(f.farm(an).bones).toBe(999_000);
			expect(f.group().temple).toBe(1000);
			expect(f.log(an)).toHaveLength(2);
		}
	);

	it('gives up within three seconds with a sentence for people', async () => {
		vi.useFakeTimers();
		const f = fixture();
		f.settle(an, {}, rich(1_000_000));
		f.trouble.left = Infinity;
		const answer = f.act(an, 'temple', { bones: 1000 }).catch((error) => error);
		await vi.advanceTimersByTimeAsync(3000);
		const refusal = await Promise.race([answer, Promise.resolve(null)]);
		expect([refusal?.status, refusal?.message]).toEqual([503, 'Đang đông quá, thử lại nhé.']);
		expect(f.trouble.attempts).toBeGreaterThan(4);
		expect(f.written).toEqual([]);
	});

	it('does not repeat other failures', async () => {
		const f = fixture();
		f.settle(an, {});
		Object.assign(f.trouble, { left: 1, code: '08006' });
		await expect(f.act(an, 'collect')).rejects.toMatchObject({ code: '08006' });
		expect(f.trouble.attempts).toBe(1);
	});
});

describe('the diary', () => {
	const line = (tab: LogEntry['tab'], type: string, at: number, extra = {}): LogEntry => ({
		id: `${type}-${at}`,
		at,
		tab,
		type,
		...extra
	});

	it('keeps every tab when one of them is flooded, and robberies longest', async () => {
		const f = fixture();
		f.settle(an, {}, { level: 5 });
		const entries = [
			...Array.from({ length: 170 }, (_, i) => line('farm', 'trade-asked', start - 1 - i)),
			...Array.from({ length: 10 }, (_, i) => line('raid', 'guarded', start - 1000 - i)),
			...Array.from({ length: 5 }, (_, i) => line('raid', 'robbed', start - 2000 - i)),
			...Array.from({ length: 5 }, (_, i) => line('forge', 'low', start - 3000 - i)),
			...Array.from({ length: 10 }, (_, i) => line('bones', 'earn-farm', start - DAY_MS - i, { bones: 7 }))
		];
		f.documents.set(`groups/lunch/farmLog/${an}`, { entries });
		// Nine lines more than fit: only the flood gets shorter.
		for (let i = 0; i < 9; i++) await f.act(an, 'layout', {}, start + i);
		const kept = f.log(an);
		const count = (type: string) => kept.filter((entry) => entry.type === type).length;
		expect(kept).toHaveLength(200);
		expect(['guarded', 'robbed', 'low', 'earn-farm', 'layout'].map(count)).toEqual([10, 5, 5, 10, 9]);
		expect(f.days(an)).toEqual([{ date: '2026-12-23', lines: 9, made: 0, burnt: 0 }]);
	});

	it('leaves totals by day for the lines it drops, for sixty days', async () => {
		const f = fixture();
		f.settle(an, {});
		const bones = Array.from({ length: 200 }, (_, i) =>
			line('bones', i % 2 ? 'earn-farm' : 'spend-shop', start - i * DAY_MS, { bones: i % 2 ? 10 : -3 })
		);
		const old = Array.from({ length: 60 }, (_, i) => ({
			date: new Date(start - (199 + i) * DAY_MS).toISOString().slice(0, 10),
			lines: 1,
			made: 1,
			burnt: 1
		}));
		f.documents.set(`groups/lunch/farmLog/${an}`, { entries: bones, days: old });
		await f.act(an, 'layout');
		const reply = (await f.read(an, 'log')) as { entries: LogEntry[]; days: DayTotal[] };
		expect(reply.entries).toHaveLength(200);
		expect(reply.days).toHaveLength(60);
		expect(reply.days[0]).toEqual({ ...old[0], lines: 2, made: 11, burnt: 1 });
	});

	it('answers without totals before anything was dropped', async () => {
		expect(await fixture().read(an, 'log')).toEqual({ entries: [], days: [] });
	});

	it('writes the chance beside pots and low heat', async () => {
		const f = fixture();
		f.settle(an, { [c1]: 20 }, { level: 2 });
		const card = { cardId: c1.split(':')[0], finish: 'plain' };
		await f.play(an, 'pot', { cards: [card] }, start, () => 0.999);
		expect(f.log(an).find(({ type }) => type === 'pot-boil')!.chance).toBeCloseTo(1 - 0.79 * 0.88, 10);
		await f.play(an, 'low', { cards: [{ key: c1, count: 6 }], goal: 'rank' }, start, () => 0.999);
		expect(f.log(an)[0].chance).toBeCloseTo(0.4, 10);
	});
});

describe('clocks that disagree', () => {
	it('never runs backwards at one farm', async () => {
		const f = fixture();
		f.settle(an, {}, { level: 5 });
		await f.act(an, 'visit', {}, start + 50);
		const { now, farm } = await f.act(an, 'visit', {}, start + 40);
		expect([now, farm.seenAt]).toEqual([start + 50, start + 50]);
	});

	it('reports a robbery whose clock was behind the owner’s last visit', async () => {
		const f = fixture();
		const ready = { level: 5, ...rich(1_000_000) };
		f.settle(an, {}, ready);
		f.settle(binh, { [c1]: 1, [c2]: 1, [c3]: 1 }, { ...ready, dogs: [c1, c2, c3] });
		await f.act(binh, 'visit', {}, start + 50);
		const body = { uid: binh, key: c1, tools: [], revenge: false };
		await f.play(an, 'raid', body, start + 40, exactly(0, 0));
		const { news } = await f.act(binh, 'visit', {}, start + 45);
		expect(types(news)).toEqual(['robbed']);
		expect((await f.act(binh, 'visit', {}, start + 46)).news).toEqual([]);
	});

	it('allows one raid a day around midnight', async () => {
		const f = fixture();
		const ready = { level: 5, ...rich(1_000_000) };
		f.settle(an, {}, ready);
		for (const uid of [binh, chi])
			f.settle(uid, { [c1]: 1, [c2]: 1, [c3]: 1 }, { ...ready, dogs: [c1, c2, c3] });
		const midnight = Date.parse('2026-12-23T17:00:00Z');
		const raid = (uid: string, at: number) =>
			f.play(an, 'raid', { uid, key: c1, tools: [], revenge: false }, at, () => 0.6);
		await raid(binh, midnight + 5);
		await expect(raid(chi, midnight - 5)).rejects.toMatchObject({ status: 409 });
		await expect(raid(chi, midnight + 1000)).rejects.toMatchObject({ status: 409 });
	});
});

it('opens farms that were saved before a field existed', async () => {
	const f = fixture();
	f.settle(an, {});
	f.settle(binh, { [c1]: 1 }, { dogs: [c1] });
	for (const uid of [an, binh]) {
		const { offers: _, wardUntil: __, ...old } = f.farm(uid);
		f.documents.set(`groups/lunch/farm/${uid}`, old);
	}
	expect(((await f.read(an)) as FarmReply).farm).toMatchObject({ offers: { count: 0 }, wardUntil: 0 });
	const { neighbours } = (await f.read(an, 'neighbours')) as { neighbours: Neighbour[] };
	expect(neighbours[0].shieldUntil).toBe(0);
	expect((await f.act(an, 'visit')).farm.offers).toEqual({ date: '', count: 0 });
});
