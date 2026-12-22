import { describe, expect, it } from 'vitest';
import { highlightOf } from '../../src/lib/domain/gacha';
import {
	COMBOS,
	chanceOfAll,
	chanceWithin,
	collectionDays,
	exampleOf,
	pullStats,
	rollsForAll,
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
		expect(stats.cards).toBe(100);
	});

	it('estimates the days needed to collect the cards', () => {
		const [half, most] = collectionDays(400, [50, 90], seeded(9));
		expect(half.median).toBeGreaterThanOrEqual(32);
		expect(half.median).toBeLessThanOrEqual(36);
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
		expect(chanceOfAll(23)).toBeLessThan(1e-9);
		expect(chanceOfAll(200_000)).toBeGreaterThan(0.999);
	});

	it('agrees with played-out games on the rolls needed for all 24 pairs', () => {
		const random = seeded(11);
		const games = 400;
		let total = 0;
		for (let game = 0; game < games; game++) {
			const missing = new Set(COMBOS);
			// Jump straight to the next roll that brings something new.
			while (missing.size) {
				const open = [...missing].reduce((sum, { rate }) => sum + rate, 0) / 100;
				total += open >= 1 ? 1 : Math.ceil(Math.log(1 - random()) / Math.log(1 - open));
				let value = random() * open * 100;
				for (const combo of missing) if ((value -= combo.rate) < 0 && missing.delete(combo)) break;
			}
		}
		expect(Math.abs(total / games / rollsForAll() - 1)).toBeLessThan(0.15);
	});
});
