import { FIRST_CHECK_IN_BONUS, STREAK_REWARDS, emptyGachaState, type FinishId } from './check-in';
import {
	CARDS,
	FINISHES,
	RANKS,
	RATES,
	cardRate,
	cardsOfRank,
	comboRate,
	pull,
	type PullResult,
	type RankId
} from './gacha';

/** Local what-ifs for the QA view. Nothing here talks to the server or to anyone's collection. */
type Random = () => number;
export type OddsRow<T extends string> = {
	id: T;
	name: string;
	count: number;
	actual: number;
	expected: number;
};
export type PullStats = {
	pulls: number;
	cards: number;
	ranks: OddsRow<RankId>[];
	finishes: OddsRow<FinishId>[];
};
export type CollectionDays = { cards: number; low: number; median: number; high: number };

const ANY_DAY = '2026-01-01';
const draw = (count: number, random: Random): PullResult[] =>
	pull({ ...emptyGachaState(), rolls: count }, count, random, ANY_DAY).results;

/** Cards to look at. A chosen rank or printing goes to one card; the others stay plain and lower. */
export function stagedPull(
	count: number,
	wanted: { rank?: RankId; finish?: FinishId },
	random: Random = Math.random
): PullResult[] {
	const results = draw(count, random);
	if (!wanted.rank && !wanted.finish) return results;
	const star = Math.floor(random() * count);
	return results.map((result, index) => {
		const rank = index === star ? (wanted.rank ?? result.card.rank) : 'C';
		const pool = cardsOfRank(rank);
		const card = result.card.rank === rank ? result.card : pool[Math.floor(random() * pool.length)];
		return { card, finish: index === star ? (wanted.finish ?? result.finish) : 'plain', isNew: result.isNew };
	});
}

export function pullStats(pulls: number, random: Random = Math.random): PullStats {
	const results = draw(pulls, random);
	const tally = <T extends string>(id: T, name: string, expected: number, of: (r: PullResult) => string) => {
		const count = results.filter((result) => of(result) === id).length;
		return { id, name, count, actual: (count / pulls) * 100, expected };
	};
	return {
		pulls,
		cards: new Set(results.map(({ card }) => card.id)).size,
		ranks: RANKS.map(({ id, name }) => tally(id, name, RATES[id], ({ card }) => card.rank)),
		finishes: FINISHES.map(({ id, name, rate }) => tally(id, name, rate, ({ finish }) => finish))
	};
}

/** Days of perfect attendance until a player owns this many different cards, in any printing. */
export function collectionDays(
	players: number,
	goals: number[],
	random: Random = Math.random
): CollectionDays[] {
	let sum = 0;
	const edges = CARDS.map((card) => (sum += cardRate(card)));
	const days = goals.map(() => [] as number[]);
	for (let player = 0; player < players; player++) {
		const owned = new Uint8Array(CARDS.length);
		let count = 0;
		let goal = 0;
		for (let day = 0; goal < goals.length; day++) {
			let rolls = STREAK_REWARDS[day % STREAK_REWARDS.length] + (day ? 0 : FIRST_CHECK_IN_BONUS);
			while (rolls-- > 0 && goal < goals.length) {
				const value = random() * sum;
				let low = 0;
				let high = edges.length - 1;
				while (low < high) {
					const middle = (low + high) >> 1;
					if (value < edges[middle]) high = middle;
					else low = middle + 1;
				}
				if (owned[low]) continue;
				owned[low] = 1;
				count++;
				while (goal < goals.length && count >= goals[goal]) days[goal++].push(day + 1);
			}
		}
	}
	return goals.map((cards, index) => {
		const sorted = days[index].toSorted((a, b) => a - b);
		const at = (share: number) => sorted[Math.min(players - 1, Math.floor(share * players))];
		return { cards, low: at(0.1), median: at(0.5), high: at(0.9) };
	});
}

export type Combo = { rank: RankId; finish: FinishId; rate: number };
/** All 24 pairs of rank and printing, with their percentage per roll. */
export const COMBOS: Combo[] = RANKS.flatMap((rank) =>
	FINISHES.map((finish) => ({ rank: rank.id, finish: finish.id, rate: comboRate(rank.id, finish.id) }))
);

/** A card that shows this pair. */
export function exampleOf({ rank, finish }: Combo, random: Random = Math.random): PullResult {
	const pool = cardsOfRank(rank);
	return { card: pool[Math.floor(random() * pool.length)], finish, isNew: true };
}

/** Chance, from 0 to 1, of seeing something with this percentage at least once in so many rolls. */
export const chanceWithin = (rate: number, rolls: number): number => 1 - (1 - rate / 100) ** rolls;

/**
 * Chance of owning every pair after so many rolls. Treating the pairs as independent is off by a hair only: they
 * compete for the same rolls, which matters less the more rolls there are.
 */
export const chanceOfAll = (rolls: number): number =>
	COMBOS.reduce((chance, { rate }) => chance * chanceWithin(rate, rolls), 1);

/** Average rolls until every pair has been seen: the integral of the chance that one is still missing. */
export function rollsForAll(): number {
	const step = 20;
	let total = 0;
	for (let rolls = 0; rolls < 200_000; rolls += step) {
		const middle = rolls + step / 2;
		total += step * (1 - COMBOS.reduce((all, { rate }) => all * -Math.expm1((-rate / 100) * middle), 1));
	}
	return total;
}

/** Rolls a player gets per day over a full streak week. */
export const ROLLS_PER_DAY = STREAK_REWARDS.reduce((sum, rolls) => sum + rolls, 0) / STREAK_REWARDS.length;
