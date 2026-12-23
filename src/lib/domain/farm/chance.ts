/** Returns uniform numbers in [0, 1). */
export type Random = () => number;

/** 53 random bits from the cryptographic source, so even the rarest outcomes can come up. */
export const secure: Random = () => {
	const [high, low] = crypto.getRandomValues(new Uint32Array(2));
	return ((high >>> 5) * 2 ** 26 + (low >>> 6)) / 2 ** 53;
};

/**
 * Lays the outcomes side by side on [0, 1) and returns the one `u` falls on. The last outcome that can happen ends at
 * exactly 1, so rounding can neither leave a gap nor pick something with no chance at all.
 */
export function walk<T extends string>(odds: Record<T, number> | [T, number][], u: number): T {
	const all = Array.isArray(odds) ? odds : (Object.entries(odds) as [T, number][]);
	const possible = all.filter(([, chance]) => chance > 0);
	if (!possible.length) throw new Error('No outcome is possible.');
	let end = 0;
	for (const [outcome, chance] of possible) {
		end += chance;
		if (u < end) return outcome;
	}
	return possible[possible.length - 1][0];
}

/** One of several equally likely things. */
export const pickOne = <T>(list: readonly T[], u: number): T =>
	list[Math.min(list.length - 1, Math.floor(u * list.length))];

/** What "+d%" does to the odds: alone it turns 50% into exactly 50 + d percent. Meant for -50 to 50. */
export const h = (points: number): number => (50 + points) / (50 - points);

/** Several "±d%" as one: `h(combine(a, b))` is `h(a) * h(b)`. Never add points up, the sum could pass 50. */
export function combine(...points: number[]): number {
	const odds = points.reduce((product, d) => product * h(d), 1);
	return (50 * (odds - 1)) / (odds + 1);
}

/**
 * A row of chances as Vietnamese percentages that add up to exactly 100. What can happen shows at least the smallest
 * step, taken from the largest cell, so nothing uncertain ever reads 0% or 100%.
 */
export function percents(row: number[], digits = 2): string[] {
	const units = 10 ** digits;
	const exact = row.map((chance) => chance * 100 * units);
	const cells = exact.map((cell) => (cell > 0 ? Math.max(1, Math.floor(cell)) : 0));
	const left = 100 * units - cells.reduce((sum, cell) => sum + cell, 0);
	exact
		.map((cell, index) => ({ index, rest: cell - cells[index] }))
		.sort((a, b) => b.rest - a.rest)
		.slice(0, Math.max(0, left))
		.forEach(({ index }) => cells[index]++);
	if (left < 0) cells[cells.indexOf(Math.max(...cells))] += left;
	return cells.map((cell) => `${(cell / units).toFixed(digits).replace('.', ',')}%`);
}
