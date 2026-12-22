import type { PullRecord } from './check-in';
import { RANKS, isFoil, type PullResult } from './gacha';

export const HISTORY_SIZE = 10;
const PRIZED_FROM = RANKS.findIndex(({ id }) => id === 'SR');

/** A dog worth showing off: Super Rare or better, or any rank in a sparkling printing. */
export const isPrized = ({ card, finish }: Pick<PullResult, 'card' | 'finish'>): boolean =>
	card.kind === 'dog' && (isFoil(finish) || RANKS.findIndex(({ id }) => id === card.rank) >= PRIZED_FROM);

/** Adds the prized dogs of one pull in front, last opened first, and drops the oldest. */
export const recordPulls = (history: PullRecord[] = [], results: PullResult[], date: string): PullRecord[] =>
	[
		...results
			.filter(isPrized)
			.map(({ card, finish }) => ({ cardId: card.id, finish, date }))
			.reverse(),
		...history
	].slice(0, HISTORY_SIZE);
