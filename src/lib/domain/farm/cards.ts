import { FINISH_IDS, type FinishId, type GachaState, type OwnedCard } from '../check-in';
import { CARDS, type CardKind, type GachaCard } from '../gacha';
import { localDate } from '../ledger';
import type { CardKey, CardMoves, FarmState } from './types';

export type Collection = Pick<GachaState, 'cards'>;
type Printing = { card: GachaCard; finish: FinishId };

export const keyOf = (cardId: string, finish: FinishId): CardKey => `${cardId}:${finish}`;

/** Every printing in catalogue order. */
const printings = new Map<string, Printing>(
	CARDS.flatMap((card) => FINISH_IDS.map((finish) => [keyOf(card.id, finish), { card, finish }] as const))
);
const keys = {
	dog: [...printings].filter(([, { card }]) => card.kind === 'dog').map(([key]) => key as CardKey),
	food: [...printings].filter(([, { card }]) => card.kind === 'food').map(([key]) => key as CardKey)
};
const allKeys = [...printings.keys()] as CardKey[];

/** Null for a card this build does not know, such as one from a newer tab. */
export const parseKey = (key: string): Printing | null => printings.get(key) ?? null;

const splitKey = (key: string) => {
	const colon = key.lastIndexOf(':');
	return { cardId: key.slice(0, colon), finish: key.slice(colon + 1) as FinishId };
};

/** Copies in hand: rolled plus received, minus every way a card can leave. */
export function held(c: Collection, f: Pick<FarmState, 'cards'>, key: CardKey): number {
	const known = printings.get(key);
	const rolled = known
		? (c.cards[known.card.id]?.copies[known.finish] ?? 0)
		: (c.cards[splitKey(key).cardId]?.copies[splitKey(key).finish] ?? 0);
	const moves = f.cards[key];
	if (!moves) return rolled;
	const { got = 0, given = 0, sold = 0, smashed = 0, eaten = 0, broken = 0, stolen = 0 } = moves;
	return Math.max(0, rolled + got - given - sold - smashed - eaten - broken - stolen);
}

/** Copies that may be sold, cooked, smashed or traded: never the last one. */
export const spare = (c: Collection, f: Pick<FarmState, 'cards'>, key: CardKey): number =>
	Math.max(0, held(c, f, key) - 1);

export const heldKeys = (c: Collection, f: Pick<FarmState, 'cards'>, kind?: CardKind): CardKey[] =>
	(kind ? keys[kind] : allKeys).filter((key) => held(c, f, key) > 0);

/** Ids of the dogs in hand, whatever their printing. */
export const heldDogs = (c: Collection, f: Pick<FarmState, 'cards'>): string[] => [
	...new Set(heldKeys(c, f, 'dog').map((key) => splitKey(key).cardId))
];

export const everOwned = (c: Collection, f: Pick<FarmState, 'cards'>, cardId: string): boolean =>
	FINISH_IDS.some((finish) => c.cards[cardId]?.copies[finish] || f.cards[keyOf(cardId, finish)]?.got);

/** Only writes it down: the caller checks first that the copies are there, or later ones are swallowed too. */
export function move(f: FarmState, key: CardKey, how: keyof CardMoves, count = 1): FarmState {
	if (!Number.isInteger(count) || count < 0) throw new Error('Số thẻ không hợp lệ.');
	if (!count) return f;
	const moves = f.cards[key];
	return { ...f, cards: { ...f.cards, [key]: { ...moves, [how]: (moves?.[how] ?? 0) + count } } };
}

/** The collection with the farm's cards added. A card that is gone keeps its entry with no copies: "đã từng có". */
export function shownCollection(c: GachaState, f: FarmState): GachaState {
	const cards: Record<string, OwnedCard> = { ...c.cards };
	for (const cardId of new Set(Object.keys(f.cards).map((key) => splitKey(key).cardId))) {
		if (!everOwned(c, f, cardId)) continue;
		const copies: OwnedCard['copies'] = {};
		for (const finish of FINISH_IDS) {
			const count = held(c, f, keyOf(cardId, finish));
			if (count) copies[finish] = count;
		}
		// The farm does not record when a card first arrived, so its opening day stands in.
		cards[cardId] = { first: c.cards[cardId]?.first ?? localDate(new Date(f.openedAt)), copies };
	}
	return { ...c, cards };
}
