import { FINISH_IDS, type FinishId } from '../check-in';
import { DomainError, localDate } from '../ledger';
import { addBox } from './boxes';
import { keyOf, move, spare, type Collection } from './cards';
import { DAY_MS, HOUR_MS } from './config';
import { settle } from './income';
import { printingOf } from './smash';
import type { Buff, CardKey, FarmState, RecipeId, Time } from './types';

export type FoodUse = 'meal' | 'spice' | 'guard' | 'drink';

/**
 * What each dish does. `meal`: share of income for the whole farm. `spice`: tries that one smash counts for. `guard`
 * and `drink`: points off a thief's chance, where 50 leaves none at all.
 */
export const FOODS: Record<string, { use: FoodUse; value: number }> = {
	'xuong-ong': { use: 'meal', value: 0.1 },
	'hat-kho': { use: 'meal', value: 0.1 },
	'banh-quy-xuong': { use: 'meal', value: 0.1 },
	'pate-lon': { use: 'meal', value: 0.1 },
	'que-gam': { use: 'meal', value: 0.1 },
	'com-tron': { use: 'meal', value: 0.1 },
	'banh-gung-cun': { use: 'meal', value: 0.1 },
	'banh-khuc-cay-cun': { use: 'meal', value: 0.1 },
	'doggy-bag': { use: 'meal', value: 0.15 },
	'banh-bao-cun': { use: 'meal', value: 0.15 },
	'burger-cun': { use: 'meal', value: 0.25 },
	'onigiri-shiba': { use: 'meal', value: 0.4 },
	'bit-tet-chu-t': { use: 'meal', value: 0.75 },
	'hot-dog': { use: 'spice', value: 1.2 },
	'keo-gay-xuong': { use: 'spice', value: 1.2 },
	'corn-dog': { use: 'spice', value: 1.3 },
	puppuccino: { use: 'spice', value: 1.3 },
	chocobomb: { use: 'spice', value: 1.3 },
	'sandwich-cun': { use: 'spice', value: 1.5 },
	'donut-cun': { use: 'spice', value: 1.5 },
	'mui-xuyen-banh-mi': { use: 'spice', value: 1.8 },
	'banh-sinh-nhat-cun': { use: 'spice', value: 2.5 },
	'thien-cau-an-trang': { use: 'spice', value: 3 },
	'mam-tom': { use: 'guard', value: 5 },
	'o-banh-mi-doge': { use: 'guard', value: 8 },
	'mat-banh-mi': { use: 'guard', value: 8 },
	'cuc-bong-cuon-banh': { use: 'guard', value: 8 },
	'thap-hot-dog': { use: 'guard', value: 20 },
	'doi-cay': { use: 'drink', value: 15 },
	'cha-cay': { use: 'drink', value: 15 },
	'cay-luoc': { use: 'drink', value: 15 },
	'rua-man': { use: 'drink', value: 25 },
	'xao-mang': { use: 'drink', value: 25 },
	'mam-cay-to-bay-mon': { use: 'drink', value: 50 }
};

const BITES: Record<FinishId, number> = { plain: 1, color: 2, foil: 3, prism: 5 };
/** Whether the next bite opens a new copy, which must then be a spare one. */
export const needsCopy = (f: Pick<FarmState, 'bites'>, key: CardKey): boolean => !((f.bites[key] ?? 0) > 0);

const withBuff = (f: FarmState, buff: Buff): FarmState => ({ ...f, buffs: [...f.buffs, buff] });
const wasted = (text: string) => new DomainError(text, 409);
/** Only the strongest boost of a kind counts, so one that would never be the strongest is refused, not used up. */
function boost(f: FarmState, buff: Buff): FarmState {
	const { kind, value, until } = buff;
	if (f.buffs.some((other) => other.kind === kind && other.value >= value && other.until >= until))
		throw wasted(
			kind === 'income'
				? 'Cả trại đang no căng rồi, thêm nữa cũng vậy. Để dành nhé.'
				: 'Ngoài cổng đang có món ngon không kém rồi. Để dành nhé.'
		);
	return withBuff(f, buff);
}
/** The same again while the first still works would mostly run beside it, so it stays in the pantry. */
function another(f: FarmState, buff: Buff, now: Time): FarmState {
	const { kind, value } = buff;
	if (f.buffs.some((other) => other.kind === kind && other.value === value && other.until > now))
		throw wasted('Món cùng cỡ vẫn còn tác dụng. Hết rồi hãy dọn tiếp, để dành nhé.');
	return boost(f, buff);
}
/** Feed from a box: a quarter more for half a day. */
export const startFeed = (f: FarmState, now: Time): FarmState =>
	another(settle(f, now), { kind: 'income', value: 0.25, until: now + 12 * HOUR_MS }, now);
/** The next local midnight, when the farm may have another meal. */
const dayEnd = (now: Time): Time => Date.parse(`${localDate(new Date(now))}T00:00:00+07:00`) + DAY_MS;
const checkSpice = (f: FarmState) => {
	if (f.spice) throw new DomainError('Lò đang có gia vị rồi, đập xong hãy nêm tiếp.', 409);
};

function serve(f: FarmState, cardId: string, now: Time): FarmState {
	const { use, value } = FOODS[cardId];
	const until = now + DAY_MS;
	if (use === 'meal') {
		if (f.mealUntil > now) throw new DomainError('Hôm nay cả trại ăn rồi. Mai ăn tiếp nhé.', 409);
		return boost({ ...f, mealUntil: dayEnd(now) }, { kind: 'income', value, until });
	}
	if (use === 'spice') {
		checkSpice(f);
		return { ...f, spice: { power: value, left: 1, safe: cardId === 'thien-cau-an-trang' } };
	}
	// Behind a stronger dish, shrimp paste still gives a masked thief away.
	if (cardId === 'mam-tom') {
		if (smells(f, now)) throw wasted('Ngoài cổng vẫn còn nồng mùi mắm tôm. Để dành nhé.');
		return withBuff(f, { kind: 'guard', value, until });
	}
	if (value < 50) return another(f, { kind: 'guard', value, until }, now);
	if (f.drunkGate) throw new DomainError('Mâm cầy tơ vẫn còn nguyên ngoài cổng.', 409);
	return { ...f, drunkGate: true };
}

/**
 * Serves one dish: takes a bite from an open copy, or marks a new copy as eaten. The caller checks first that a copy
 * is spare when `needsCopy` says so, and does not move the card itself.
 */
export function eat(f: FarmState, key: CardKey, now: Time): FarmState {
	const { card, finish } = printingOf(key);
	if (card.kind !== 'food' || !FOODS[card.id]) throw new DomainError('Món này không ăn được.');
	const fresh = needsCopy(f, key);
	const left = (fresh ? BITES[finish] : f.bites[key]!) - 1;
	// Settled first, or the new boost would also count for the time before it.
	const served = serve(settle(f, now), card.id, now);
	const { [key]: _, ...others } = served.bites;
	const bitten = { ...served, bites: left ? { ...others, [key]: left } : others };
	return fresh ? move(bitten, key, 'eaten') : bitten;
}

/** Shrimp paste sticks to a thief's clothes: a mask does not hide the name. Only that dish gives 5 points. */
export const smells = (f: Pick<FarmState, 'buffs'>, now: Time): boolean =>
	f.buffs.some(
		({ kind, value, until }) => kind === 'guard' && value === FOODS['mam-tom'].value && until > now
	);

export const RECIPES: Record<RecipeId, { name: string; dishes: string[]; text: string }> = {
	puppy: {
		name: 'Cún ăn dặm',
		dishes: ['hat-kho', 'pate-lon', 'com-tron'],
		text: 'Trại kiếm +25% trong 48 giờ'
	},
	breakfast: {
		name: 'Bữa sáng sang chảnh',
		dishes: ['puppuccino', 'donut-cun', 'sandwich-cun'],
		text: '3 lần Đập cộng kế tiếp, mỗi lần tính như gia vị x1,5'
	},
	bread: {
		name: 'Combo bánh mì',
		dishes: ['o-banh-mi-doge', 'mat-banh-mi', 'mui-xuyen-banh-mi'],
		text: 'Trộm khó hơn 25% trong 3 ngày'
	},
	feast: {
		name: 'Nhậu tới bến',
		dishes: ['doi-cay', 'cha-cay', 'mam-tom'],
		text: 'Không ai trộm được trong 48 giờ'
	},
	hotdog: {
		name: 'Hội hot dog',
		dishes: ['hot-dog', 'corn-dog', 'thap-hot-dog'],
		text: '1 thùng xịn'
	},
	birthday: {
		name: 'Tiệc sinh nhật',
		dishes: ['banh-sinh-nhat-cun', 'banh-bao-cun', 'puppuccino'],
		text: 'Cả nhóm kiếm +10% trong 24 giờ, mỗi tuần một lần'
	}
};
export const PARTY: { value: number; hours: number } = { value: 0.1, hours: 24 };

/** One spare printing for each dish, the plainest first; null when a dish is missing. */
export function recipeKeys(c: Collection, f: FarmState, id: RecipeId): CardKey[] | null {
	const keys = RECIPES[id].dishes.map((dish) =>
		FINISH_IDS.map((finish) => keyOf(dish, finish)).find((key) => spare(c, f, key) > 0)
	);
	return keys.every((key) => key !== undefined) ? keys : null;
}

/**
 * Only what the recipe does for this farm. The caller moves the three cards of `recipeKeys` to `eaten`, and for
 * `birthday` also starts the party of the group and checks that there was none this week.
 */
export function cook(f: FarmState, id: RecipeId, now: Time): FarmState {
	const known: FarmState = {
		...settle(f, now),
		recipes: f.recipes.includes(id) ? f.recipes : [...f.recipes, id]
	};
	switch (id) {
		case 'puppy':
			return another(known, { kind: 'income', value: 0.25, until: now + 2 * DAY_MS }, now);
		case 'breakfast':
			checkSpice(f);
			return { ...known, spice: { power: 1.5, left: 3, safe: false } };
		case 'bread':
			return another(known, { kind: 'guard', value: 25, until: now + 3 * DAY_MS }, now);
		case 'feast':
			if (f.wardUntil > now) throw wasted('Trại đang được bảo vệ rồi. Hết hãy nhậu tiếp, để dành nhé.');
			return { ...known, wardUntil: now + 2 * DAY_MS };
		case 'hotdog':
			return addBox(known, 'great');
		case 'birthday':
			// Never refused here: the party is for the others too.
			return withBuff(known, { kind: 'income', value: PARTY.value, until: now + PARTY.hours * HOUR_MS });
	}
}
