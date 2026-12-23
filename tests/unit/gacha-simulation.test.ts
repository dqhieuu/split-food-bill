import { describe, expect, it } from 'vitest';
import { highlightOf } from '../../src/lib/domain/gacha';
import {
	COMBOS,
	GOALS,
	ROLLS_PER_DAY,
	averageRolls,
	chanceOfAll,
	chanceWithin,
	collectionDays,
	exampleOf,
	goalSize,
	pullStats,
	rollsForChance,
	stagedPull
} from '../../src/lib/domain/gacha-simulation';

/** Deterministic uniform numbers (mulberry32). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const goalOf = (id: string) => GOALS.find((entry) => entry.id === id)!.goal;

describe('pull simulator', () => {
	it('puts the chosen rank and printing on exactly one card, which is the highlight', () => {
		for (let seed = 0; seed < 20; seed++) {
			const results = stagedPull(10, { rank: 'UR', finish: 'foil' }, seeded(seed));
			const stars = results.filter(({ card, finish }) => card.rank === 'UR' && finish === 'foil');
			expect(results).toHaveLength(10);
			expect(stars).toHaveLength(1);
			expect(highlightOf(results)).toBe(stars[0]);
		}
	});

	it('honours a single choice and leaves the rest to chance', () => {
		expect(stagedPull(1, { rank: 'SSR' }, seeded(1))[0].card.rank).toBe('SSR');
		expect(stagedPull(1, { finish: 'prism' }, seeded(1))[0].finish).toBe('prism');
		expect(stagedPull(10, {}, seeded(3))).toHaveLength(10);
	});

	it('counts every pull once and lands near the published rates', () => {
		const stats = pullStats(20_000, seeded(5));
		for (const rows of [stats.ranks, stats.finishes]) {
			expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(20_000);
			for (const row of rows) expect(Math.abs(row.actual - row.expected)).toBeLessThan(1.2);
		}
		expect(stats.cards).toBe(115);
	});

	it('estimates the days needed to collect the cards', () => {
		const [half, most] = collectionDays(400, [58, 104], seeded(9));
		expect(half.median).toBeGreaterThanOrEqual(37);
		expect(half.median).toBeLessThanOrEqual(44);
		expect(half.low).toBeLessThanOrEqual(half.median);
		expect(most.median).toBeGreaterThan(half.high);
	});

	it('has an example for each of the 24 pairs, and their rates cover everything', () => {
		expect(COMBOS).toHaveLength(24);
		expect(COMBOS.reduce((sum, { rate }) => sum + rate, 0)).toBeCloseTo(100, 10);
		for (const combo of COMBOS) {
			const { card, finish } = exampleOf(combo, seeded(2));
			expect([card.rank, finish]).toEqual([combo.rank, combo.finish]);
		}
	});

	it('works out the chance of a pair within so many rolls', () => {
		expect(chanceWithin(50, 1)).toBeCloseTo(0.5, 10);
		expect(chanceWithin(50, 2)).toBeCloseTo(0.75, 10);
		expect(chanceWithin(0.0105, 0)).toBe(0);
	});

	it('lists what there is to collect, up to every card in every printing', () => {
		const sizes = Object.fromEntries(GOALS.map(({ id, goal }) => [id, goalSize(goal)]));
		expect(sizes).toEqual({
			pairs: 24,
			cards: 115,
			plain: 115,
			color: 115,
			foil: 115,
			prism: 115,
			everything: 460
		});
		for (const id of ['pairs', 'cards', 'everything']) {
			const goal = goalOf(id);
			expect(goal.reduce((sum, { rate, count }) => sum + rate * count, 0)).toBeCloseTo(100, 10);
		}
	});

	it('finds the rolls that reach a chance of completing a goal', () => {
		for (const { goal } of GOALS) {
			expect(chanceOfAll(goal, goalSize(goal) - 1)).toBe(0);
			const rolls = rollsForChance(goal, 0.9);
			expect(chanceOfAll(goal, rolls)).toBeGreaterThanOrEqual(0.9);
			expect(chanceOfAll(goal, rolls - 1)).toBeLessThan(0.9);
		}
	});

	it('agrees with the simulated days to collect all cards', () => {
		const [all] = collectionDays(400, [115], seeded(5));
		expect(Math.abs(rollsForChance(goalOf('cards'), 0.5) / ROLLS_PER_DAY / all.median - 1)).toBeLessThan(
			0.12
		);
	});

	it.each(['pairs', 'cards', 'everything'])(
		'agrees with played-out games on the rolls needed for %s',
		(id) => {
			const random = seeded(11);
			const games = 300;
			const goal = goalOf(id);
			let total = 0;
			for (let game = 0; game < games; game++) {
				const missing = goal.map(({ count }) => count);
				// Jump straight to the next roll that brings something new.
				for (let left = goalSize(goal); left > 0; left--) {
					const weights = goal.map(({ rate }, i) => (rate * missing[i]) / 100);
					const open = Math.min(
						1 - 1e-12,
						weights.reduce((sum, weight) => sum + weight, 0)
					);
					total += Math.ceil(Math.log(1 - random()) / Math.log(1 - open)) || 1;
					let value = random() * open;
					const found = weights.findIndex((weight) => (value -= weight) < 0);
					missing[found < 0 ? weights.findLastIndex((weight) => weight > 0) : found]--;
				}
			}
			expect(Math.abs(total / games / averageRolls(goal) - 1)).toBeLessThan(0.12);
		}
	);
});
