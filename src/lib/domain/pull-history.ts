import { FINISH_IDS, type GachaState, type PullRecord } from './check-in';
import { CARDS, RANKS, isFoil, type PullResult } from './gacha';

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

/**
 * What the profile shows. Pulls from before the server kept a history are filled in from the collection, which only
 * knows the day a card was first opened, so each printing appears once and always after the recorded pulls.
 */
export function prizedHistory({ cards, history = [] }: GachaState): PullRecord[] {
	const isRecorded = (cardId: string, finish: string) =>
		history.some((record) => record.cardId === cardId && record.finish === finish);
	const earlier = CARDS.flatMap((card) => {
		const owned = cards[card.id];
		if (!owned) return [];
		return FINISH_IDS.filter(
			(finish) => owned.copies[finish] && isPrized({ card, finish }) && !isRecorded(card.id, finish)
		).map((finish) => ({ cardId: card.id, finish, date: owned.first }));
	}).sort((a, b) => b.date.localeCompare(a.date));
	return [...history, ...earlier].slice(0, HISTORY_SIZE);
}
