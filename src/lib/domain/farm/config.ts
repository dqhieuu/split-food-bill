import type { FinishId } from '../check-in';
import type { RankId } from '../gacha';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** Bones a day for a plain +0 dog on a level 1 farm. */
export const RANK_INCOME: Record<RankId, number> = {
	C: 10_000,
	U: 15_000,
	R: 23_000,
	SR: 35_000,
	SSR: 55_000,
	UR: 90_000
};
export const FINISH_FACTOR: Record<FinishId, number> = { plain: 1, color: 1.25, foil: 1.75, prism: 2.5 };
/** A spare card sells for this many days of what a dog of its rank and printing earns. */
export const SELL_DAYS: Record<RankId, number> = { C: 2, U: 3, R: 4, SR: 6, SSR: 10, UR: 20 };
/** Share of income a dog gains at +n: grows for ever, always slower. */
export const plusBonus = (n: number): number => 0.1 * Math.log2(1 + n);

export const MAX_LEVEL = 67;
/** Farm level that opens each feature. */
export const UNLOCK = {
	forge: 2,
	trade: 3,
	raid: 5,
	guard: 5,
	trap1: 5,
	shop: 8,
	merge: 10,
	sniffer: 12,
	dress: 15,
	trap2: 25,
	dye: 30,
	guard2: 40,
	era: 60,
	trophy: 67
} as const satisfies Record<string, number>;

/** Fees in standard days of income at the payer's level. */
export const FEE_DAYS = { trade: 0.05, smash: 0.1, raid: 0.1, name: 0.3 } as const;
/** The wallet holds this many times the next upgrade. */
export const WALLET_UPGRADES = 2;
export const TROPHY_DAYS = 7;
export const TROPHY_GROWTH = 1.02;

export const BADGE_BONES = 10_000;
export const BADGES_PER_DAY = 5;
/** From this plus level a dog is valuable whatever its rank. */
export const VALUABLE_PLUS = 5;
