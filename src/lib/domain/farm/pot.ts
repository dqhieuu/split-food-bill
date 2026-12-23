import { FINISH_IDS, type FinishId } from '../check-in';
import { RANKS, cardsOfRank, type GachaCard } from '../gacha';
import { DomainError } from '../ledger';
import { keyOf } from './cards';
import { pickOne, walk, type Random } from './chance';
import { MAX_POT_CARDS } from './config';
import { printingOf } from './smash';
import type { CardCount, CardKey, LowReply, Pot, PotCard, PotOdds, PotReply, Time } from './types';

type LowGoal = 'rank' | 'finish';
const TOP_RANK = RANKS.length;
const TOP_FINISH = FINISH_IDS.length;

/** Rank 1 to 6 and printing 1 to 4, as the formulas count them. */
function place({ cardId, finish }: PotCard): { card: GachaCard; rank: number; print: number } {
	const { card } = printingOf(keyOf(cardId, finish));
	return {
		card,
		rank: RANKS.findIndex(({ id }) => id === card.rank) + 1,
		print: FINISH_IDS.indexOf(finish) + 1
	};
}

const rankRate = (rank: number) => (rank >= TOP_RANK ? 0 : 0.35 * 0.8 ** Math.log2(rank));
const finishRate = (print: number) => (print >= TOP_FINISH ? 0 : 0.2 * 0.8 ** Math.log2(print));

/** Grows with every card thrown in at the start and never reaches 1. */
export const potBonus = (size: number): number => 1 - 0.4 / (1 + 0.1 * Math.log2(size));

function oddsAt(rank: number, print: number, bonus: number): PotOdds {
	if (rank === TOP_RANK && print === TOP_FINISH) return { rank: 0, finish: 0, both: 0, stay: 1, burn: 0 };
	const a = rankRate(rank) * bonus;
	const b = finishRate(print) * bonus;
	return { rank: a * (1 - b), finish: (1 - a) * b, both: a * b, stay: 0, burn: (1 - a) * (1 - b) };
}
/** What one boil does to one card. `size` is how many cards the pot started with. */
export function potOdds(card: PotCard, size: number): PotOdds {
	const { rank, print } = place(card);
	return oddsAt(rank, print, potBonus(size));
}

/** A random card one rank up, still a dog or still a dish. */
function nextRank(card: GachaCard, rank: number, random: Random): string {
	const pool = cardsOfRank(RANKS[rank].id).filter(({ kind }) => kind === card.kind);
	return pickOne(pool, random()).id;
}
const nextFinish = (finish: FinishId): FinishId => FINISH_IDS[FINISH_IDS.indexOf(finish) + 1];

/** Fills a pot without lighting the fire: `round` 0 means nothing has boiled yet. */
export function startPot(cards: PotCard[], at?: Time): Pot {
	if (!cards.length) throw new DomainError('Nồi đang trống. Vui lòng bỏ thẻ vào.');
	cards.forEach(place);
	return { ...(at !== undefined && { at }), size: cards.length, round: 0, cards };
}

/**
 * Boils the cards at the places in `keep` once and hands all others out as `taken`. An empty `keep` therefore takes
 * everything out. Burnt cards show up in `results` only; `pot` is null once nothing is left in it.
 */
export function boil(
	pot: Pot,
	keep: number[],
	random: Random
): { pot: Pot | null; results: PotReply['results']; taken: PotCard[] } {
	const stays = new Set(keep);
	if (stays.size !== keep.length || keep.some((index) => !Number.isInteger(index) || !pot.cards[index]))
		throw new DomainError('Thẻ trong nồi đã đổi. Vui lòng tải lại.', 409);
	const results = pot.cards
		.filter((_, index) => stays.has(index))
		.map((before) => {
			const { card, rank } = place(before);
			const outcome = walk(potOdds(before, pot.size), random());
			if (outcome === 'burn') return { before, after: { ...before, burnt: true } };
			const after: PotCard = { cardId: before.cardId, finish: before.finish };
			if (outcome === 'rank' || outcome === 'both') after.cardId = nextRank(card, rank, random);
			if (outcome === 'finish' || outcome === 'both') after.finish = nextFinish(before.finish);
			return { before, after };
		});
	const cards = results.flatMap(({ after }) => (after.burnt ? [] : [after]));
	return {
		pot: cards.length ? { ...pot, round: pot.round + 1, cards } : null,
		results,
		taken: pot.cards.filter((_, index) => !stays.has(index))
	};
}

/** Low heat: cards needed on average for one better card. Infinity at the top. */
export function lowNeed(card: PotCard, goal: LowGoal): number {
	const { rank, print } = place(card);
	return 1.5 / (goal === 'rank' ? rankRate(rank) : finishRate(print));
}

/** Checks a low heat before anything is spent: one rank, one printing, and not too many cards. */
export function lowBatch(cards: CardCount[], goal: LowGoal): { need: number; used: number } {
	if (!cards.length) throw new DomainError('Nồi đang trống. Vui lòng bỏ thẻ vào.');
	const printings = cards.map(({ key }) => printingOf(key));
	const [{ card, finish }] = printings;
	if (printings.some((other) => other.card.rank !== card.rank || other.finish !== finish))
		throw new DomainError('Lửa nhỏ chỉ nấu các thẻ cùng bậc và cùng kiểu in.');
	if (cards.some(({ count }) => !Number.isInteger(count) || count < 1))
		throw new DomainError('Số thẻ không hợp lệ.');
	const used = cards.reduce((sum, { count }) => sum + count, 0);
	if (used > MAX_POT_CARDS)
		throw new DomainError(`Nồi chỉ chứa ${MAX_POT_CARDS.toLocaleString('vi-VN')} thẻ. Lấy bớt ra nhé.`);
	const need = lowNeed({ cardId: card.id, finish }, goal);
	if (need === Infinity) throw new DomainError('Thẻ này đã ở mức cao nhất.');
	return { need, used };
}

/**
 * Low heat: whole cards come for certain, the fraction that is left is the chance of one more. Each result comes from
 * one of the cards thrown in, drawn by how many copies of it there were.
 */
export function lowHeat(cards: CardCount[], goal: LowGoal, random: Random): LowReply {
	const { need, used } = lowBatch(cards, goal);
	const sure = Math.floor(used / need);
	const amount = sure + (random() < used / need - sure ? 1 : 0);
	const shares = cards.map(({ key, count }): [CardKey, number] => [key, count / used]);
	const made = Array.from({ length: amount }, (): PotCard => {
		const { card, finish } = printingOf(walk(shares, random()));
		if (goal === 'finish') return { cardId: card.id, finish: nextFinish(finish) };
		return { cardId: nextRank(card, place({ cardId: card.id, finish }).rank, random), finish };
	});
	return { made, used };
}

/**
 * Exact chance that one card ever meets a goal when it boils on and is taken out the moment it does. `goal` gets the
 * rank from 1 to 6 and the printing from 1 to 4.
 */
export function reachIn(
	card: PotCard,
	size: number,
	goal: (rank: number, finish: number) => boolean
): number {
	const bonus = potBonus(size);
	const ever = (rank: number, print: number): number => {
		if (goal(rank, print)) return 1;
		const odds = oddsAt(rank, print, bonus);
		return (
			(odds.rank && odds.rank * ever(rank + 1, print)) +
			(odds.finish && odds.finish * ever(rank, print + 1)) +
			(odds.both && odds.both * ever(rank + 1, print + 1))
		);
	};
	const { rank, print } = place(card);
	return ever(rank, print);
}
