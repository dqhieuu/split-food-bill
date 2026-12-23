import type { FinishId } from '../check-in';
import type { RankId } from '../gacha';
import type { BoxKind } from './types';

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
/** Letters in the name a member gives a dog. */
export const NAME_LENGTH = 24;
/** Points of the weekly table and the box everybody who helped gets for them. */
export const FEAST_GOALS: { points: number; box: BoxKind }[] = [
	{ points: 15, box: 'plain' },
	{ points: 35, box: 'good' },
	{ points: 70, box: 'great' }
];
export const trapPlaces = (level: number): number =>
	level >= UNLOCK.trap2 ? 2 : level >= UNLOCK.trap1 ? 1 : 0;
/** An owner away for longer than this has a closed farm. */
export const CLOSED_AFTER = 3 * DAY_MS;
/** The same house may be robbed again after this. */
export const ROB_AGAIN_AFTER = 7 * DAY_MS;
/** Cards a pot holds, on high and on low heat. */
export const MAX_POT_CARDS = 2000;
export const MAX_WISHES = 20;
/** Offers a member may send a day. Each one writes in someone else's diary. */
export const OFFERS_A_DAY = 10;
export const tradesPerDay = (level: number): number => (level >= 45 ? 5 : 3);

/** From this plus level a dog is valuable whatever its rank. */
export const VALUABLE_PLUS = 5;
