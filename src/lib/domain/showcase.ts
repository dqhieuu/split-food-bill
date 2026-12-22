import { FINISH_IDS, streakOn, type GachaState, type HungCard, type PullRecord } from './check-in';
import { CARDS, collectionProgress, printingRate, type GachaCard } from './gacha';
import { prizedHistory } from './pull-history';

/** Hooks on a member's profile board. */
export const SHOWCASE_SIZE = 4;
export type DogPrinting = { card: GachaCard; finish: HungCard['finish'] };
export type Slot = HungCard | null;
/** What everyone in the group may see; rolls and the full collection stay private. */
export type GachaProfile = {
	showcase: HungCard[];
	history: PullRecord[];
	streak: number;
	checkInDays: number;
	owned: number;
	total: number;
};

const dogs = CARDS.filter((card) => card.kind === 'dog');
const dogById = new Map(dogs.map((card) => [card.id, card]));

export const sameCard = (a: Slot, b: Slot): boolean =>
	!!a && !!b && a.cardId === b.cardId && a.finish === b.finish;

/** Every dog printing the member has pulled, rarest first. */
export const ownedDogs = (state: GachaState): DogPrinting[] =>
	dogs
		.flatMap((card) =>
			FINISH_IDS.filter((finish) => state.cards[card.id]?.copies[finish]).map((finish) => ({ card, finish }))
		)
		.sort((a, b) => printingRate(a.card, a.finish) - printingRate(b.card, b.finish));

/** The rule the server enforces: owned dog printings only, each once, no more than there are hooks. */
export const canHang = (state: GachaState, cards: HungCard[]): boolean =>
	cards.length <= SHOWCASE_SIZE &&
	cards.every(
		(hung, index) =>
			dogById.has(hung.cardId) &&
			!!state.cards[hung.cardId]?.copies[hung.finish] &&
			cards.findIndex((other) => sameCard(other, hung)) === index
	);

/** Cards this build does not know (an old tab after a deploy) are left out. */
export const hungCards = (showcase: HungCard[]): DogPrinting[] =>
	showcase.flatMap(({ cardId, finish }) => {
		const card = dogById.get(cardId);
		return card ? [{ card, finish }] : [];
	});

export const toSlots = (showcase: HungCard[]): Slot[] =>
	Array.from({ length: SHOWCASE_SIZE }, (_, index) => showcase[index] ?? null);

/** Takes a hung card down, or hangs a new one on the first free hook. Full hooks stay as they are. */
export function toggleSlot(slots: Slot[], card: HungCard): Slot[] {
	const hung = slots.findIndex((slot) => sameCard(slot, card));
	const target = hung >= 0 ? hung : slots.indexOf(null);
	return target < 0 ? slots : slots.with(target, hung >= 0 ? null : card);
}

/** Hangs a card on one hook. A card that already hangs swaps places with whatever was there. */
export function placeSlot(slots: Slot[], card: HungCard, target: number): Slot[] {
	if (!(target in slots) || sameCard(slots[target], card)) return slots;
	const from = slots.findIndex((slot) => sameCard(slot, card));
	return slots.map((slot, index) => (index === target ? card : index === from ? slots[target] : slot));
}

export function gachaProfile(state: GachaState, today: string): GachaProfile {
	const { owned, total } = collectionProgress(state);
	return {
		showcase: state.showcase ?? [],
		history: prizedHistory(state),
		streak: streakOn(state.checkIns, today),
		checkInDays: state.checkIns.length,
		owned,
		total
	};
}
