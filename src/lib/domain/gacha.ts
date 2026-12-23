import { FINISH_IDS, type FinishId, type GachaState, type OwnedCard } from './check-in';
import { CHRISTMAS, shareOf } from './christmas';
import catalogue from './gacha-cards.json';

export type RankId = 'C' | 'U' | 'R' | 'SR' | 'SSR' | 'UR';
export type CardKind = 'dog' | 'food';
export type GachaCard = { id: string; kind: CardKind; rank: RankId; name: string; note: string };
/** `isNew` is about this printing: the first foil copy is new even when a plain one is already there. */
export type PullResult = { card: GachaCard; finish: FinishId; isNew: boolean };

/** Lowest to highest. `dogs` and `foods` are the rules that decide what belongs in which rank. */
export const RANKS: { id: RankId; name: string; dogs: string; foods: string }[] = [
	{ id: 'C', name: 'Common', dogs: 'Cún thường, không phụ kiện', foods: 'Đồ ăn hằng ngày' },
	{ id: 'U', name: 'Uncommon', dogs: 'Cún có phụ kiện', foods: 'Quà vặt' },
	{ id: 'R', name: 'Rare', dogs: 'Cún có nghề nghiệp', foods: 'Món quán' },
	{ id: 'SR', name: 'Super Rare', dogs: 'Cún ra trận', foods: 'Món công phu' },
	{ id: 'SSR', name: 'Super Super Rare', dogs: 'Cún biến dạng', foods: 'Đại tiệc' },
	{ id: 'UR', name: 'Ultra Rare', dogs: 'Cún huyền thoại', foods: 'Truyền thuyết' }
];

/** Percent per roll. */
export const RATES: Record<RankId, number> = { C: 45, U: 28, R: 16, SR: 7.5, SSR: 2.8, UR: 0.7 };

/**
 * The printing is drawn separately from the rank and is what makes a card special. The rates are chosen so that any
 * single foil card, even a Common, is harder to get than any plain Ultra Rare.
 */
export const FINISHES: { id: FinishId; name: string; rate: number }[] = [
	{ id: 'plain', name: 'Thường', rate: 80 },
	{ id: 'color', name: 'Có màu', rate: 13 },
	{ id: 'foil', name: 'Lấp lánh', rate: 5.5 },
	{ id: 'prism', name: 'Màu lấp lánh', rate: 1.5 }
];

export const CARDS = catalogue as GachaCard[];
const pools = Object.fromEntries(
	RANKS.map(({ id }) => [id, CARDS.filter((card) => card.rank === id)])
) as Record<RankId, GachaCard[]>;

export const cardsOfRank = (rank: RankId): GachaCard[] => pools[rank];
/** What a roll picks from on a day: a card that lies in it twice is twice as likely. */
export const poolOn = (rank: RankId, today: string): GachaCard[] =>
	pools[rank].flatMap((card) => Array<GachaCard>(shareOf(card.id, today)).fill(card));
/** A day without an event, when every card in a rank is equally likely. */
export const ANY_DAY: string = CHRISTMAS.until;
export const cardRate = (card: Pick<GachaCard, 'rank'> & { id?: string }, today = ANY_DAY): number =>
	(RATES[card.rank] * shareOf(card.id ?? '', today)) / poolOn(card.rank, today).length;

export const finishOf = (id: FinishId): (typeof FINISHES)[number] => FINISHES[FINISH_IDS.indexOf(id)];
export const rankOf = (id: RankId): (typeof RANKS)[number] =>
	RANKS.find((rank) => rank.id === id) ?? RANKS[0];
export const isFoil = (id: FinishId): boolean => id === 'foil' || id === 'prism';
export const isColored = (id: FinishId): boolean => id === 'color' || id === 'prism';
/** Percent per roll for this exact card in this exact printing. */
export const printingRate = (
	card: Pick<GachaCard, 'rank'> & { id?: string },
	finish: FinishId,
	today = ANY_DAY
): number => (cardRate(card, today) * finishOf(finish).rate) / 100;

/** Percent per roll for one cell of the rank and printing table. */
export const comboRate = (rank: RankId, finish: FinishId): number =>
	(RATES[rank] * finishOf(finish).rate) / 100;
/** How big a fuss to make: 0 for the most common pair, about 3.5 for the rarest, one step per factor of ten. */
export const spectacle = (rank: RankId, finish: FinishId): number =>
	Math.log10(comboRate('C', 'plain') / comboRate(rank, finish));

/** Milliseconds a dog stays hidden and its card is held up; shorter when several are opened in a row. */
export function openingTimes(rank: RankId, finish: FinishId, many: boolean): { tease: number; hold: number } {
	const power = spectacle(rank, finish);
	return { tease: (many ? 620 : 900) + power * 420, hold: (many ? 850 : 1500) + power * 480 };
}

/** The most spectacular printing owned. */
export const bestFinish = (owned: OwnedCard | undefined): FinishId | undefined =>
	FINISH_IDS.findLast((id) => owned?.copies[id]);
export const copiesOf = (owned: OwnedCard | undefined): number =>
	Object.values(owned?.copies ?? {}).reduce((sum, count) => sum + count, 0);

function pick<T>(options: { value: T; rate: number }[], roll: number): T {
	let left = roll * 100;
	for (const { value, rate } of options) {
		left -= rate;
		if (left < 0) return value;
	}
	return options[options.length - 1].value;
}
const rankOdds = RANKS.map(({ id }) => ({ value: id, rate: RATES[id] }));
const finishOdds = FINISHES.map(({ id, rate }) => ({ value: id, rate }));

/** Opens `count` cards. Every roll stands alone: no pity, no memory. `random` returns numbers in [0, 1). */
export function pull(
	state: GachaState,
	count: number,
	random: () => number,
	today: string
): { state: GachaState; results: PullResult[] } {
	if (!Number.isInteger(count) || count < 1) throw new Error('Số lượt quay không hợp lệ.');
	if (count > state.rolls) throw new Error('Không đủ lượt quay.');
	const cards = { ...state.cards };
	const results = Array.from({ length: count }, () => {
		const pool = poolOn(pick(rankOdds, random()), today);
		const card = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
		const finish = pick(finishOdds, random());
		const owned = cards[card.id];
		const copies = owned?.copies[finish] ?? 0;
		cards[card.id] = { first: owned?.first ?? today, copies: { ...owned?.copies, [finish]: copies + 1 } };
		return { card, finish, isNew: !copies };
	});
	return {
		results,
		state: { ...state, cards, rolls: state.rolls - count, totalRolls: state.totalRolls + count }
	};
}

export function collectionProgress(state: GachaState): {
	total: number;
	owned: number;
	printings: number;
	foils: number;
} {
	const owned = CARDS.flatMap((card) => state.cards[card.id] ?? []);
	const printings = owned.flatMap(({ copies }) => FINISH_IDS.filter((id) => copies[id]));
	return {
		total: CARDS.length,
		owned: owned.length,
		printings: printings.length,
		foils: printings.filter(isFoil).length
	};
}

/** Uniform random numbers from the browser's cryptographic source. */
export const secureRandom = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** What the server sends: cards by id, so the catalogue stays out of the reply. */
export type PulledCard = { cardId: string; finish: FinishId; isNew: boolean };
const cardById = new Map(CARDS.map((card) => [card.id, card]));
export const toPulledCard = ({ card, finish, isNew }: PullResult): PulledCard => ({
	cardId: card.id,
	finish,
	isNew
});
/** Cards this build does not know yet (an old tab after a deploy) are left out. */
export const fromPulledCards = (pulled: PulledCard[]): PullResult[] =>
	pulled.flatMap(({ cardId, finish, isNew }) => {
		const card = cardById.get(cardId);
		return card ? [{ card, finish, isNew }] : [];
	});

/** The result a pull is remembered for: the printing counts first, the rank breaks ties. */
export const highlightOf = (results: PullResult[]): PullResult | undefined =>
	results.reduce<PullResult | undefined>((best, result) => {
		if (!best) return result;
		const score = ({ card, finish }: PullResult) =>
			FINISH_IDS.indexOf(finish) * RANKS.length + RANKS.findIndex(({ id }) => id === card.rank);
		return score(result) > score(best) ? result : best;
	}, undefined);
