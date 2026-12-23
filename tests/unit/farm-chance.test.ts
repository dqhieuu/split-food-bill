import { describe, expect, it, vi } from 'vitest';
import { FINISH_IDS } from '../../src/lib/domain/check-in';
import { RANKS, cardsOfRank, type RankId } from '../../src/lib/domain/gacha';
import {
	openBox,
	boxOdds,
	boxesReady,
	itemOdds,
	luckOf,
	nextKind,
	startClock,
	startClover,
	startFortune,
	startMagnet
} from '../../src/lib/domain/farm/boxes';
import { keyOf, parseKey } from '../../src/lib/domain/farm/cards';
import { combine, h, percents, secure, walk } from '../../src/lib/domain/farm/chance';
import {
	FINISH_FACTOR,
	HOUR_MS,
	MAX_POT_CARDS,
	RANK_INCOME,
	SELL_DAYS,
	plusBonus
} from '../../src/lib/domain/farm/config';
import { ITEMS, ITEM_LIMIT, addItem, merge, takeItem } from '../../src/lib/domain/farm/items';
import { newFarm } from '../../src/lib/domain/farm/layout';
import { boil, lowHeat, lowNeed, potBonus, potOdds, reachIn, startPot } from '../../src/lib/domain/farm/pot';
import {
	bullyFactor,
	canRob,
	gateOf,
	guardPoints,
	playRaid,
	raidChance,
	rarityFactor
} from '../../src/lib/domain/farm/raid';
import {
	BAR,
	FODDER,
	PAYS_UP_TO,
	barFill,
	fodderPoints,
	medalGoal,
	medalRank,
	plusIncome,
	plusRanking,
	reachChance,
	smash,
	smashOdds
} from '../../src/lib/domain/farm/smash';
import { swapChance, swapProblem } from '../../src/lib/domain/farm/swap';
import {
	COMMON_ITEMS,
	EPIC_ITEMS,
	ODD_ITEMS,
	RARE_ITEMS,
	type CardKey,
	type FarmState,
	type ItemId,
	type PotCard
} from '../../src/lib/domain/farm/types';

// Long random runs, on machines that may be busy with other tests.
vi.setConfig({ testTimeout: 30_000 });

const NOW = Date.parse('2026-12-23T05:00:00Z');
const farm = (change: Partial<FarmState> = {}): FarmState => ({ ...newFarm('an', NOW), ...change });
const sum = (row: number[]) => row.reduce((a, b) => a + b, 0);
const row = (odds: Record<string, number>) => Object.values(odds);
const ALMOST_ONE = 1 - 2 ** -53;
const card = (rank: RankId, kind: 'dog' | 'food' = 'dog') =>
	cardsOfRank(rank).find((option) => option.kind === kind)!.id;
const key = (rank: RankId, finish: PotCard['finish'] = 'plain'): CardKey => keyOf(card(rank), finish);
const value = (cardId: string, finish: PotCard['finish']) => {
	const { rank } = parseKey(keyOf(cardId, finish))!.card;
	return RANK_INCOME[rank] * SELL_DAYS[rank] * FINISH_FACTOR[finish];
};
/** Deterministic uniform numbers (mulberry32). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const from = (...numbers: number[]) => {
	let next = 0;
	return () => numbers[next++ % numbers.length];
};

describe('one number walked through ranges', () => {
	it('gives every range its own share and closes the last one at 1', () => {
		const odds = { a: 0.2, b: 0.3, c: 0.5 };
		expect([0, 0.19, 0.2, 0.49, 0.5, ALMOST_ONE].map((u) => walk(odds, u))).toEqual([...'aabbcc']);
	});

	it('never lands on an outcome that cannot happen, however the sums round', () => {
		expect(walk({ a: 0.1, b: 0.7, c: 0.2 - 1e-12, d: 0 }, ALMOST_ONE)).toBe('c');
		expect(walk({ a: 0, b: 1 }, 0)).toBe('b');
		for (let n = 1; n < 400; n++) {
			const { outcome } = smash(n, { keepCharm: true, lifeCharm: true }, ALMOST_ONE);
			expect(['up', 'keep']).toContain(outcome);
		}
	});

	it('turns points into odds and joins them without ever leaving -50 to 50', () => {
		expect(h(0)).toBe(1);
		expect(h(10) / (1 + h(10))).toBeCloseTo(0.6, 12);
		expect(h(-15) / (1 + h(-15))).toBeCloseTo(0.35, 12);
		expect(h(combine(20, 14))).toBeCloseTo(h(20) * h(14), 12);
		expect(combine(30, 30, 30)).toBeLessThan(50);
		expect(combine()).toBe(0);
	});

	it('prints percentages that add up to exactly 100', () => {
		const cells = percents([1 / 3, 1 / 3, 1 / 3]);
		expect(cells).toEqual(['33,34%', '33,33%', '33,33%']);
		for (let n = 1; n < 300; n++) {
			const total = sum(
				percents(row(smashOdds(n))).map((text) => Math.round(+text.slice(0, -1).replace(',', '.') * 100))
			);
			expect(total).toBe(10_000);
		}
	});

	it('never prints 0% for what can happen or 100% for what can fail', () => {
		expect(percents([0.999999, 0.000001, 0])).toEqual(['99,99%', '0,01%', '0,00%']);
		expect(percents([0.3333, 0.66669, 0.000005, 0.000005])).toEqual(['33,33%', '66,65%', '0,01%', '0,01%']);
		expect(percents([1, 0])).toEqual(['100,00%', '0,00%']);
		const [up, , , broken] = percents(row(smashOdds(2, { power: 3 })));
		expect([up, broken]).toEqual(['97,30%', '0,01%']);
	});

	it('draws secure numbers in [0, 1)', () => {
		const draws = Array.from({ length: 2000 }, secure);
		expect(draws.every((u) => u >= 0 && u < 1)).toBe(true);
		expect(Math.abs(sum(draws) / 2000 - 0.5)).toBeLessThan(0.04);
	});
});

describe('smashing', () => {
	it('matches the table in the design', () => {
		const table: [number, string[]][] = [
			[1, ['100,00%', '0,00%', '0,00%', '0,00%']],
			[2, ['70,00%', '28,84%', '1,15%', '0,01%']],
			[5, ['43,68%', '45,82%', '9,88%', '0,62%']],
			[10, ['30,58%', '45,60%', '20,13%', '3,69%']],
			[100, ['9,35%', '16,93%', '29,89%', '43,83%']],
			[1000, ['2,86%', '3,94%', '15,67%', '77,53%']],
			[1e6, ['0,08%', '0,15%', '2,46%', '97,31%']]
		];
		for (const [level, cells] of table) expect(percents(row(smashOdds(level)))).toEqual(cells);
	});

	it('adds to 1 at every level, always harder and always more fragile', () => {
		let error = 0;
		let before = smashOdds(1);
		for (const level of [...Array.from({ length: 100_000 }, (_, i) => i + 1), 1e6, 1e9, 1e15]) {
			const odds = smashOdds(level);
			error = Math.max(error, Math.abs(odds.up + odds.keep + odds.drop + odds.break - 1));
			if (Math.min(odds.up, odds.keep, odds.drop, odds.break) < 0 || odds.up > 1) error = 1;
			if (level > 1 && (odds.up >= before.up || odds.break <= before.break)) error = 1;
			before = odds;
		}
		expect(error).toBeLessThan(1e-12);
	});

	it('only moves probability with charms, spice and a half full bar', () => {
		for (const level of [1, 2, 7, 40, 5000]) {
			const plain = smashOdds(level);
			for (const fill of [0, 0.3, 1])
				for (const power of [1, 1.2, 3])
					for (const keepCharm of [false, true])
						for (const lifeCharm of [false, true])
							expect(sum(row(smashOdds(level, { fill, power, keepCharm, lifeCharm })))).toBeCloseTo(1, 12);
			const charmed = smashOdds(level, { keepCharm: true, lifeCharm: true });
			expect(charmed.up).toBe(plain.up);
			expect(charmed.keep).toBeCloseTo(plain.keep + plain.drop + plain.break, 12);
			expect([charmed.drop, charmed.break]).toEqual([0, 0]);
		}
		const plain = smashOdds(5);
		const half = smashOdds(5, { fill: 0.5, power: 3 });
		expect(half.up).toBeCloseTo(1 - (1 - plain.up / 2) ** 3, 12);
		expect(half.break / half.keep).toBeCloseTo(plain.break / plain.keep, 12);
		expect(smashOdds(9, { fill: 0 }).up).toBe(0);
	});

	it('moves a dog one step at a time and never below +0', () => {
		expect(smash(4, {}, 0)).toEqual({ outcome: 'up', to: 5 });
		expect(smash(4, {}, 0.5)).toEqual({ outcome: 'keep', to: 4 });
		expect(smash(4, {}, 0.95)).toEqual({ outcome: 'drop', to: 3 });
		expect(smash(4, {}, ALMOST_ONE)).toEqual({ outcome: 'break', to: 0 });
		expect(smash(0, {}, ALMOST_ONE)).toEqual({ outcome: 'up', to: 1 });
		expect(smash(0, { fill: 0.1 }, ALMOST_ONE)).toEqual({ outcome: 'keep', to: 0 });
	});

	it('knows the exact chance of reaching a level, and random play agrees', () => {
		const table = [3, 5, 7, 8, 10, 12, 15, 20].map((target) => (100 * reachChance(target)).toFixed(2));
		expect(table).toEqual(['99.85', '97.75', '89.63', '82.05', '59.88', '34.36', '8.88', '0.26']);
		const random = seeded(7);
		const tries = 40_000;
		let reached = 0;
		for (let i = 0; i < tries; i++) {
			let plus = 0;
			for (let alive = true; alive && plus < 10;) {
				const { outcome, to } = smash(plus, {}, random());
				alive = outcome !== 'break';
				plus = to;
			}
			if (plus === 10) reached++;
		}
		const exact = reachChance(10);
		expect(Math.abs(reached / tries - exact)).toBeLessThan(4 * Math.sqrt((exact * (1 - exact)) / tries));
	});

	it('gives the endless medal a new step at every doubling', () => {
		expect([0, 1, 2, 3, 4, 7, 8, 16, 31, 32].map(medalRank)).toEqual([0, 0, 1, 1, 2, 2, 3, 4, 4, 5]);
		expect([0, 1, 2, 3, 4].map(medalGoal)).toEqual([2, 4, 8, 16, 32]);
		for (let rank = 1; rank <= 40; rank++) {
			expect([medalRank(2 ** rank - 1), medalRank(2 ** rank)]).toEqual([rank - 1, rank]);
			expect(medalGoal(medalRank(2 ** rank))).toBe(2 ** (rank + 1));
		}
	});

	it('ranks everyone by best plus level, and equals share a place', () => {
		const people = [
			{ uid: 'an', best: 4 },
			{ uid: 'binh', best: 9 },
			{ uid: 'chi', best: 4 },
			{ uid: 'dung', best: 0 }
		];
		expect(plusRanking(people).map(({ uid, place }) => [uid, place])).toEqual([
			['binh', 1],
			['an', 2],
			['chi', 2],
			['dung', 4]
		]);
		expect(plusRanking([])).toEqual([]);
	});

	it('counts fodder by rank and printing', () => {
		expect(FODDER).toEqual({ C: 1, U: 2, R: 5, SR: 10, SSR: 28, UR: 90 });
		expect(BAR).toEqual({ C: 3, U: 5, R: 8, SR: 14, SSR: 25, UR: 45 });
		expect(
			fodderPoints([
				{ key: key('C'), count: 3 },
				{ key: key('R', 'prism'), count: 2 }
			])
		).toBe(28);
		expect(() => fodderPoints([{ key: 'ghost:plain', count: 1 }])).toThrow();
		expect(barFill(key('C'), 1.5)).toBe(0.5);
		expect(barFill(key('C'), 99)).toBe(1);
		expect(plusIncome(5)).toBeCloseTo(0.2585, 4);
	});

	it('knows where smashing stops paying off, as the design says', () => {
		const gain = (level: number) => {
			const { up, keep, drop } = smashOdds(level);
			const worth = (plus: number) => 1 + plusBonus(plus);
			return up * worth(level) + keep * worth(level - 1) + drop * worth(level - 2) - worth(level - 1);
		};
		expect(PAYS_UP_TO).toBe(5);
		for (let level = 2; level < 200; level++) expect(gain(level) > 0, `+${level}`).toBe(level <= PAYS_UP_TO);
	});
});

describe('the pot', () => {
	const states = RANKS.flatMap(({ id }) => FINISH_IDS.map((finish) => ({ cardId: card(id), finish })));
	const sizes = [1, 2, 10, 30, 100, 1e3, 1e6, 1e12, Infinity];

	it('matches the table in the design for a pot of 30', () => {
		const cells = (rank: RankId, finish: PotCard['finish']) =>
			percents(row(potOdds({ cardId: card(rank), finish }, 30)));
		expect(cells('C', 'plain')).toEqual(['21,86%', '10,89%', '3,75%', '0,00%', '63,50%']);
		expect(cells('SR', 'foil')).toEqual(['14,71%', '8,59%', '1,68%', '0,00%', '75,02%']);
		expect(cells('SSR', 'prism')).toEqual(['15,25%', '0,00%', '0,00%', '0,00%', '84,75%']);
		expect(cells('UR', 'plain')).toEqual(['0,00%', '14,63%', '0,00%', '0,00%', '85,37%']);
		expect(cells('UR', 'prism')).toEqual(['0,00%', '0,00%', '0,00%', '100,00%', '0,00%']);
	});

	it('adds to 1 in all 24 states and never returns more than was put in, however long it boils', () => {
		for (const size of sizes) {
			const worth = new Map<string, number>();
			const at = (rank: number, finish: number) => states[rank * 4 + finish];
			let best = 0;
			for (const state of states)
				worth.set(keyOf(state.cardId, state.finish), value(state.cardId, state.finish));
			for (let boils = 0; boils < 8; boils++) {
				const before = new Map(worth);
				states.forEach((state, index) => {
					const [rank, finish] = [index >> 2, index & 3];
					const odds = potOdds(state, size);
					expect(sum(row(odds))).toBeCloseTo(1, 12);
					expect(row(odds).every((chance) => chance >= 0 && chance <= 1)).toBe(true);
					const back = (to: PotCard | undefined) => (to ? before.get(keyOf(to.cardId, to.finish))! : 0);
					const next =
						(odds.rank && odds.rank * back(at(rank + 1, finish))) +
						(odds.finish && odds.finish * back(at(rank, finish + 1))) +
						(odds.both && odds.both * back(at(rank + 1, finish + 1))) +
						odds.stay * back(state);
					worth.set(keyOf(state.cardId, state.finish), next);
					if (index < 23) best = Math.max(best, next / value(state.cardId, state.finish));
				});
			}
			expect(best).toBeLessThan(1);
		}
	});

	it('likes every extra card a little and never reaches the full bonus', () => {
		for (let size = 1; size < 5000; size++) {
			expect(potBonus(size + 1)).toBeGreaterThan(potBonus(size));
			expect(potBonus(size + 1)).toBeLessThan(1);
		}
	});

	it('knows the exact chance of a goal, and random boiling agrees', () => {
		const plain = { cardId: card('C'), finish: 'plain' } as const;
		const chance = (goal: (rank: number, finish: number) => boolean) => reachIn(plain, 30, goal);
		const percent = (of: number) => (100 * of).toFixed(2);
		expect(percent(chance((rank) => rank >= 3))).toBe('6.58');
		expect(percent(chance((rank) => rank >= 4))).toBe('1.32');
		expect(percent(chance((_, finish) => finish >= 2))).toBe('18.49');
		expect(percent(1 - (1 - chance((_, finish) => finish >= 4)) ** 30)).toBe('9.76');
		const random = seeded(3);
		let reached = 0;
		const runs = 1500;
		for (let i = 0; i < runs; i++) {
			let pot = boil(startPot(Array(30).fill(plain)), [...Array(30).keys()], random).pot;
			while (pot) {
				const rare = (cardId: string) => parseKey(keyOf(cardId, 'plain'))!.card.rank;
				const keep = pot.cards.flatMap(({ cardId }, index) => (/^[CU]$/.test(rare(cardId)) ? [index] : []));
				const next = boil(pot, keep, random);
				reached += next.taken.length;
				pot = next.pot;
			}
		}
		const exact = chance((rank) => rank >= 3);
		const tries = runs * 30;
		expect(Math.abs(reached / tries - exact)).toBeLessThan(4 * Math.sqrt((exact * (1 - exact)) / tries));
	});

	it('changes the card only when its rank rises, and never turns a dog into food', () => {
		const random = seeded(11);
		const cards = Array.from({ length: 4000 }, (_, i): PotCard => {
			const rank = RANKS[i % 6].id;
			return { cardId: card(rank, i % 4 < 2 ? 'dog' : 'food'), finish: FINISH_IDS[i % 4] };
		});
		const { results, pot } = boil(startPot(cards), [...cards.keys()], random);
		expect(results).toHaveLength(4000);
		for (const { before, after } of results) {
			if (after.burnt) {
				expect(after).toEqual({ ...before, burnt: true });
				continue;
			}
			const [was, is] = [before, after].map((c) => parseKey(keyOf(c.cardId, c.finish))!);
			const step =
				RANKS.findIndex(({ id }) => id === is.card.rank) - RANKS.findIndex(({ id }) => id === was.card.rank);
			expect(is.card.kind).toBe(was.card.kind);
			expect([0, 1]).toContain(step);
			if (!step) expect(is.card.id).toBe(was.card.id);
		}
		expect(pot).toMatchObject({ size: 4000, round: 1 });
		expect(pot!.cards).toHaveLength(results.filter(({ after }) => !after.burnt).length);
		expect(pot!.cards.some((c) => 'burnt' in c)).toBe(false);
	});

	it('boils what is kept, hands out the rest, and is gone when nothing is left', () => {
		const pot = startPot([
			{ cardId: card('C'), finish: 'plain' },
			{ cardId: card('U'), finish: 'foil' },
			{ cardId: card('UR'), finish: 'prism' }
		]);
		const all = boil(pot, [], from(0));
		expect(all).toEqual({ pot: null, results: [], taken: pot.cards });
		const one = boil(pot, [0], from(ALMOST_ONE));
		expect(one.pot).toBeNull();
		expect(one.taken).toEqual(pot.cards.slice(1));
		expect(one.results[0].after.burnt).toBe(true);
		expect(boil(pot, [2], from(ALMOST_ONE)).pot).toEqual({ size: 3, round: 1, cards: [pot.cards[2]] });
		for (const keep of [[3], [-1], [0, 0], [0.5]]) expect(() => boil(pot, keep, from(0))).toThrow();
		expect(() => startPot([])).toThrow();
		expect(() => startPot([{ cardId: 'ghost', finish: 'plain' }])).toThrow();
	});

	it('cooks on low heat: whole cards for certain, the rest by chance', () => {
		const need = (rank: RankId, finish: PotCard['finish'], goal: 'rank' | 'finish') =>
			lowNeed({ cardId: card(rank), finish }, goal).toFixed(2);
		expect((['C', 'U', 'R', 'SR', 'SSR'] as const).map((rank) => need(rank, 'plain', 'rank'))).toEqual([
			'4.29',
			'5.36',
			'6.10',
			'6.70',
			'7.20'
		]);
		expect((['plain', 'color', 'foil'] as const).map((finish) => need('C', finish, 'finish'))).toEqual([
			'7.50',
			'9.37',
			'10.68'
		]);
		const plain = key('C');
		expect(lowHeat([{ key: plain, count: 6 }], 'rank', from(0.3999, 0)).made).toHaveLength(2);
		const { made, used } = lowHeat([{ key: plain, count: 6 }], 'rank', from(0.4001, 0));
		expect(used).toBe(6);
		expect(made).toHaveLength(1);
		expect(parseKey(keyOf(made[0].cardId, 'plain'))!.card).toMatchObject({ rank: 'U', kind: 'dog' });
		expect(lowHeat([{ key: plain, count: 15 }], 'finish', from(0.5)).made).toEqual(
			Array(2).fill({ cardId: card('C'), finish: 'color' })
		);
	});

	it('mixes cards on low heat and draws each result by how many copies went in', () => {
		const [one, two] = cardsOfRank('C').filter(({ kind }) => kind === 'dog');
		const dish = card('C', 'food');
		const mix = [
			{ key: keyOf(one.id, 'plain'), count: 2 },
			{ key: keyOf(two.id, 'plain'), count: 1 },
			{ key: keyOf(dish, 'plain'), count: 3 },
			// The same card named twice counts twice.
			{ key: keyOf(one.id, 'plain'), count: 2 }
		];
		// Eight cards at 7.5 each: one for certain and 6.67% of another.
		const drawn = (u: number) => lowHeat(mix, 'finish', from(0.9, u)).made;
		expect(drawn(0.24)).toEqual([{ cardId: one.id, finish: 'color' }]);
		expect(drawn(0.3)).toEqual([{ cardId: two.id, finish: 'color' }]);
		expect(drawn(0.74)).toEqual([{ cardId: dish, finish: 'color' }]);
		expect(drawn(ALMOST_ONE)).toEqual([{ cardId: one.id, finish: 'color' }]);

		const many = mix.map(({ key, count }) => ({ key, count: count * 200 }));
		const random = seeded(5);
		const seen = { dog: 0, food: 0 };
		const before = 1600 / lowNeed({ cardId: one.id, finish: 'plain' }, 'rank');
		for (let i = 0; i < 40; i++) {
			const { made, used } = lowHeat(many, 'rank', random);
			expect(used).toBe(1600);
			expect([Math.floor(before), Math.ceil(before)]).toContain(made.length);
			for (const { cardId, finish } of made) {
				const { card } = parseKey(keyOf(cardId, finish))!;
				expect([card.rank, finish]).toEqual(['U', 'plain']);
				seen[card.kind]++;
			}
		}
		const total = seen.dog + seen.food;
		expect(Math.abs(seen.food / total - 3 / 8)).toBeLessThan(4 * Math.sqrt(((3 / 8) * (5 / 8)) / total));
	});

	it('refuses a low heat it cannot cook', () => {
		const cook = (cards: [CardKey, number][], goal: 'rank' | 'finish' = 'rank') =>
			lowHeat(
				cards.map(([key, count]) => ({ key, count })),
				goal,
				from(0)
			);
		expect(() =>
			cook([
				[key('C'), 3],
				[key('U'), 3]
			])
		).toThrow(/cùng bậc/);
		expect(() =>
			cook([
				[key('C'), 3],
				[key('C', 'foil'), 3]
			])
		).toThrow(/cùng kiểu in/);
		expect(() => cook([[key('UR'), 9]])).toThrow(/cao nhất/);
		expect(() => cook([[key('C', 'prism'), 9]], 'finish')).toThrow(/cao nhất/);
		expect(() => cook([])).toThrow(/trống/);
		for (const count of [0, -1, 1.5]) expect(() => cook([[key('C'), count]])).toThrow();
		expect(cook([[key('C'), MAX_POT_CARDS]]).used).toBe(MAX_POT_CARDS);
		expect(() =>
			cook([
				[key('C'), MAX_POT_CARDS],
				[key('C'), 1]
			])
		).toThrow(/2\.000/);
	});
});

describe('swapping fodder for one dog', () => {
	it('matches the examples in the design', () => {
		const chance = (rank: RankId, count: number) => swapChance(count * FODDER[rank], key('UR'));
		expect(
			[chance('C', 1), chance('R', 10), chance('SSR', 3), chance('SSR', 10)].map((p) => Math.round(1000 * p))
		).toEqual([9, 316, 438, 722]);
		expect(swapChance(0, key('C'))).toBe(0);
		expect(swapChance(1e12, key('C'))).toBeLessThan(1);
	});

	it('wants dogs of the same printing or better', () => {
		expect(swapProblem([{ key: key('C', 'foil'), count: 1 }], key('UR', 'color'))).toBeNull();
		expect(swapProblem([{ key: key('C', 'plain'), count: 1 }], key('UR', 'color'))).toMatch(/kiểu in/);
		expect(swapProblem([{ key: keyOf(card('C', 'food'), 'plain'), count: 1 }], key('UR'))).toMatch(/chó/);
		expect(swapProblem([{ key: key('C'), count: 1 }], keyOf(card('UR', 'food'), 'plain'))).toMatch(/chó/);
		expect(swapProblem([], key('UR'))).not.toBeNull();
	});
});

describe('no furnace makes bones', () => {
	it('returns less than was put in for every swap and every size of low heat', () => {
		let swap = 0;
		let low = 0;
		for (const { id: rank } of RANKS)
			for (const finish of FINISH_IDS)
				for (let count = 1; count <= 60; count++) {
					const paid = count * value(card(rank), finish);
					for (const target of RANKS)
						for (const print of FINISH_IDS.slice(0, FINISH_IDS.indexOf(finish) + 1)) {
							const points = fodderPoints([{ key: key(rank, finish), count }]);
							const chance = swapChance(points, key(target.id, print));
							swap = Math.max(swap, (chance * value(card(target.id), print)) / paid);
						}
					const state = { cardId: card(rank), finish };
					const next = RANKS[RANKS.findIndex(({ id }) => id === rank) + 1];
					const print = FINISH_IDS[FINISH_IDS.indexOf(finish) + 1];
					if (next)
						low = Math.max(low, ((count / lowNeed(state, 'rank')) * value(card(next.id), finish)) / paid);
					if (print)
						low = Math.max(low, ((count / lowNeed(state, 'finish')) * value(card(rank), print)) / paid);
				}
		expect(swap).toBeLessThan(0.88);
		expect(low).toBeLessThan(0.6);
	});
});

describe('items and boxes', () => {
	it('describes all 29 items in the tier their list says', () => {
		const lists = { common: COMMON_ITEMS, odd: ODD_ITEMS, rare: RARE_ITEMS, epic: EPIC_ITEMS };
		expect(Object.keys(ITEMS)).toHaveLength(29);
		expect(new Set(Object.values(ITEMS).map(({ name }) => name)).size).toBe(29);
		for (const [tier, ids] of Object.entries(lists)) for (const id of ids) expect(ITEMS[id].tier).toBe(tier);
	});

	it('keeps five of a kind at most and never goes below zero', () => {
		const three = addItem(farm(), 'lock', 3);
		expect([three.kept, three.farm.items.lock]).toEqual([3, 3]);
		const full = addItem(three.farm, 'lock', 4);
		expect([full.kept, full.farm.items.lock]).toEqual([2, ITEM_LIMIT]);
		expect(takeItem(full.farm, 'lock', 5).items.lock).toBeUndefined();
		expect(() => takeItem(full.farm, 'sack')).toThrow();
	});

	it('merges three of one tier into one of the next', () => {
		const random = seeded(5);
		for (let i = 0; i < 200; i++) {
			expect(ITEMS[merge(['banana', 'banana', 'ball'], random)].tier).toBe('odd');
			expect(ITEMS[merge(['gps', 'mask', 'clock'], random)].tier).toBe('epic');
		}
		const wrong: ItemId[][] = [
			['banana', 'ball'],
			['banana', 'ball', 'lock'],
			['lofi', 'lofi', 'drum']
		];
		for (const items of wrong) expect(() => merge(items, random)).toThrow();
	});

	it('matches the luck table and adds to 1 for every kind of box', () => {
		expect(percents(row(boxOdds(0)))).toEqual(['60,00%', '28,00%', '10,00%', '2,00%']);
		expect(percents(row(boxOdds(50)))).toEqual(['42,29%', '35,04%', '17,98%', '4,69%']);
		expect(percents(row(boxOdds(200)))).toEqual(['35,05%', '37,92%', '21,24%', '5,79%']);
		for (const luck of [0, 1, 20, 100, 1e6])
			for (const kind of ['plain', 'good', 'great'] as const) {
				expect(sum(row(boxOdds(luck, kind)))).toBeCloseTo(1, 12);
				expect(sum(itemOdds(luck, kind).map(([, chance]) => chance))).toBeCloseTo(1, 12);
			}
		expect(percents(row(boxOdds(0, 'good')))).toEqual(['0,00%', '70,00%', '25,00%', '5,00%']);
		expect(boxOdds(80, 'great')).toMatchObject({ common: 0, odd: 0 });
	});

	it('adds luck from the sniffer, the farm and the clover', () => {
		expect(luckOf(farm({ level: 12, sniffer: key('UR') }), NOW)).toBe(30);
		expect(luckOf(farm({ level: 12, sniffer: key('UR'), plus: { [key('UR')]: 1 } }), NOW)).toBeCloseTo(
			33,
			12
		);
		const lucky = farm({ level: 61, luckUntil: NOW + 1, blessedUntil: NOW + 1 });
		expect(luckOf(lucky, NOW)).toBe(90);
		expect(luckOf(lucky, NOW + 1)).toBe(30);
	});

	it('fills one box every 8 hours up to 3, and keeps the rest of the wait when one is opened', () => {
		const start = farm({ boxesAt: NOW });
		const at = (hours: number) => boxesReady(start, NOW + hours * HOUR_MS);
		expect([0, 7.99, 8, 23.9, 24, 900].map(at)).toEqual([0, 0, 1, 2, 3, 3]);
		const one = openBox(start, NOW + 12 * HOUR_MS, seeded(1)).farm;
		expect(boxesReady(one, NOW + 12 * HOUR_MS)).toBe(0);
		expect(boxesReady(one, NOW + 16 * HOUR_MS)).toBe(1);
		const late = openBox(start, NOW + 900 * HOUR_MS, seeded(1)).farm;
		expect(boxesReady(late, NOW + 900 * HOUR_MS)).toBe(2);
		expect(boxesReady(late, NOW + 907 * HOUR_MS)).toBe(2);
		expect(boxesReady(late, NOW + 908 * HOUR_MS)).toBe(3);
		expect(() => openBox(farm({ boxesAt: NOW }), NOW, seeded(1))).toThrow();
	});

	it('fills faster and higher with the magnet, and loses nothing when it starts or ends', () => {
		const pulled = startMagnet(farm({ boxesAt: NOW }), NOW + 4 * HOUR_MS);
		const at = (hours: number) => boxesReady(pulled, NOW + hours * HOUR_MS);
		expect([6.9, 7, 13, 25, 60, 76, 500].map(at)).toEqual([0, 1, 2, 4, 4, 4, 4]);
		const again = startMagnet(pulled, NOW + 60 * HOUR_MS);
		expect(boxesReady(again, NOW + 60 * HOUR_MS)).toBe(4);
		let open = pulled;
		for (let left = 3; left >= 0; left--) {
			open = openBox(open, NOW + 80 * HOUR_MS, seeded(left)).farm;
			expect(boxesReady(open, NOW + 80 * HOUR_MS)).toBe(left);
		}
	});

	it('adds the time of a second magnet, clover or clock to what is left', () => {
		const one = startMagnet(farm({ boxesAt: NOW }), NOW);
		const two = startMagnet(one, NOW + HOUR_MS);
		expect(two.magnetUntil).toBe(NOW + 144 * HOUR_MS);
		const at = (hours: number) => boxesReady(two, NOW + hours * HOUR_MS);
		expect([5, 6, 12, 18, 24, 200].map(at)).toEqual([0, 1, 2, 3, 4, 4]);
		// Six hours a box all the way, across the end of the first magnet.
		let open = two;
		for (let hour = 24; hour <= 144; hour += 6) {
			expect(boxesReady(open, NOW + hour * HOUR_MS)).toBe(4);
			open = openBox(open, NOW + hour * HOUR_MS, seeded(hour)).farm;
		}
		expect(boxesReady(open, NOW + 144 * HOUR_MS)).toBe(3);
		expect(boxesReady(open, NOW + 300 * HOUR_MS)).toBe(3);
		const day = 24 * HOUR_MS;
		expect(startClover(startClover(farm(), NOW), NOW + HOUR_MS).luckUntil).toBe(NOW + 2 * day);
		expect(startClover(farm({ luckUntil: NOW - 1 }), NOW).luckUntil).toBe(NOW + day);
		expect(startClock(startClock(farm(), NOW), NOW + HOUR_MS).clockUntil).toBe(NOW + 6 * day);
	});

	it('fills like a slow count in steps of ten minutes, whatever is used and opened when', () => {
		const random = seeded(23);
		const STEP = HOUR_MS / 6;
		for (let run = 0; run < 60; run++) {
			let state = farm({ boxesAt: NOW });
			let [grown, pull] = [0, 0]; // 144 parts are one box, `pull` is steps of magnet left
			for (let step = 1; step <= 6 * 24 * 14; step++) {
				const now = NOW + step * STEP;
				const [speed, room] = pull > 0 ? [4, 576] : [3, 432];
				if (grown < room) grown = Math.min(room, grown + speed);
				pull = Math.max(0, pull - 1);
				if (random() < 0.002) {
					state = startMagnet(state, now);
					pull += 6 * 72;
				}
				if (grown >= 144 && random() < 0.02) {
					state = openBox(state, now, random).farm;
					grown -= 144;
				}
				if (boxesReady(state, now) !== Math.floor(grown / 144)) expect.fail(`run ${run}, step ${step}`);
			}
		}
	});

	it('opens better kinds as such, and the little god of wealth improves the next three plain ones', () => {
		const great = openBox(farm({ boxesAt: NOW, boxes: { great: 1 } }), NOW, seeded(2));
		expect(great.kind).toBe('great');
		expect(['rare', 'epic']).toContain(ITEMS[great.item].tier);
		expect(great.farm.items[great.item]).toBe(1);
		let blessed = farm({ boxesAt: NOW, boxes: { plain: 4 }, fortune: 3 });
		const kinds = [1, 2, 3, 4].map((seed) => {
			const opened = openBox(blessed, NOW, seeded(seed));
			blessed = opened.farm;
			return opened.kind;
		});
		expect(kinds).toEqual(['good', 'good', 'good', 'plain']);
		expect(startFortune(blessed)).toEqual({ ...blessed, fortune: 3 });
	});

	it('tells the kind of the next box before it is opened', () => {
		// Two that filled with time, then the given ones from the best down; fortune only touches plain ones.
		let state = farm({ boxesAt: NOW - 16 * HOUR_MS, boxes: { plain: 2, good: 1, great: 1 }, fortune: 3 });
		const kinds: string[] = [];
		for (let seed = 1; boxesReady(state, NOW); seed++) {
			const told = nextKind(state, NOW);
			const opened = openBox(state, NOW, seeded(seed));
			expect(opened.kind).toBe(told);
			kinds.push(told);
			state = opened.farm;
		}
		expect(kinds).toEqual(['good', 'good', 'great', 'good', 'good', 'plain']);
		// With none waiting it is the one that is still growing.
		expect(nextKind(state, NOW)).toBe('plain');
		expect(nextKind({ ...state, fortune: 1 }, NOW)).toBe('good');
	});
});

describe('stealing', () => {
	const base = {
		guard: 0,
		traps: [],
		fence: false,
		tools: [],
		key: key('C'),
		plus: 0,
		thiefLevel: 9,
		ownerLevel: 9
	};

	it('matches the examples in the design', () => {
		const example = {
			...base,
			guard: 11,
			traps: ['lock' as const],
			tools: ['sausage' as const, 'sack' as const]
		};
		const percent = (chance: number) => (100 * chance).toFixed(2);
		expect(raidChance(base)).toBe(0.5);
		expect(percent(raidChance(example))).toBe('48.95');
		expect(percent(raidChance({ ...example, key: key('UR') }))).toBe('11.53');
		expect(raidChance({ ...example, thiefLevel: 29 })).toBeCloseTo(raidChance(example) / 4, 12);
		expect(RANKS.map(({ id }) => +rarityFactor(key(id), 0).toFixed(2))).toEqual([
			1, 0.63, 0.48, 0.37, 0.29, 0.24
		]);
		expect([bullyFactor(5, 25), bullyFactor(15, 5)]).toEqual([1, 0.5]);
	});

	it('breaks a lock with the cutter, sends the guard to sleep with lofi, and hides behind the fence', () => {
		const lock = { ...base, traps: ['lock' as const] };
		expect(raidChance({ ...lock, tools: ['cutter'] })).toBeCloseTo(0.6, 12);
		expect(raidChance({ ...base, tools: ['cutter'] })).toBeCloseTo(0.65, 12);
		expect(raidChance({ ...base, guard: 30, tools: ['lofi'] })).toBeCloseTo(0.5, 12);
		expect(raidChance({ ...base, fence: true })).toBeCloseTo(0.3, 12);
		expect(raidChance({ ...base, food: 25 })).toBeCloseTo(0.25, 12);
		expect(raidChance({ ...base, revenge: 30, event: -15 })).toBeCloseTo(
			(h(30) * h(-15)) / (1 + h(30) * h(-15)),
			12
		);
	});

	it('counts only tools as tools and traps as traps', () => {
		expect(raidChance({ ...base, tools: ['banana', 'drum'] })).toBe(0.5);
		expect(raidChance({ ...base, traps: ['sack', 'gps'] })).toBe(0.5);
	});

	it('stays inside 0 and 1 with everything piled up, and every extra trap or tool still counts', () => {
		const worst = {
			...base,
			guard: combine(20, 20),
			traps: ['lock', 'banana'] as ItemId[],
			fence: true,
			food: 25
		};
		const chance = raidChance(worst);
		expect(chance).toBeGreaterThan(0);
		expect(raidChance({ ...worst, traps: ['lock'] })).toBeGreaterThan(chance);
		expect(raidChance({ ...worst, tools: ['sausage'] })).toBeGreaterThan(chance);
		expect(
			raidChance({ ...base, tools: ['sack', 'sack'], revenge: combine(30, 20), event: 15 })
		).toBeLessThan(1);
	});

	it('reads the gate: two guards, dishes, and a drunk gate that nobody passes, lofi or not', () => {
		const owner = farm({
			guards: [key('UR'), key('SR')],
			traps: ['banana'],
			buffs: [
				{ kind: 'guard', value: 8, until: NOW + 1 },
				{ kind: 'guard', value: 25, until: NOW },
				{ kind: 'income', value: 0.4, until: NOW + 1 }
			]
		});
		expect(guardPoints(owner)).toBeCloseTo(combine(20, 14), 12);
		expect(gateOf(owner, NOW)).toEqual({
			guard: guardPoints(owner),
			traps: ['banana'],
			fence: false,
			food: 8
		});
		const fenced = gateOf({ ...owner, fenceUntil: NOW + 1 }, NOW);
		expect([fenced.fence, gateOf({ ...owner, fenceUntil: NOW }, NOW).fence]).toEqual([true, false]);
		const odds = h(-fenced.guard) * h(-10) * h(-20) * h(-8);
		expect(raidChance({ ...base, ...fenced })).toBeCloseTo(odds / (1 + odds), 12);
		const drunk = gateOf({ ...owner, drunkGate: true }, NOW);
		expect(raidChance({ ...base, ...drunk, tools: ['lofi', 'sack'], revenge: 30 })).toBe(0);
	});

	it('plays the event first, then one number decides', () => {
		const quiet = playRaid(base, from(0, 0.49));
		expect(quiet).toMatchObject({ won: true, event: null, before: 0.5, chance: 0.5, cancelled: false });
		expect(playRaid(base, from(0, 0.5)).won).toBe(false);
		const random = seeded(19);
		const seen = new Set<string | null>();
		let won = 0;
		let expected = 0;
		const runs = 40_000;
		for (let i = 0; i < runs; i++) {
			const raid = playRaid(base, random);
			seen.add(raid.event);
			won += +raid.won;
			expected += raid.cancelled ? 0 : raid.chance;
			if (raid.event === 'wrong-house') expect(raid).toMatchObject({ cancelled: true, won: false });
			if (raid.event === 'chicken') expect(raid).toMatchObject({ safe: true, won: false, chance: 0 });
			if (raid.event === 'lost') expect(raid.gift).toBe('shovel');
			if (raid.event === 'mask-slip') expect(raid.unmasked).toBe(true);
		}
		expect(seen.size).toBe(51);
		expect(Math.abs(won - expected) / runs).toBeLessThan(0.01);
		expect(playRaid({ ...base, tools: ['exciter'] }, from(0, 0.99)).safe).toBe(true);
	});

	it('says in Vietnamese why a farm cannot be robbed', () => {
		const thief = farm({ level: 9 });
		const dogs = [key('C'), key('U'), key('R')];
		const owner = farm({ uid: 'binh', level: 9, dogs, seenAt: NOW });
		const why = (t: Partial<FarmState>, o: Partial<FarmState>, revenge = false) =>
			canRob({ ...thief, ...t }, { ...owner, ...o }, NOW, revenge);
		const DAY = 24 * HOUR_MS;
		expect(why({}, {})).toBeNull();
		expect(why({ level: 4 }, {})).toMatch(/cấp 5/);
		expect(why({}, { level: 4 })).toMatch(/cấp 5/);
		expect(why({}, { uid: 'an' })).toMatch(/chính/);
		expect(why({ raids: { date: '2026-12-23', count: 1 } }, {})).toMatch(/Hôm nay/);
		expect(why({ raids: { date: '2026-12-22', count: 1 } }, {})).toBeNull();
		expect(why({}, { seenAt: NOW - 3 * DAY - 1 })).toMatch(/đóng cửa/);
		expect(why({}, { shieldUntil: NOW + 1 })).toMatch(/bảo vệ/);
		expect(why({}, { dogs: dogs.slice(1) })).toMatch(/2 con/);
		expect(why({ robbed: { binh: NOW - 6 * DAY } }, {})).toMatch(/7 ngày/);
		const angry = { robbed: { binh: NOW - DAY }, revenge: { on: 'binh', key: key('SR'), until: NOW + DAY } };
		expect(why(angry, {}, true)).toBeNull();
		expect(why(angry, { shieldUntil: NOW + 1 }, true)).toMatch(/bảo vệ/);
		expect(why({ ...angry, revengeBonus: 30 }, { shieldUntil: NOW + 1 }, true)).toBeNull();
		const warded = { wardUntil: NOW + 1 };
		expect(why({}, warded)).toMatch(/bảo vệ/);
		expect(why({ ...angry, revengeBonus: 30 }, warded, true)).toMatch(/bảo vệ/);
		expect(why({}, { wardUntil: NOW })).toBeNull();
		expect(why({}, {}, true)).toMatch(/trả thù/i);
	});
});
