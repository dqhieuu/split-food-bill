import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	FIRST_CHECK_IN_BONUS,
	STREAK_REWARDS,
	checkIn,
	emptyGachaState,
	parseGachaState,
	streakOn,
	type GachaState
} from '../../src/lib/domain/check-in';
import {
	CARDS,
	FINISHES,
	RANKS,
	RATES,
	cardRate,
	collectionProgress,
	pull,
	printingRate,
	bestFinish
} from '../../src/lib/domain/gacha';

const day = (offset: number) => new Date(Date.UTC(2026, 11, 28 + offset)).toISOString().slice(0, 10);
const checkedIn = (offsets: number[]): GachaState => ({ ...emptyGachaState(), checkIns: offsets.map(day) });
const withRolls = (rolls: number): GachaState => ({ ...emptyGachaState(), rolls });
/** Deterministic uniform numbers (mulberry32). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

describe('daily check-in', () => {
	it('pays the welcome bonus once and refuses a second check-in on the same day', () => {
		const first = checkIn(emptyGachaState(), day(0));
		expect(first?.reward).toBe(STREAK_REWARDS[0] + FIRST_CHECK_IN_BONUS);
		expect(first?.state.rolls).toBe(first?.reward);
		expect(checkIn(first!.state, day(0))).toBeNull();
		expect(checkIn(first!.state, day(1))?.reward).toBe(STREAK_REWARDS[1]);
	});

	it('refuses days before the last check-in, so turning the clock back earns nothing', () => {
		expect(checkIn(checkedIn([5]), day(4))).toBeNull();
	});

	it('counts consecutive days across the new year and keeps a streak alive until the day is over', () => {
		const state = checkedIn([0, 1, 2, 3, 4]);
		expect(state.checkIns.at(-1)).toBe('2027-01-01');
		expect(streakOn(state.checkIns, day(4))).toBe(5);
		expect(streakOn(state.checkIns, day(5))).toBe(5);
		expect(streakOn(state.checkIns, day(6))).toBe(0);
		expect(streakOn(checkedIn([0, 2, 3]).checkIns, day(3))).toBe(2);
	});

	it('repeats the seven-day reward cycle and restarts it after a missed day', () => {
		let state = checkedIn([0]);
		const rewards = [];
		for (let i = 1; i <= 7; i++) {
			const next = checkIn(state, day(i))!;
			rewards.push(next.reward);
			state = next.state;
		}
		expect(rewards).toEqual([...STREAK_REWARDS.slice(1), STREAK_REWARDS[0]]);
		expect(checkIn(state, day(9))?.reward).toBe(STREAK_REWARDS[0]);
	});

	it('does not change the state it was given', () => {
		const state = Object.freeze(emptyGachaState());
		Object.freeze(state.checkIns);
		expect(() => checkIn(state, day(0))).not.toThrow();
		expect(state.checkIns).toEqual([]);
	});
});

describe('saved state', () => {
	it('round-trips through JSON', () => {
		const state = pull(checkIn(emptyGachaState(), day(0))!.state, 3, seeded(1), day(0)).state;
		expect(parseGachaState(JSON.stringify(state))).toEqual(state);
	});

	it.each([null, '', '{', '[]', '{"version":2}', '{"version":99,"checkIns":[],"rolls":5}'])(
		'rejects unreadable data %s',
		(raw) => expect(parseGachaState(raw)).toBeNull()
	);

	it('drops malformed entries instead of trusting them', () => {
		const parsed = parseGachaState(
			JSON.stringify({
				...emptyGachaState(),
				checkIns: [day(1), 'hôm qua', day(0), day(1)],
				rolls: -4,
				cards: {
					corgi: { first: day(0), copies: { plain: 2, foil: 0, gold: 9, prism: 'x' } },
					pug: { first: day(0), copies: { plain: 0 } },
					husky: null
				}
			})
		);
		expect(parsed).toEqual({
			...emptyGachaState(),
			checkIns: [day(0), day(1)],
			cards: { corgi: { first: day(0), copies: { plain: 2 } } }
		});
	});

	it('keeps cards saved before printings existed, as plain ones', () => {
		const old = { version: 1, checkIns: [day(0)], rolls: 3, totalRolls: 7, pity: { sr: 9 } };
		const parsed = parseGachaState(JSON.stringify({ ...old, cards: { corgi: { count: 3, first: day(0) } } }));
		expect(parsed).toEqual({
			version: 2,
			checkIns: [day(0)],
			rolls: 3,
			totalRolls: 7,
			cards: { corgi: { first: day(0), copies: { plain: 3 } } }
		});
	});
});

describe('card catalogue', () => {
	it('has 100 unique cards, 70 dogs and 30 foods, in six ranks that get smaller as they get rarer', () => {
		expect(CARDS).toHaveLength(100);
		expect(new Set(CARDS.map((card) => card.id)).size).toBe(100);
		expect(new Set(CARDS.map((card) => card.name)).size).toBe(100);
		expect(CARDS.filter((card) => card.kind === 'dog')).toHaveLength(70);
		const sizes = RANKS.map((rank) => CARDS.filter((card) => card.rank === rank.id).length);
		expect(sizes).toEqual([28, 24, 20, 14, 9, 5]);
	});

	it('ships a small picture for every card in both printings and a background, frame and emblem for every rank', () => {
		const files = [
			...CARDS.flatMap(({ id }) => [id, `${id}-color`]),
			...RANKS.flatMap(({ id }) => ['bg', 'frame', 'emblem'].map((layer) => `${layer}-${id.toLowerCase()}`)),
			'back',
			'kind-dog',
			'kind-food',
			'glitter-1',
			'glitter-2'
		];
		const missing = files.filter((name) => !existsSync(`static/gacha/${name}.webp`));
		expect(missing).toEqual([]);
		expect(files.filter((name) => statSync(`static/gacha/${name}.webp`).size > 60_000)).toEqual([]);
	});
});

describe('rates', () => {
	const total = (rates: number[]) => rates.reduce((sum, rate) => sum + rate, 0);

	it('add up to 100% by rank, by printing and card by card', () => {
		expect(total(Object.values(RATES))).toBeCloseTo(100, 10);
		expect(total(FINISHES.map(({ rate }) => rate))).toBeCloseTo(100, 10);
		expect(total(CARDS.map(cardRate))).toBeCloseTo(100, 10);
		expect(total(CARDS.flatMap((card) => FINISHES.map(({ id }) => printingRate(card, id))))).toBeCloseTo(
			100,
			10
		);
	});

	it('make every foil card rarer than any plain Ultra Rare', () => {
		const plainUltra = printingRate({ rank: 'UR' }, 'plain');
		for (const { id } of RANKS)
			for (const finish of ['foil', 'prism'] as const)
				expect(printingRate({ rank: id }, finish)).toBeLessThan(plainUltra);
	});

	it('are what pulling really gives, with no memory between rolls', () => {
		const n = 40_000;
		const { results } = pull(withRolls(n), n, seeded(42), day(0));
		const share = (match: (result: (typeof results)[number]) => boolean) =>
			(results.filter(match).length / n) * 100;
		for (const { id } of RANKS)
			expect(Math.abs(share(({ card }) => card.rank === id) - RATES[id])).toBeLessThan(0.8);
		for (const { id, rate } of FINISHES)
			expect(Math.abs(share(({ finish }) => finish === id) - rate)).toBeLessThan(0.8);
	});

	it('guarantee nothing: a long unlucky run stays Common and plain', () => {
		const { results } = pull(withRolls(500), 500, () => 0, day(0));
		expect(results.every(({ card, finish }) => card.rank === 'C' && finish === 'plain')).toBe(true);
	});
});

describe('pulling cards', () => {
	it('spends rolls and counts each printing on its own', () => {
		const card = CARDS.find(({ rank }) => rank === 'C')!;
		const values = [0, 0, 0, 0, 0, 0.95, 0, 0, 0];
		const { state, results } = pull(withRolls(5), 3, () => values.shift()!, day(2));
		expect(results.map(({ finish, isNew }) => [finish, isNew])).toEqual([
			['plain', true],
			['foil', true],
			['plain', false]
		]);
		expect(state).toMatchObject({ rolls: 2, totalRolls: 3 });
		expect(state.cards).toEqual({ [card.id]: { first: day(2), copies: { plain: 2, foil: 1 } } });
		expect(bestFinish(state.cards[card.id])).toBe('foil');
		expect(collectionProgress(state)).toEqual({ owned: 1, total: 100, printings: 2, foils: 1 });
	});

	it.each([0, -1, 1.5, 6])('refuses to pull %s cards with five rolls', (count) => {
		expect(() => pull(withRolls(5), count, () => 0, day(0))).toThrow();
	});
});
