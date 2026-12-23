import { DomainError } from '../ledger';
import { inDays } from './levels';
import { COMMON_ITEMS, ODD_ITEMS, RARE_ITEMS, type ItemId } from './types';

/** `weight` is the chance of the whole tier, as in a plain box; `days` is the price. Epic items are never sold. */
const SHELVES: { items: readonly ItemId[]; weight: number; days: number }[] = [
	{ items: COMMON_ITEMS, weight: 60, days: 0.1 },
	{ items: ODD_ITEMS, weight: 28, days: 0.2 },
	{ items: RARE_ITEMS, weight: 10, days: 0.4 }
];
/** A clover for sale would let bones buy luck. */
const NOT_SOLD: ItemId = 'clover';
const PLACES = 3;
const RARE_PLACE_FROM = 50;

const goods = SHELVES.flatMap(({ items, weight }) => {
	const sold = items.filter((item) => item !== NOT_SOLD);
	return sold.map((item) => ({ item, weight: weight / sold.length }));
});

function draw(from: typeof goods, u: number): ItemId {
	let left = u * from.reduce((sum, { weight }) => sum + weight, 0);
	return (from.find(({ weight }) => (left -= weight) < 0) ?? from[from.length - 1]).item;
}

/** One day's goods, all different. From level 50 a fourth place always holds a rare item. */
export function stock(level: number, random: () => number): ItemId[] {
	const items: ItemId[] = [];
	const unsold = (list: typeof goods) => list.filter(({ item }) => !items.includes(item));
	while (items.length < PLACES) items.push(draw(unsold(goods), random()));
	if (level >= RARE_PLACE_FROM) {
		const rare: readonly ItemId[] = RARE_ITEMS;
		items.push(draw(unsold(goods.filter(({ item }) => rare.includes(item))), random()));
	}
	return items;
}

export function itemPrice(level: number, item: ItemId): number {
	const shelf = SHELVES.find(({ items }) => items.includes(item));
	if (!shelf || item === NOT_SOLD) throw new DomainError('Tiệm không bán món này.');
	return inDays(level, shelf.days);
}
