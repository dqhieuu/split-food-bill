import { expect, it } from 'vitest';
import { FIRST_CHECK_IN_BONUS, STREAK_REWARDS, emptyGachaState } from '../../src/lib/domain/check-in';
import { heldKeys, move, spare } from '../../src/lib/domain/farm/cards';
import { BADGES_PER_DAY, BADGE_BONES, DAY_MS, MAX_LEVEL } from '../../src/lib/domain/farm/config';
import { collect, earn, sellPrice, spend } from '../../src/lib/domain/farm/income';
import { newFarm, relayout } from '../../src/lib/domain/farm/layout';
import { standardIncome, trophyPrice, upgradePrice, walletCap } from '../../src/lib/domain/farm/levels';
import { pull } from '../../src/lib/domain/gacha';

const DAYS = 730;
const START = Date.UTC(2026, 11, 28, 5);
/** Achievement levels the simulated member reaches in the end, as in the design's model. */
const BADGE_LEVELS = 134;
/** Share of income spent on fun instead of upgrades. */
const SIDE = 0.25;

/** Deterministic uniform numbers (mulberry32). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

/** Two years of one member who lets every dog out, sells spares and upgrades as soon as possible. */
function play(attendance: number, random: () => number) {
	let gacha = emptyGachaState();
	let farm = newFarm('an', START);
	let badges = BADGE_LEVELS;
	let top = Infinity;
	let streak = 0;
	const waiting = new Set<ReturnType<typeof heldKeys>[number]>();
	for (let day = 1; day <= DAYS; day++) {
		if (random() >= attendance) {
			streak = 0;
			continue;
		}
		const now = START + day * DAY_MS;
		const today = new Date(now).toISOString().slice(0, 10);
		const collected = collect(farm, now);
		farm = collected.farm;

		const rolls = STREAK_REWARDS[streak++ % 7] + (gacha.totalRolls ? 0 : FIRST_CHECK_IN_BONUS);
		const { state, results } = pull({ ...gacha, rolls }, rolls, random, today);
		gacha = state;
		for (const { card, finish } of results) waiting.add(`${card.id}:${finish}`);
		for (const key of waiting) {
			while (spare(gacha, farm, key) && sellPrice(farm, key) <= walletCap(farm) - farm.bones)
				farm = earn(move(farm, key, 'sold'), 'sell', sellPrice(farm, key)).farm;
			if (!spare(gacha, farm, key)) waiting.delete(key);
		}

		const claims = Math.min(BADGES_PER_DAY, badges);
		badges -= claims;
		farm = earn(farm, 'badge', claims * BADGE_BONES).farm;
		farm = spend(farm, 'shop', Math.floor(collected.bones * SIDE));
		for (let price = upgradePrice(farm.level); price !== null && farm.bones >= price;) {
			farm = { ...spend(farm, 'upgrade', price), level: farm.level + 1 };
			if (farm.level === MAX_LEVEL) top = day;
			price = upgradePrice(farm.level);
		}
		while (farm.level === MAX_LEVEL && farm.bones >= trophyPrice(farm.trophies))
			farm = {
				...spend(farm, 'trophy', trophyPrice(farm.trophies)),
				trophies: farm.trophies + 1
			};
		farm = relayout(gacha, { ...farm, allowed: heldKeys(gacha, farm, 'dog') }, now);
	}
	return { top, wallet: farm.bones / standardIncome(farm.level), farm };
}

it('keeps 67 levels about a year long and wallets small', { timeout: 30_000 }, () => {
	const random = seeded(67);
	const groups = [1, 0.8, 0.6, 0.35].map((attendance) =>
		Array.from({ length: 15 }, () => play(attendance, random))
	);
	const [daily, often, half] = groups.map((group) => median(group.map(({ top }) => top)));
	expect(daily).toBeGreaterThanOrEqual(290);
	expect(daily).toBeLessThanOrEqual(430);
	expect(often).toBeGreaterThan(daily);
	expect(half).toBeGreaterThan(often);
	for (const group of groups) expect(median(group.map(({ wallet }) => wallet))).toBeLessThan(15);
	const members = groups.flat();
	expect(median(members.map(({ wallet }) => wallet))).toBeLessThan(15);
	for (const { farm } of members) {
		const sum = (record: Partial<Record<string, number>>) =>
			Object.values(record).reduce<number>((all, value) => all + (value ?? 0), 0);
		expect(sum(farm.made) - sum(farm.burnt)).toBe(farm.bones);
	}
});
