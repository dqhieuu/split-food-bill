import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../../src/lib/domain/achievement-list';
import { badgeOf, type Badge } from '../../src/lib/domain/achievements';
import { emptyGachaState, FINISH_IDS, type FinishId, type GachaState } from '../../src/lib/domain/check-in';
import { CARDS, type RankId } from '../../src/lib/domain/gacha';
import {
	everOwned,
	held,
	heldKeys,
	keyOf,
	move,
	parseKey,
	shownCollection,
	spare
} from '../../src/lib/domain/farm/cards';
import { DAY_MS, HOUR_MS, UNLOCK } from '../../src/lib/domain/farm/config';
import {
	basePrice,
	collect,
	dogIncome,
	earn,
	farmRate,
	ready,
	sellPrice,
	settle,
	spend
} from '../../src/lib/domain/farm/income';
import { bestLayout, newFarm, relayout, setLayout, suggestion } from '../../src/lib/domain/farm/layout';
import {
	ERAS,
	LEVELS,
	factorAt,
	shortBones,
	slotsAt,
	standardIncome,
	storageHours,
	trophyPrice,
	upgradePrice,
	walletCap
} from '../../src/lib/domain/farm/levels';
import { claimBadges } from '../../src/lib/domain/farm/rewards';
import { itemPrice, stock } from '../../src/lib/domain/farm/shop';
import {
	COLLARS,
	DYES,
	HATS,
	TEMPLE_GOALS,
	WALLS,
	openWalls,
	stylePrice
} from '../../src/lib/domain/farm/style';
import {
	COMMON_ITEMS,
	EPIC_ITEMS,
	ODD_ITEMS,
	RARE_ITEMS,
	type CardKey,
	type FarmState
} from '../../src/lib/domain/farm/types';

const NOW = Date.UTC(2026, 11, 28, 5);
/** Deterministic uniform numbers (mulberry32). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const dogOf = (rank: RankId, index = 0, finish: FinishId = 'plain'): CardKey =>
	keyOf(CARDS.filter((card) => card.rank === rank && card.kind === 'dog')[index].id, finish);
const foodOf = (rank: RankId): CardKey =>
	keyOf(CARDS.find((card) => card.rank === rank && card.kind === 'food')!.id, 'plain');
function owning(...keys: CardKey[]): GachaState {
	const state = emptyGachaState();
	for (const key of keys) {
		const { card, finish } = parseKey(key)!;
		const owned = (state.cards[card.id] ??= { first: '2026-12-01', copies: {} });
		owned.copies[finish] = (owned.copies[finish] ?? 0) + 1;
	}
	return state;
}
const farm = (change: Partial<FarmState> = {}): FarmState => ({ ...newFarm('an', NOW), ...change });
const total = (record: Partial<Record<string, number>>) =>
	Object.values(record).reduce<number>((sum, value) => sum + (value ?? 0), 0);

describe('farm levels', () => {
	it('has the approved prices', () => {
		expect(LEVELS).toHaveLength(67);
		expect(LEVELS[0].price).toBe(0);
		expect(LEVELS[1].price).toBe(21_700);
		expect(LEVELS[9].price).toBe(198_000);
		expect(LEVELS[19].price).toBe(966_000);
		expect(LEVELS[66].price).toBe(43_200_000);
		expect(LEVELS.reduce((sum, { price }) => sum + price, 0)).toBe(688_067_400);
		LEVELS.slice(1).forEach(({ price }, index) => expect(price).toBeGreaterThan(LEVELS[index].price));
	});

	it('gives every level its own prop and a growing farm', () => {
		expect(new Set(LEVELS.map(({ prop }) => prop)).size).toBe(67);
		expect([1, 4, 5, 65, 66, 67].map(slotsAt)).toEqual([2, 2, 3, 18, 18, 20]);
		expect(factorAt(1)).toBe(1);
		expect(factorAt(67)).toBe(3.64);
		expect([1, 9, 10, 20, 30, 40, 50, 60, 67].map((level) => LEVELS[level - 1].eraName)).toEqual([
			'Chòi rách',
			...ERAS.map(({ name }) => name)
		]);
		for (const { era, eraName } of LEVELS) expect(ERAS[era - 1]).toMatchObject({ id: era, name: eraName });
	});

	it('matches the standard incomes of the design', () => {
		const rounded = (level: number) => Number(standardIncome(level).toPrecision(3));
		expect([1, 10, 20, 30, 40, 50, 60, 67].map(rounded)).toEqual([
			20_000, 84_100, 203_000, 435_000, 710_000, 1_150_000, 1_630_000, 2_330_000
		]);
	});

	it('prices the next upgrade, storage, wallet and trophies', () => {
		expect(upgradePrice(1)).toBe(21_700);
		expect(upgradePrice(66)).toBe(43_200_000);
		expect(upgradePrice(67)).toBeNull();
		expect([1, 19, 20, 34, 35, 54, 55, 67].map((level) => storageHours(level, false))).toEqual([
			24, 24, 30, 30, 36, 36, 48, 48
		]);
		expect(storageHours(1, true)).toBe(36);
		expect(walletCap({ level: 1, trophies: 0 })).toBe(86_400_000);
		expect(walletCap({ level: 67, trophies: 3 })).toBe(86_400_000);
		expect(walletCap({ level: 67, trophies: 80 })).toBe(2 * trophyPrice(80));
		expect(Math.abs(trophyPrice(0) - 7 * standardIncome(67))).toBeLessThanOrEqual(4);
		expect(trophyPrice(10) / trophyPrice(0)).toBeCloseTo(1.02 ** 10, 5);
	});

	it('writes short amounts the Vietnamese way', () => {
		expect(
			[0, 236_000, 999_999, 1_000_000, 1_150_000, 1_240_000, 688_067_400, 999_999_999, 3_500_000_000].map(
				shortBones
			)
		).toEqual([
			'0',
			'236.000',
			'999.999',
			'1 triệu',
			'1,15 triệu',
			'1,24 triệu',
			'688 triệu',
			'999 triệu',
			'3,5 tỉ'
		]);
		expect(shortBones(-1_240_000)).toBe('-1,24 triệu');
	});
});

describe('cards on the farm', () => {
	const key = dogOf('C');

	it('counts copies in hand and always keeps the last one', () => {
		const cards = owning(key, key, key);
		let f = farm();
		expect(held(cards, f, key)).toBe(3);
		expect(spare(cards, f, key)).toBe(2);
		f = move(move(f, key, 'sold'), key, 'smashed');
		expect(held(cards, f, key)).toBe(1);
		expect(spare(cards, f, key)).toBe(0);
		f = move(f, key, 'stolen', 5);
		expect(held(cards, f, key)).toBe(0);
		expect(spare(cards, f, key)).toBe(0);
	});

	it('is unchanged by a trade there and back', () => {
		const cards = owning(key, key);
		const other = dogOf('C', 1);
		const there = move(move(farm(), key, 'given'), other, 'got');
		expect([held(cards, there, key), held(cards, there, other)]).toEqual([1, 1]);
		const back = move(move(there, other, 'given'), key, 'got');
		expect([held(cards, back, key), held(cards, back, other)]).toEqual([2, 0]);
	});

	it('does not change its input and refuses broken amounts', () => {
		const f = farm();
		move(f, key, 'got');
		expect(f.cards).toEqual({});
		expect(() => move(f, key, 'got', -1)).toThrow();
		expect(() => move(f, key, 'got', 0.5)).toThrow();
	});

	it('lists what is held by kind and ignores cards it does not know', () => {
		const cards = owning(key, foodOf('C'));
		cards.cards['cun-tuong-lai'] = { first: '2026-12-01', copies: { plain: 2 } };
		const f = move(farm(), 'cun-tuong-lai:foil', 'got');
		expect(heldKeys(cards, f, 'dog')).toEqual([key]);
		expect(heldKeys(cards, f, 'food')).toEqual([foodOf('C')]);
		expect(heldKeys(cards, f)).toHaveLength(2);
		expect(parseKey('cun-tuong-lai:foil')).toBeNull();
		expect(dogIncome(f, 'cun-tuong-lai:foil')).toBe(0);
	});

	it('shows received cards in the album and remembers the ones that are gone', () => {
		const got = dogOf('R', 0, 'foil');
		const cards = owning(key);
		const f = move(move(farm(), key, 'stolen'), got, 'got', 2);
		const shown = shownCollection(cards, f);
		const { card } = parseKey(got)!;
		expect(shown.cards[card.id].copies).toEqual({ foil: 2 });
		expect(shown.cards[card.id].first).toBe('2026-12-28');
		expect(shown.cards[parseKey(key)!.card.id]).toEqual({ first: '2026-12-01', copies: {} });
		expect(everOwned(cards, f, parseKey(key)!.card.id)).toBe(true);
		expect(everOwned(cards, f, dogOf('UR').split(':')[0])).toBe(false);
		expect(cards.cards[card.id]).toBeUndefined();
	});
});

describe('income', () => {
	const key = dogOf('C');

	it('multiplies rank, printing, plus level and farm level', () => {
		expect(dogIncome({ level: 1, plus: {} }, key)).toBe(10_000);
		expect(dogIncome({ level: 1, plus: {} }, dogOf('UR', 0, 'prism'))).toBe(225_000);
		expect(dogIncome({ level: 1, plus: { [key]: 1 } }, key)).toBe(11_000);
		expect(dogIncome({ level: 26, plus: { [key]: 3 } }, key)).toBe(24_000);
		expect(dogIncome({ level: 1, plus: {} }, foodOf('UR'))).toBe(0);
	});

	it('pays the same work in 1, 2 or 500 pieces', () => {
		const start = farm({
			level: 20,
			dogs: [key, dogOf('SR')],
			buffs: [
				{ kind: 'income', value: 0.25, until: NOW + 5 * HOUR_MS + 123 },
				{ kind: 'income', value: 0.1, until: NOW + 9 * HOUR_MS + 7 },
				{ kind: 'guard', value: 20, until: NOW + 11 * HOUR_MS }
			],
			clockUntil: NOW + 33 * HOUR_MS + 1
		});
		const end = NOW + 60 * HOUR_MS + 17;
		const whole = settle(start, end);
		for (const pieces of [2, 500]) {
			let f = start;
			for (let i = 1; i <= pieces; i++) f = settle(f, i === pieces ? end : NOW + i * 431_987);
			expect(f).toEqual(whole);
		}
		const base = farmRate({ ...start, buffs: [] }, NOW);
		const boosted = Math.round(base * 1.25) * (5 * HOUR_MS + 123);
		const small = Math.round(base * 1.1) * (4 * HOUR_MS - 116);
		// The clock ran out after 33 hours, past the plain 30, so filling stops right there.
		expect(whole.work).toBe(boosted + small + base * (24 * HOUR_MS - 6));
	});

	it('uses only the strongest boost', () => {
		const f = farm({
			dogs: [key],
			buffs: [0.1, 0.4, 0.25].map((value) => ({ kind: 'income' as const, value, until: NOW + 1 }))
		});
		expect(farmRate(f, NOW)).toBe(14_000);
		expect(farmRate(f, NOW + 1)).toBe(10_000);
	});

	it('pays exactly one storage after a year away', () => {
		for (const [level, hours] of [
			[1, 24],
			[20, 30],
			[35, 36],
			[55, 48]
		]) {
			const f = farm({ level, dogs: [key] });
			const year = settle(f, NOW + 365 * DAY_MS);
			expect(year.work).toBe(farmRate(f, NOW) * hours * HOUR_MS);
			expect(settle(year, NOW + 400 * DAY_MS).work).toBe(year.work);
		}
	});

	it('leaves the storage empty while no dog is out and ignores a clock running backwards', () => {
		expect(settle(farm(), NOW + 3 * DAY_MS)).toMatchObject({
			work: 0,
			filled: 0,
			settledAt: NOW + 3 * DAY_MS
		});
		const f = farm({ dogs: [key] });
		expect(settle(f, NOW - 5)).toEqual(f);
	});

	it('collects whole bones and keeps the remainder', () => {
		const f = farm({ dogs: [key] });
		const at = NOW + 3 * HOUR_MS + 1;
		const { farm: after, bones, lost } = collect(f, at);
		expect(bones).toBe(1250);
		expect(ready(f, at)).toBe(1250);
		expect(lost).toBe(0);
		expect(after).toMatchObject({
			bones: 1250,
			work: 10_000,
			filled: 0,
			settledAt: at,
			made: { farm: 1250 }
		});
		expect(ready(after, at)).toBe(0);
	});

	it('stays within whole numbers a double can hold', () => {
		const dogs = CARDS.filter(({ kind }) => kind === 'dog')
			.flatMap(({ id }) => FINISH_IDS.map((finish) => keyOf(id, finish)))
			.sort((a, b) => dogIncome({ level: 67, plus: {} }, b) - dogIncome({ level: 67, plus: {} }, a))
			.slice(0, 20);
		const f = farm({
			level: 67,
			dogs,
			plus: Object.fromEntries(dogs.map((dog) => [dog, 100])),
			buffs: [{ kind: 'income', value: 0.75, until: NOW + 9 * DAY_MS }],
			clockUntil: NOW + 9 * DAY_MS
		});
		expect(Number.isSafeInteger(settle(f, NOW + 9 * DAY_MS).work)).toBe(true);
	});

	it('caps the wallet, records the overflow and never takes back what is there', () => {
		const full = earn(farm({ bones: 86_396_600, made: { farm: 86_396_600 } }), 'sell', 10_000);
		expect(full.got).toBe(3400);
		expect(full.farm).toMatchObject({ bones: 86_400_000, burnt: { overflow: 6600 } });
		expect(earn(farm({ bones: 90_000_000 }), 'farm', 5)).toMatchObject({
			got: 0,
			farm: { bones: 90_000_000 }
		});
		expect(() => earn(farm(), 'farm', 0.5)).toThrow();
		expect(() => earn(farm(), 'farm', -1)).toThrow();
	});

	it('refuses to spend more than there is', () => {
		const f = farm({ bones: 100 });
		expect(spend(f, 'shop', 100)).toMatchObject({ bones: 0, burnt: { shop: 100 } });
		expect(() => spend(f, 'shop', 101)).toThrow(
			expect.objectContaining({ status: 409, message: 'Không đủ xương.' })
		);
		expect(() => spend(f, 'shop', -1)).toThrow();
		expect(() => spend(f, 'shop', NaN)).toThrow();
	});

	it('keeps the ledger equal to the wallet over random play', () => {
		const random = seeded(7);
		let f = farm({ level: 12, dogs: [key, dogOf('SSR')] });
		let now = NOW;
		for (let i = 0; i < 2000; i++) {
			now += Math.floor(random() * DAY_MS);
			const amount = Math.floor(random() * 200_000);
			const roll = random();
			if (roll < 0.4) f = collect(f, now).farm;
			else if (roll < 0.6) f = earn(f, 'sell', amount).farm;
			else if (amount <= f.bones) f = spend(f, 'shop', amount);
			expect(total(f.made) - total(f.burnt)).toBe(f.bones);
			expect(Number.isInteger(f.bones)).toBe(true);
		}
	});

	it('sells by days of income', () => {
		expect((['C', 'U', 'R', 'SR', 'SSR', 'UR'] as const).map((rank) => basePrice(dogOf(rank)))).toEqual([
			20_000, 45_000, 92_000, 210_000, 550_000, 1_800_000
		]);
		expect(sellPrice({ level: 26 }, dogOf('C', 0, 'prism'))).toBe(100_000);
		expect(sellPrice({ level: 1 }, foodOf('C'))).toBe(20_000);
	});
});

describe('layout', () => {
	const income = (f: FarmState, keys: CardKey[]) => keys.reduce((sum, key) => sum + dogIncome(f, key), 0);
	const subsets = <T>(items: T[]): T[][] =>
		items.reduce<T[][]>((all, item) => [...all, ...all.map((set) => [...set, item])], [[]]);

	it('equals trying every possible layout', () => {
		const random = seeded(3);
		const pool = CARDS.filter(({ kind }) => kind === 'dog').flatMap(({ id }) =>
			FINISH_IDS.map((finish) => keyOf(id, finish))
		);
		const draw = (list: CardKey[]) => list[Math.floor(random() * list.length)];
		for (let round = 0; round < 300; round++) {
			const mine = [...new Set(Array.from({ length: 1 + Math.floor(random() * 8) }, () => draw(pool)))];
			const cards = owning(...mine);
			const [guard, home, pinned, sniffer] = [draw(mine), draw(mine), draw(mine), draw(mine)];
			const f = farm({
				level: 40,
				plus: Object.fromEntries(mine.map((key) => [key, Math.floor(random() * 9)])),
				allowed: mine,
				guards: random() < 0.5 ? [guard] : [],
				home: random() < 0.5 && home !== guard ? [home] : [],
				sniffer: random() < 0.5 && sniffer !== guard && sniffer !== home ? sniffer : null
			});
			const busy = [...f.guards, ...f.home, f.sniffer];
			f.pinned = random() < 0.5 && !busy.includes(pinned) ? [pinned] : [];
			f.level = 1 + Math.floor(random() * 20);
			const { dogs, asks } = bestLayout(cards, f);
			const best = Math.max(
				...subsets(mine)
					.filter(
						(set) =>
							set.length <= slotsAt(f.level) &&
							f.pinned.every((key) => set.includes(key)) &&
							!set.some((key) => busy.includes(key))
					)
					.map((set) => income(f, set))
			);
			expect(asks).toEqual([]);
			expect(income(f, dogs)).toBe(best);
			expect(dogs.length).toBeLessThanOrEqual(slotsAt(f.level));
			expect(dogs.some((key) => busy.includes(key))).toBe(false);
			expect(dogs).toEqual(expect.arrayContaining(f.pinned));
		}
	});

	it('asks once before letting a valuable dog out', () => {
		const [common, strong, ultra] = [dogOf('C'), dogOf('C', 1), dogOf('UR')];
		const cards = owning(common, strong, ultra);
		const f = farm({ plus: { [strong]: 5 } });
		expect(bestLayout(cards, f)).toEqual({ dogs: [common], asks: [ultra, strong] });
		const yes = setLayout(cards, f, { allowed: [ultra] }, NOW);
		expect(yes.dogs).toEqual([ultra, common]);
		expect(bestLayout(cards, yes).asks).toEqual([strong]);
		const no = setLayout(cards, f, { home: [ultra] }, NOW);
		expect(bestLayout(cards, no).asks).toEqual([strong]);
	});

	it('does not ask about a valuable dog that would not make the team', () => {
		const top = [dogOf('UR'), dogOf('UR', 1)];
		expect(bestLayout(owning(...top, dogOf('SSR')), farm({ allowed: top })).asks).toEqual([]);
	});

	it('keeps a dog out when it becomes valuable there', () => {
		const key = dogOf('C');
		const f = farm({ dogs: [key], plus: { [key]: 5 } });
		expect(bestLayout(owning(key), f)).toEqual({ dogs: [key], asks: [] });
	});

	it('pays the old team before the new one starts', () => {
		const [common, rare] = [dogOf('C'), dogOf('R')];
		const cards = owning(common, rare);
		const f = farm({ dogs: [common], autoFill: false });
		const later = setLayout(cards, f, { autoFill: true }, NOW + HOUR_MS);
		expect(later.work).toBe(10_000 * HOUR_MS);
		expect(later.dogs).toEqual([rare, common]);
		expect(settle(later, NOW + 2 * HOUR_MS).work).toBe(43_000 * HOUR_MS);
	});

	it('drops cards that are gone from every list', () => {
		const [gone, kept] = [dogOf('SSR'), dogOf('C')];
		const cards = owning(gone, kept);
		const f = move(
			farm({ dogs: [gone, kept], pinned: [gone], allowed: [gone], plus: { [gone]: 7, [kept]: 1 } }),
			gone,
			'stolen'
		);
		expect(relayout(cards, f, NOW)).toMatchObject({
			dogs: [kept],
			pinned: [],
			allowed: [],
			plus: { [kept]: 1 }
		});
		const guarding = move(farm({ level: 12, guards: [gone], sniffer: kept }), gone, 'stolen');
		expect(relayout(cards, move(guarding, kept, 'broken'), NOW)).toMatchObject({ guards: [], sniffer: null });
		expect(relayout(cards, move(farm({ home: [gone] }), gone, 'broken'), NOW).home).toEqual([]);
	});

	it('keeps what belongs to a held card this build does not know, but gives it no place', () => {
		const future: CardKey = 'cun-tuong-lai:plain';
		const [a, b, c] = [dogOf('C'), dogOf('U'), dogOf('R')];
		const cards = owning(a, b, c);
		cards.cards['cun-tuong-lai'] = { first: '2026-12-01', copies: { plain: 1 } };
		const f = farm({ plus: { [future]: 9 }, home: [future], pinned: [future], allowed: [future] });
		const jobs = { plus: { [future]: 9 }, home: [future], allowed: [future] };
		expect(relayout(cards, f, NOW)).toMatchObject({ ...jobs, dogs: [c, b] });
		const pinned = { ...f, home: [], dogs: [future], guards: [future], sniffer: future };
		for (const autoFill of [true, false]) {
			const after = relayout(cards, { ...pinned, autoFill }, NOW);
			expect(after).toMatchObject({ pinned: [future], guards: [], sniffer: null });
			expect(after.dogs).toEqual(autoFill ? [c, b] : []);
		}
		// The page sends whole lists, the unknown card included.
		const both = setLayout(cards, { ...f, home: [] }, { pinned: [future, a, b] }, NOW);
		expect(both).toMatchObject({ pinned: [future, a, b], dogs: [a, b] });
		expect(setLayout(cards, { ...f, pinned: [] }, { home: [future, c] }, NOW)).toMatchObject({
			home: [future, c],
			dogs: [b, a]
		});
		expect(() => setLayout(cards, f, { dogs: [future] }, NOW)).toThrow();
		const gone = relayout(cards, move(f, future, 'stolen'), NOW);
		expect(gone).toMatchObject({ plus: {}, home: [], pinned: [], allowed: [] });
	});

	it('refuses a team by hand that does not fit instead of dropping a dog', () => {
		const [a, b, c] = [dogOf('C'), dogOf('U'), dogOf('UR')];
		const cards = owning(a, b, c);
		const full = expect.objectContaining({ status: 409, message: 'Trại không đủ chỗ.' });
		const pinned = farm({ autoFill: false, pinned: [a], dogs: [a] });
		expect(() => setLayout(cards, pinned, { dogs: [b, c] }, NOW)).toThrow(full);
		expect(setLayout(cards, pinned, { dogs: [b] }, NOW).dogs).toEqual([a, b]);
		const team = farm({ autoFill: false, dogs: [a, c] });
		expect(() => setLayout(cards, team, { pinned: [b] }, NOW)).toThrow(full);
		expect(setLayout(cards, team, { pinned: [b], dogs: [c] }, NOW).dogs).toEqual([b, c]);
		expect(setLayout(cards, team, { pinned: [b], autoFill: true }, NOW).dogs).toEqual([b, c]);
	});

	it('leaves a team arranged by hand alone but never over the slots', () => {
		const mine = [dogOf('C'), dogOf('U'), dogOf('R')];
		const cards = owning(...mine);
		const f = setLayout(cards, farm(), { dogs: [mine[0]] }, NOW);
		expect(f).toMatchObject({ autoFill: false, dogs: [mine[0]] });
		expect(relayout(cards, f, NOW).dogs).toEqual([mine[0]]);
		expect(setLayout(cards, f, { pinned: [mine[1]] }, NOW).dogs).toEqual([mine[1], mine[0]]);
		expect(relayout(cards, { ...f, dogs: mine }, NOW).dogs).toHaveLength(2);
	});

	it('gives each dog one job, the newest one', () => {
		const [a, b] = [dogOf('C'), dogOf('U')];
		const cards = owning(a, b);
		const f = setLayout(cards, farm({ level: 12 }), { pinned: [a] }, NOW);
		const guarding = setLayout(cards, f, { guards: [a] }, NOW);
		expect(guarding).toMatchObject({ guards: [a], pinned: [], dogs: [b] });
		const sniffing = setLayout(cards, guarding, { sniffer: a }, NOW);
		expect(sniffing).toMatchObject({ guards: [], sniffer: a, dogs: [b] });
		expect(setLayout(cards, sniffing, { sniffer: undefined }, NOW).sniffer).toBe(a);
		const home = setLayout(cards, sniffing, { home: [a, b] }, NOW);
		expect(home).toMatchObject({ sniffer: null, home: [a, b], dogs: [] });
		expect(setLayout(cards, home, { sniffer: null, home: [] }, NOW).dogs).toEqual([b, a]);
	});

	it('refuses layouts that break the rules', () => {
		const mine = [dogOf('C'), dogOf('U'), dogOf('R')];
		const cards = owning(...mine, foodOf('C'));
		const attempt =
			(change: Parameters<typeof setLayout>[2], level = 1) =>
			() =>
				setLayout(cards, farm({ level }), change, NOW);
		expect(attempt({ dogs: mine })).toThrow();
		expect(attempt({ pinned: mine })).toThrow();
		expect(attempt({ dogs: [dogOf('UR')] })).toThrow();
		expect(attempt({ dogs: [foodOf('C')] })).toThrow();
		expect(attempt({ dogs: ['cun-tuong-lai:foil'] })).toThrow();
		expect(attempt({ dogs: [mine[0], mine[0]] })).toThrow();
		expect(attempt({ guards: [mine[0]] }, UNLOCK.guard - 1)).toThrow();
		expect(attempt({ guards: mine.slice(0, 2) }, UNLOCK.guard2 - 1)).toThrow();
		expect(attempt({ guards: mine.slice(0, 2) }, UNLOCK.guard2)).not.toThrow();
		expect(attempt({ sniffer: mine[0] }, UNLOCK.sniffer - 1)).toThrow();
		expect(attempt({ guards: [mine[0]], home: [mine[0]] }, 5)).toThrow();
	});

	it('suggests the best swap only when arranging by hand', () => {
		const [common, uncommon, rare] = [dogOf('C'), dogOf('U'), dogOf('R')];
		const cards = owning(common, uncommon, rare);
		const f = farm({ autoFill: false, dogs: [common, uncommon] });
		expect(suggestion(cards, f)).toEqual({ out: common, in: rare, gain: 13_000 });
		expect(suggestion(cards, { ...f, pinned: [common] })).toEqual({ out: uncommon, in: rare, gain: 8000 });
		expect(suggestion(cards, { ...f, dogs: [rare] })).toEqual({ out: null, in: uncommon, gain: 15_000 });
		expect(suggestion(cards, { ...f, dogs: [rare, uncommon] })).toBeNull();
		expect(suggestion(cards, { ...f, home: [rare] })).toBeNull();
		expect(suggestion(cards, { ...f, autoFill: true })).toBeNull();
	});
});

describe('achievement rewards', () => {
	const levelsOf = (count: number) => ACHIEVEMENTS.filter(({ levels }) => levels.length === count);
	const badge = (id: string, level: number): Badge => {
		const achievement = ACHIEVEMENTS.find((item) => item.id === id)!;
		return badgeOf(achievement, level ? achievement.levels[level - 1] : 0);
	};
	const five = levelsOf(5)[0].id;

	it('pays each level once with the box of its tier', () => {
		const f = farm({ level: 20 });
		const { farm: after, claimed } = claimBadges(f, [badge(five, 5)], '2026-12-28');
		expect(claimed.map(({ level, bones, box }) => [level, bones, box])).toEqual([
			[1, 10_000, 'plain'],
			[2, 10_000, 'plain'],
			[3, 10_000, 'good'],
			[4, 10_000, 'good'],
			[5, 10_000, 'great']
		]);
		expect(after).toMatchObject({
			bones: 50_000,
			boxes: { plain: 2, good: 2, great: 1 },
			claimed: { [five]: 5 },
			made: { badge: 50_000 }
		});
		expect(claimBadges(after, [badge(five, 5)], '2026-12-29').claimed).toEqual([]);
	});

	it('stops at five a day and goes on the next day', () => {
		const badges = levelsOf(5)
			.slice(0, 3)
			.map(({ id }) => badge(id, 3));
		const first = claimBadges(farm({ level: 20 }), badges, '2026-12-28');
		expect(first.claimed).toHaveLength(5);
		expect(claimBadges(first.farm, badges, '2026-12-28').claimed).toEqual([]);
		expect(claimBadges(first.farm, badges, '2026-12-27').claimed).toEqual([]);
		expect(claimBadges(first.farm, badges, '2026-12-29').claimed).toHaveLength(4);
	});

	it('never pays again after a level is lost and won back', () => {
		const first = claimBadges(farm({ level: 20 }), [badge(five, 3)], '2026-12-28').farm;
		const lower = claimBadges(first, [badge(five, 1)], '2026-12-29');
		expect(lower.claimed).toEqual([]);
		expect(claimBadges(lower.farm, [badge(five, 3)], '2026-12-30').claimed).toEqual([]);
	});

	it('leaves a level for later when the wallet has no room, so nothing is lost', () => {
		const { farm: after, claimed } = claimBadges(farm({ bones: 86_355_000 }), [badge(five, 5)], '2026-12-28');
		expect(claimed).toHaveLength(4);
		expect(after.bones).toBe(86_395_000);
		expect(after.burnt.overflow).toBeUndefined();
	});
});

describe('shop and style', () => {
	it('stocks three different items, a fourth rare one from level 50, never epic or clover', () => {
		const random = seeded(11);
		const seen = new Set<string>();
		for (let i = 0; i < 3000; i++) {
			const small = stock(49, random);
			const big = stock(50, random);
			expect(new Set(small).size).toBe(3);
			expect(new Set(big).size).toBe(4);
			expect(RARE_ITEMS).toContain(big[3]);
			[...small, ...big].forEach((item) => seen.add(item));
		}
		expect(seen.has('clover')).toBe(false);
		expect(EPIC_ITEMS.some((item) => seen.has(item))).toBe(false);
		expect(seen.size).toBe(COMMON_ITEMS.length + ODD_ITEMS.length - 1 + RARE_ITEMS.length);
		for (const u of [0, 1 - 2 ** -53]) expect(new Set(stock(67, () => u)).size).toBe(4);
	});

	it('prices items by tier and does not sell epic ones', () => {
		expect([itemPrice(1, 'banana'), itemPrice(1, 'lock'), itemPrice(1, 'gps')]).toEqual([2000, 4000, 8000]);
		expect(() => itemPrice(1, 'fortune')).toThrow();
	});

	it('keeps style prices in the agreed range and opens walls by temple goals', () => {
		for (const { days } of [...HATS, ...COLLARS]) {
			expect(days).toBeGreaterThanOrEqual(0.3);
			expect(days).toBeLessThanOrEqual(2);
		}
		for (const { days } of DYES) {
			expect(days).toBeGreaterThanOrEqual(1);
			expect(days).toBeLessThanOrEqual(3);
		}
		for (const list of [HATS, COLLARS, DYES, WALLS]) {
			expect(new Set(list.map(({ id }) => id)).size).toBe(list.length);
		}
		expect(stylePrice(1, { days: 0.3 })).toBe(6000);
		expect(TEMPLE_GOALS).toEqual([5e6, 15e6, 40e6, 100e6, 250e6]);
		expect(WALLS).toHaveLength(TEMPLE_GOALS.length);
		expect(openWalls(14_999_999)).toEqual(WALLS.slice(0, 1));
		expect(openWalls(250e6)).toEqual(WALLS);
	});
});
