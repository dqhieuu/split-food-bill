import { describe, expect, it } from 'vitest';
import { STREAK_REWARDS, checkIn, emptyGachaState, nextReward } from '../../src/lib/domain/check-in';
import { CHRISTMAS, CHRISTMAS_CARDS, christmasRolls, isChristmas } from '../../src/lib/domain/christmas';
import { FOODS } from '../../src/lib/domain/farm/food';
import { CARDS, RANKS, RATES, cardRate, poolOn, pull } from '../../src/lib/domain/gacha';
import { localDate } from '../../src/lib/domain/ledger';

const DAYS = { before: '2026-12-23', eve: '2026-12-24', last: '2026-12-25', after: '2026-12-26' };
const pack = CARDS.filter(({ id }) => CHRISTMAS_CARDS.includes(id));
const others = CARDS.filter(({ id }) => !CHRISTMAS_CARDS.includes(id));
const total = (rates: number[]) => rates.reduce((sum, rate) => sum + rate, 0);

/** Repeatable numbers in [0, 1). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

describe('the Christmas event', () => {
	it('runs from midnight on the 24th to midnight on the 26th in Vietnam', () => {
		const on = (time: string) => isChristmas(localDate(new Date(time)));
		expect(on('2026-12-23T23:59:59+07:00')).toBe(false);
		expect(on('2026-12-24T00:00:00+07:00')).toBe(true);
		expect(on('2026-12-25T23:59:59+07:00')).toBe(true);
		expect(on('2026-12-26T00:00:00+07:00')).toBe(false);
	});

	it('has 15 cards: 1 UR, 2 SSR and 3 of every other rank, and every dish can be eaten', () => {
		expect(pack).toHaveLength(15);
		const sizes = RANKS.map(({ id }) => pack.filter(({ rank }) => rank === id).length);
		expect(sizes).toEqual([3, 3, 3, 3, 2, 1]);
		for (const { id, kind } of pack) if (kind === 'food') expect(FOODS[id], id).toBeDefined();
	});

	it.each(Object.values(DAYS))('keeps the rate of every rank on %s', (today) => {
		for (const { id } of RANKS)
			expect(total(CARDS.filter(({ rank }) => rank === id).map((card) => cardRate(card, today)))).toBeCloseTo(
				RATES[id],
				10
			);
	});

	it('doubles the pack within its rank during the event and treats it like any card afterwards', () => {
		for (const card of pack) {
			const other = others.find(({ rank }) => rank === card.rank)!;
			expect(cardRate(card, DAYS.before)).toBe(0);
			expect(cardRate(card, DAYS.eve)).toBeCloseTo(CHRISTMAS.boost * cardRate(other, DAYS.eve), 10);
			expect(cardRate(card, DAYS.last)).toBe(cardRate(card, DAYS.eve));
			expect(cardRate(card, DAYS.after)).toBeCloseTo(cardRate(other, DAYS.after), 10);
		}
		expect(poolOn('UR', DAYS.before)).toHaveLength(5);
		expect(poolOn('UR', DAYS.eve)).toHaveLength(7);
		expect(poolOn('UR', DAYS.after)).toHaveLength(6);
	});

	it('draws what the rates promise on every day', () => {
		const count = 60_000;
		for (const today of Object.values(DAYS)) {
			const { results } = pull({ ...emptyGachaState(), rolls: count }, count, seeded(7), today);
			const drawn = results.filter(({ card }) => CHRISTMAS_CARDS.includes(card.id)).length;
			const promised = total(pack.map((card) => cardRate(card, today)));
			expect(Math.abs((drawn / count) * 100 - promised), today).toBeLessThan(0.7);
			if (today === DAYS.before) expect(drawn).toBe(0);
		}
	});

	it('gives 50 more rolls for the check-in of each day, and none before or after', () => {
		expect(Object.values(DAYS).map(christmasRolls)).toEqual([0, 50, 50, 0]);
		let state = { ...emptyGachaState(), checkIns: ['2026-12-22'] };
		const rewards = [];
		for (const today of Object.values(DAYS)) {
			const promised = nextReward(state, today);
			const done = checkIn(state, today)!;
			expect(done.reward).toBe(promised);
			expect(done.state.rolls - state.rolls).toBe(done.reward);
			expect(checkIn(done.state, today)).toBeNull();
			rewards.push(done.reward);
			state = done.state;
		}
		expect(rewards).toEqual([
			STREAK_REWARDS[1],
			STREAK_REWARDS[2] + 50,
			STREAK_REWARDS[3] + 50,
			STREAK_REWARDS[4]
		]);
	});
});
