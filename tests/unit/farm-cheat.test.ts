import { beforeEach, describe, expect, test } from 'vitest';
import { emptyGachaState, type GachaState } from '../../src/lib/domain/check-in';
import { boxesReady } from '../../src/lib/domain/farm/boxes';
import { held, heldKeys, spare } from '../../src/lib/domain/farm/cards';
import { CHEAT_COPIES, CHEAT_ROLLS, allCards, rewind, type Cheat } from '../../src/lib/domain/farm/cheat';
import { DAY_MS, HOUR_MS } from '../../src/lib/domain/farm/config';
import { ready } from '../../src/lib/domain/farm/income';
import { ITEMS, ITEM_LIMIT } from '../../src/lib/domain/farm/items';
import { newFarm } from '../../src/lib/domain/farm/layout';
import { slotsAt, walletCap } from '../../src/lib/domain/farm/levels';
import type { CardKey, FarmReply, FarmState, TradeOffer } from '../../src/lib/domain/farm/types';
import { farmAction, farmRoute } from '../../worker/src/farm';
import { farmCheat } from '../../worker/src/farm/cheat';
import type { DataStore, Write } from '../../worker/src/store';

const ME = 'discord_100000000000000001';
const BINH = 'discord_100000000000000002';
const CHI = 'discord_100000000000000003';
/** Wednesday, noon in Vietnam. */
const NOW = Date.parse('2026-12-23T05:00:00Z');
const DOGS = ['cun-khoc-nhe', 'doge-sut-sui', 'cun-nhin-xuong-doi', 'cun-nup-cua'].map(
	(id) => `${id}:plain` as CardKey
);

let documents: Map<string, object>;
let store: DataStore;
const doc = <T>(path: string) => documents.get(`groups/g/${path}`) as T;
const farm = (uid = ME) => doc<FarmState>(`farm/${uid}`);
const gacha = (uid = ME) => doc<GachaState>(`gacha/${uid}`) ?? emptyGachaState();

beforeEach(() => {
	documents = new Map<string, object>([['groups/g', { id: 'g', version: 1 }]]);
	for (const id of [ME, BINH, CHI])
		documents.set(`groups/g/members/${id}`, { id, active: true, role: 'member' });
	const cards = Object.fromEntries(
		DOGS.map((key) => [key.split(':')[0], { first: '2026-12-01', copies: { plain: 1 } }])
	);
	documents.set(`groups/g/gacha/${ME}`, { ...emptyGachaState(), rolls: 2, cards });
	documents.set(`groups/g/farm/${ME}`, { ...newFarm(ME, NOW), level: 9, bones: 5 });
	const get = async (path: string) => structuredClone(documents.get(path) ?? null);
	store = {
		get,
		getMany: async (paths: string[]) =>
			new Map(await Promise.all(paths.map(async (path) => [path, await get(path)] as const))),
		list: async (path: string) =>
			[...documents.keys()]
				.filter((key) => key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/'))
				.map((key) => structuredClone(documents.get(key))),
		write: (path: string, value: object) => ({ path, value }),
		delete: (path: string) => ({ path, delete: true }),
		transaction: async (operation: (tx: string, writes: Write[]) => Promise<unknown>) => {
			const writes: Write[] = [];
			const result = await operation('tx', writes);
			expect(new Set(writes.map(({ path }) => path)).size).toBe(writes.length);
			for (const write of writes)
				if ('value' in write) documents.set(write.path, JSON.parse(JSON.stringify(write.value)));
				else documents.delete(write.path);
			return result;
		}
	} as unknown as DataStore;
});

const post = (action: string, body: object, luck = '') =>
	farmCheat(
		store,
		'g',
		ME,
		action,
		new Request(`http://localhost/farm/${action}${luck && `?luck=${luck}`}`, {
			method: 'POST',
			body: JSON.stringify(body)
		}),
		new Date(NOW)
	);
const cheat = (body: Cheat) => post('cheat', body);

describe('a cheat', () => {
	test('is unknown to the real farm, which is all production has', async () => {
		const request = new Request('http://localhost/', { method: 'POST', body: '{"do":"all"}' });
		await expect(farmRoute(store, 'g', ME, 'cheat', request)).rejects.toMatchObject({ status: 404 });
	});

	test('leaves every other request to the real farm', async () => {
		expect(await post('collect', {})).toBeNull();
		expect(await post('collect', {}, 'best')).toBeNull();
		expect(await post('smash', {})).toBeNull();
	});

	test('"all" opens every feature and leaves the record of the gacha true', async () => {
		const cards = structuredClone(gacha().cards);
		documents.set(`groups/g/farm/${ME}`, { ...farm(), autoFill: false, dogs: [DOGS[0]] });
		await cheat({ do: 'all' });
		expect(farm()).toMatchObject({ level: 67, bones: walletCap(farm()), robbed: {} });
		for (const key of allCards()) expect(held(gacha(), farm(), key)).toBeGreaterThanOrEqual(CHEAT_COPIES);
		for (const item of Object.keys(ITEMS)) expect(farm().items[item as 'dust']).toBe(ITEM_LIMIT);
		expect(farm().dogs).toHaveLength(slotsAt(67));
		expect(boxesReady(farm(), NOW)).toBe(9);
		expect(gacha().cards).toEqual(cards);
		expect(gacha().rolls).toBe(2 + CHEAT_ROLLS);
	});

	test('a lower level sends the dogs without a place home', async () => {
		await cheat({ do: 'all' });
		await cheat({ do: 'level', level: 1 });
		expect(farm().level).toBe(1);
		expect(farm().dogs).toHaveLength(slotsAt(1));
	});

	test('time brings bones and boxes, and yesterday no longer counts', async () => {
		await farmAction(store, 'g', ME, 'visit', {}, new Date(NOW));
		documents.set(`groups/g/farm/${ME}`, { ...farm(), raids: { date: '2026-12-23', count: 1 } });
		expect(ready(farm(), NOW)).toBe(0);
		await cheat({ do: 'time', hours: 24 });
		expect(farm().raids.date).toBe('2026-12-22');
		expect(farm().seenAt).toBe(NOW - DAY_MS);
		await farmAction(store, 'g', ME, 'visit', {}, new Date(NOW));
		expect(ready(farm(), NOW)).toBeGreaterThan(0);
		expect(boxesReady(farm(), NOW)).toBeGreaterThanOrEqual(3);
	});

	test('neighbours move in and can be robbed, whichever way the luck falls', async () => {
		await cheat({ do: 'neighbours' });
		expect(farm(BINH).dogs.length).toBeGreaterThan(2);
		const raid = (uid: string) => ({
			uid,
			key: farm(uid).dogs[0],
			tools: [],
			revenge: false,
			requestId: crypto.randomUUID()
		});
		const won = (await post('raid', raid(BINH), 'best')) as FarmReply;
		expect(won.result).toMatchObject({ won: true });
		await cheat({ do: 'limits' });
		const lost = (await post('raid', raid(CHI), 'worst')) as FarmReply;
		expect(lost.result).toMatchObject({ won: false, cancelled: false });
	});

	test('a robbery leaves a debt that can be paid back', async () => {
		await cheat({ do: 'neighbours' });
		await cheat({ do: 'robbed' });
		const { revenge } = farm();
		expect(revenge).toMatchObject({ on: BINH });
		expect(held(gacha(), farm(), revenge!.key)).toBe(0);
		expect(farm(BINH).dogs).toContain(revenge!.key);
		const back = { uid: BINH, key: revenge!.key, tools: [], revenge: true, requestId: crypto.randomUUID() };
		expect(((await post('raid', back, 'best')) as FarmReply).result).toMatchObject({ won: true });
		expect(held(gacha(), farm(), revenge!.key)).toBe(1);
	});

	test('an offer arrives that can be accepted', async () => {
		await expect(cheat({ do: 'offered' })).rejects.toThrow('Mời hàng xóm');
		await cheat({ do: 'neighbours' });
		await cheat({ do: 'offered' });
		const path = [...documents.keys()].find((key) => key.includes('/farmTrades/'))!;
		const offer = documents.get(path) as TradeOffer;
		expect(offer).toMatchObject({ from: BINH, to: ME, state: 'open' });
		expect(spare(gacha(), farm(), offer.want)).toBeGreaterThan(0);
		await cheat({ do: 'bones' });
		await farmAction(store, 'g', ME, 'accept', { id: offer.id }, new Date(NOW));
		expect(documents.get(path)).toMatchObject({ state: 'done' });
	});

	test.each([
		['best', 'up'],
		['worst', 'break']
	])('the %s luck makes a smash end in "%s"', async (luck, outcome) => {
		await cheat({ do: 'all' });
		const [key] = heldKeys(gacha(), farm(), 'dog');
		documents.set(`groups/g/farm/${ME}`, { ...farm(), plus: { [key]: 8 } });
		const fodder = [{ key, count: 1 }];
		const body = {
			key,
			from: 8,
			power: 1,
			fodder,
			dust: 0,
			keepCharm: false,
			lifeCharm: false,
			requestId: crypto.randomUUID()
		};
		expect(((await post('smash', body, luck)) as FarmReply).result).toMatchObject({ outcome });
	});

	test('everything can be given back, even after the farm was torn down', async () => {
		await expect(cheat({ do: 'restore' })).rejects.toThrow('không có gì để trả lại');
		const before = structuredClone([farm(), gacha()]);
		await cheat({ do: 'all' });
		await cheat({ do: 'time', hours: 6 });
		expect(await cheat({ do: 'reset' })).toMatchObject({ farm: null });
		expect(farm()).toBeUndefined();
		await cheat({ do: 'restore' });
		expect([farm(), gacha()]).toEqual(before);
		expect(doc(`farmCheat/${ME}`)).toBeUndefined();
	});

	test('an answer is never older than the farm it replaces', async () => {
		documents.set(`groups/g/farm/${ME}`, { ...farm(), settledAt: NOW + 5 });
		expect(await cheat({ do: 'reset' })).toMatchObject({ now: NOW + 5 });
	});

	test('needs a farm, and refuses what it does not know', async () => {
		documents.delete(`groups/g/farm/${ME}`);
		await expect(cheat({ do: 'all' })).rejects.toThrow('Nhận chòi trước');
		await expect(cheat({ do: 'level', level: 68 })).rejects.toThrow();
		await expect(post('smash', {}, 'huge')).rejects.toThrow();
	});
});

test('rewinding never goes below the start of time', () => {
	const moved = rewind({ ...newFarm(ME, NOW), luckUntil: 0, shieldUntil: NOW + HOUR_MS }, 2 * HOUR_MS);
	expect(moved).toMatchObject({ luckUntil: 0, shieldUntil: NOW - HOUR_MS, shop: { date: '' } });
});
