import type { FinishId } from '../check-in';
import type { GachaCard } from '../gacha';
import { DomainError } from '../ledger';
import { parseKey } from './cards';
import { walk } from './chance';
import { FINISH_FACTOR, plusBonus } from './config';
import type { CardCount, RankPower, SmashOdds, SmashOutcome } from './types';

/** Like `parseKey`, but a card this build does not know is the sender's mistake. */
export function printingOf(key: string): { card: GachaCard; finish: FinishId } {
	const printing = parseKey(key);
	if (!printing) throw new DomainError('Không nhận ra thẻ này. Vui lòng tải lại trang.');
	return printing;
}

/** Fodder points of a plain card. */
export const FODDER: RankPower = { C: 1, U: 2, R: 5, SR: 10, SSR: 28, UR: 90 };
/** Points that fill the bar when a dog of this rank is smashed. */
export const BAR: RankPower = { C: 3, U: 5, R: 8, SR: 14, SSR: 25, UR: 45 };

export const cardPoints = (key: string): number => {
	const { card, finish } = printingOf(key);
	return FODDER[card.rank] * FINISH_FACTOR[finish];
};
/** Dogs and dishes alike (the shared feast counts dishes); the caller decides which kinds are allowed. */
export const fodderPoints = (keys: CardCount[]): number =>
	keys.reduce((sum, { key, count }) => sum + cardPoints(key) * count, 0);
/** How full the bar is, from 0 to 1. `points` is fodder plus dust; more than a full bar is wasted. */
export const barFill = (key: string, points: number): number =>
	Math.min(1, points / BAR[printingOf(key).card.rank]);

export type SmashOptions = {
	/** Share of the bar that is full. */
	fill?: number;
	/** Spice: as if the smash were tried this many times and the best one counted. */
	power?: number;
	/** Dropping becomes keeping. */
	keepCharm?: boolean;
	/** Breaking becomes keeping. */
	lifeCharm?: boolean;
};

/** The four chances for a dog at `level - 1` that aims at `level`. They always add up to 1. */
export function smashOdds(level: number, opt: SmashOptions = {}): SmashOdds {
	const { fill = 1, power = 1, keepCharm = false, lifeCharm = false } = opt;
	const L = Math.log2(level);
	const miss = (1 - fill * 0.7 ** L) ** power;
	const weights = { keep: 1, drop: 0.04 * L ** 2, break: 0.0002 * L ** 5 };
	const share = miss / (weights.keep + weights.drop + weights.break);
	const drop = share * weights.drop;
	const broken = share * weights.break;
	return {
		up: 1 - miss,
		keep: share + (keepCharm ? drop : 0) + (lifeCharm ? broken : 0),
		drop: keepCharm ? 0 : drop,
		break: lifeCharm ? 0 : broken
	};
}

const STEP: Record<Exclude<SmashOutcome, 'break'>, number> = { up: 1, keep: 0, drop: -1 };
/** Smashes a dog at `+from` once. A broken dog is gone, `to` is then 0. */
export function smash(from: number, opt: SmashOptions, u: number): { outcome: SmashOutcome; to: number } {
	const outcome = walk(smashOdds(from + 1, opt), u);
	return { outcome, to: outcome === 'break' ? 0 : from + STEP[outcome] };
}

/** `plusBonus` under the name the furnace page uses. */
export const plusIncome = plusBonus;

/** Income a dog wins or loses on average, as a share of its +0 income, when it aims at `level` with a full bar. */
function smashGain(level: number): number {
	const { up, keep, drop } = smashOdds(level);
	const worth = (plus: number) => 1 + plusBonus(plus);
	return up * worth(level) + keep * worth(level - 1) + drop * worth(level - 2) - worth(level - 1);
}
/** The last level worth aiming at for the bones alone. */
export const PAYS_UP_TO = (() => {
	let level = 1;
	while (smashGain(level + 1) > 0) level++;
	return level;
})();

/** Step of the endless medal for the best plus level ever reached: one more at every doubling, from +2 on. */
export function medalRank(best: number): number {
	let rank = 0;
	while (best >= medalGoal(rank)) rank++;
	return rank;
}
/** The plus level that brings the step after `rank`. */
export const medalGoal = (rank: number): number => 2 ** (rank + 1);

/** Highest first. Equal levels share a place, and the next place skips as many. */
export function plusRanking<T extends { best: number }>(people: T[]): (T & { place: number })[] {
	return people
		.map((person) => ({ ...person, place: 1 + people.filter(({ best }) => best > person.best).length }))
		.sort((a, b) => a.place - b.place);
}

/** Exact chance that a +0 dog ever reaches `+target`, smashing with a full bar and no help until it breaks. */
export function reachChance(target: number): number {
	let reach = 1;
	let climb = 0; // chance to ever get from level - 1 to level, falling back and climbing again included
	for (let level = 1; level <= target; level++) {
		const odds = smashOdds(level);
		climb = odds.up / (1 - odds.keep - odds.drop * climb);
		reach *= climb;
	}
	return reach;
}
