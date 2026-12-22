import { describe, expect, it } from 'vitest';
import { highlightOf } from '../../src/lib/domain/gacha';
import { collectionDays, pullStats, stagedPull } from '../../src/lib/domain/gacha-simulation';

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
});
