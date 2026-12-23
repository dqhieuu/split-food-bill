import type { GachaState } from '../check-in';
import { CARDS } from '../gacha';
import { localDate } from '../ledger';
import { held, keyOf, move, parseKey } from './cards';
import { DAY_MS, MAX_LEVEL } from './config';
import { walletCap } from './levels';
import { ITEMS, ITEM_LIMIT } from './items';
import type { CardKey, FarmState, ItemId, Time } from './types';

/** Shortcuts for trying out the farm. Only a local Worker answers them, see `worker/src/farm/cheat.ts`. */
export type Cheat =
	| { do: 'all' | 'bones' | 'items' | 'cards' | 'boxes' | 'rolls' | 'limits' }
	| { do: 'neighbours' | 'robbed' | 'offered' | 'reset' | 'restore' }
	| { do: 'level'; level: number }
	| { do: 'time'; hours: number };
/** Which way every draw falls, or '' for real luck. */
export type Luck = '' | 'best' | 'worst';

export const CHEAT_COPIES = 10;
export const CHEAT_ROLLS = 100;
export const CHEAT_BOXES = 3;
const CHEAT_DUST = 100;

/** At least this many copies of each card, written down as received so the record of the gacha stays true. */
export const withCards = (c: GachaState, f: FarmState, keys: CardKey[], copies: number): FarmState =>
	keys.reduce((farm, key) => move(farm, key, 'got', Math.max(0, copies - held(c, farm, key))), f);
export const allCards = (): CardKey[] =>
	CARDS.flatMap(({ id }) =>
		(['plain', 'color', 'foil', 'prism'] as const).map((finish) => keyOf(id, finish))
	);

export const withItems = (f: FarmState): FarmState => ({
	...f,
	dust: Math.max(f.dust, CHEAT_DUST),
	items: Object.fromEntries(Object.keys(ITEMS).map((id) => [id as ItemId, ITEM_LIMIT]))
});
export const withBones = (f: FarmState): FarmState => ({ ...f, bones: walletCap(f) });
export const withBoxes = (f: FarmState): FarmState => {
	const { plain = 0, good = 0, great = 0 } = f.boxes;
	return {
		...f,
		boxes: { plain: plain + CHEAT_BOXES, good: good + CHEAT_BOXES, great: great + CHEAT_BOXES }
	};
};
/** Everything that is counted by the day or has to be waited for may be done again. */
export const withoutLimits = (f: FarmState): FarmState => {
	const none = { date: '', count: 0 };
	return {
		...f,
		claims: none,
		claimed: {},
		raids: none,
		trades: none,
		offers: none,
		robbed: {},
		mealUntil: 0,
		shop: { date: '', items: [], bought: [] }
	};
};
export const maxed = (c: GachaState, f: FarmState): FarmState => {
	// Two dogs put out by hand would leave the other places empty.
	const high = { ...f, level: MAX_LEVEL, autoFill: true };
	return withoutLimits(withBoxes(withItems(withBones(withCards(c, high, allCards(), CHEAT_COPIES)))));
};

/** The farm as if it had been left alone for this long: every moment it remembers moves back. */
export function rewind(f: FarmState, ms: number): FarmState {
	const back = (at: Time) => Math.max(0, at - ms);
	const days = Math.floor(ms / DAY_MS) * DAY_MS;
	const earlier = <T extends { date: string }>(it: T): T =>
		it.date ? { ...it, date: localDate(new Date(Date.parse(`${it.date}T05:00:00Z`) - days)) } : it;
	return {
		...f,
		openedAt: back(f.openedAt),
		seenAt: back(f.seenAt),
		settledAt: back(f.settledAt),
		boxesAt: back(f.boxesAt),
		eventsAt: back(f.eventsAt),
		luckUntil: back(f.luckUntil),
		blessedUntil: back(f.blessedUntil),
		magnetUntil: back(f.magnetUntil),
		clockUntil: back(f.clockUntil),
		maskUntil: back(f.maskUntil),
		shieldUntil: back(f.shieldUntil),
		wardUntil: back(f.wardUntil),
		fenceUntil: back(f.fenceUntil),
		glitterUntil: back(f.glitterUntil),
		mealUntil: back(f.mealUntil),
		buffs: f.buffs.map((buff) => ({ ...buff, until: back(buff.until) })),
		robbed: Object.fromEntries(Object.entries(f.robbed).map(([uid, at]) => [uid, back(at)])),
		revenge: f.revenge && { ...f.revenge, until: back(f.revenge.until) },
		letters: f.letters.map((letter) => ({ ...letter, until: back(letter.until) })),
		claims: earlier(f.claims),
		raids: earlier(f.raids),
		trades: earlier(f.trades),
		offers: earlier(f.offers),
		shop: earlier(f.shop)
	};
}

/** Two cards somebody could swap: same rank, both plain. `u` in [0, 1) picks them. */
export function swapPair(u: number): { give: CardKey; want: CardKey } {
	const pool = CARDS.filter(({ kind, rank }) => kind === 'dog' && rank === 'C').map(({ id }) => id);
	const at = Math.floor(u * pool.length);
	return { give: keyOf(pool[at], 'plain'), want: keyOf(pool[(at + 1) % pool.length], 'plain') };
}

/** A dog that is out and not worth much, so a staged robbery takes the least. */
export const dogToLose = (f: FarmState): CardKey | undefined => {
	const order = ['C', 'U', 'R', 'SR', 'SSR', 'UR'];
	const rank = (key: CardKey) => order.indexOf(parseKey(key)?.card.rank ?? 'UR');
	return f.dogs.toSorted((a, b) => rank(a) - rank(b))[0];
};

/** Every draw is the same number. The likeliest things come first in a box, so there the ends change places. */
export const drawFor = (luck: Luck, action: string): (() => number) | null => {
	if (!luck) return null;
	const first = (luck === 'best') !== (action === 'box');
	return () => (first ? 0 : 1 - 1e-9);
};
/** Actions with luck in them; the others are played as they are. */
export const LUCKY = ['smash', 'pot', 'boil', 'low', 'swap', 'box', 'merge', 'raid'];
