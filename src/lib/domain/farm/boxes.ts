import { DomainError } from '../ledger';
import type { RankId } from '../gacha';
import { parseKey } from './cards';
import { walk, type Random } from './chance';
import { DAY_MS, plusBonus } from './config';
import { settle } from './income';
import { TIERS, addItem } from './items';
import type { BoxKind, FarmState, ItemId, ItemTier, Time } from './types';

const SNIFFER_LUCK: Record<RankId, number> = { C: 5, U: 8, R: 12, SR: 17, SSR: 23, UR: 30 };
/** Farm levels whose new thing brings luck for good: the altar, the star fruit tree and the golden statue. */
const LUCKY_LEVELS = [24, 28, 61];

export function luckOf(f: FarmState, now: Time): number {
	const sniffer = f.sniffer && parseKey(f.sniffer);
	const nose = sniffer ? SNIFFER_LUCK[sniffer.card.rank] * (1 + plusBonus(f.plus[f.sniffer!] ?? 0)) : 0;
	return (
		nose +
		10 * LUCKY_LEVELS.filter((level) => f.level >= level).length +
		(f.luckUntil > now ? 40 : 0) +
		(f.blessedUntil > now ? 20 : 0)
	);
}

/** Chance of each tier. Luck has no cap: it makes boxes better, never more frequent. */
export function boxOdds(luck: number, kind: BoxKind = 'plain'): Record<ItemTier, number> {
	const g = Math.log2(1 + luck / 10);
	const weights: Record<ItemTier, number> = {
		common: kind === 'plain' ? 60 : 0,
		odd: kind === 'great' ? 0 : 28 * (1 + 0.3 * g),
		rare: 10 * (1 + 0.6 * g),
		epic: 2 * (1 + 0.9 * g)
	};
	const total = weights.common + weights.odd + weights.rare + weights.epic;
	return {
		common: weights.common / total,
		odd: weights.odd / total,
		rare: weights.rare / total,
		epic: weights.epic / total
	};
}
/** Chance of each item: within a tier all are equal. */
export function itemOdds(luck: number, kind: BoxKind = 'plain'): [ItemId, number][] {
	const odds = boxOdds(luck, kind);
	return TIERS.flatMap(({ id, items }) =>
		items.map((item): [ItemId, number] => [item, odds[id] / items.length])
	);
}

/**
 * Boxes grow from time alone. One box is a day of growth, which runs 3 times as fast as the clock, or 4 times under
 * the magnet, so every number here stays whole. `startMagnet` moves `boxesAt` as if the magnet had always been on, so
 * all time before `magnetUntil` counts at its speed.
 */
const BOX = DAY_MS;
const PLAIN = { speed: 3, room: 3 * BOX };
const MAGNET = { speed: 4, room: 4 * BOX };
const LONG = 3 * DAY_MS;

function growth(f: FarmState, now: Time): number {
	const pulled = Math.max(0, Math.min(now, f.magnetUntil) - f.boxesAt);
	const grown = Math.min(MAGNET.room, MAGNET.speed * pulled);
	const free = Math.max(0, now - Math.max(f.boxesAt, f.magnetUntil));
	// A fourth box from the magnet stays after the magnet is gone.
	return Math.max(grown, Math.min(PLAIN.room, grown + PLAIN.speed * free));
}
/** The `boxesAt` with which exactly `grown` has grown by `now`. */
function startFor(f: FarmState, now: Time, grown: number): Time {
	const free = Math.max(0, now - f.magnetUntil) * PLAIN.speed;
	return grown <= free
		? Math.floor(now - grown / PLAIN.speed)
		: Math.floor(Math.min(now, f.magnetUntil) - (grown - free) / MAGNET.speed);
}

const timedBoxes = (f: FarmState, now: Time) => Math.floor(growth(f, now) / BOX);
/** Unopened boxes: the ones that filled with time and the ones that were given. */
export const boxesReady = (f: FarmState, now: Time): number =>
	timedBoxes(f, now) + Object.values(f.boxes).reduce((sum, count) => sum + count, 0);

export const addBox = (f: FarmState, kind: BoxKind, count = 1): FarmState => ({
	...f,
	boxes: { ...f.boxes, [kind]: (f.boxes[kind] ?? 0) + count }
});

/** A second one of the same item adds its time to what is left of the first. */
const longer = (until: Time, now: Time, time: number): Time => Math.max(until, now) + time;

/** Three days of magnet, without touching what has already grown. */
export function startMagnet(f: FarmState, now: Time): FarmState {
	const next = { ...f, magnetUntil: longer(f.magnetUntil, now, LONG) };
	return { ...next, boxesAt: startFor(next, now, growth(f, now)) };
}
export const startClover = (f: FarmState, now: Time): FarmState => ({
	...f,
	luckUntil: longer(f.luckUntil, now, DAY_MS)
});
/** Settled first, or the larger storage would also count for the time before. */
export const startClock = (f: FarmState, now: Time): FarmState => ({
	...settle(f, now),
	clockUntil: longer(f.clockUntil, now, LONG)
});

/** The next three plain boxes become good ones. */
export const startFortune = (f: FarmState): FarmState => ({
	...f,
	fortune: f.fortune + 3
});

const GIVEN: BoxKind[] = ['great', 'good', 'plain'];
const nextGiven = (f: FarmState) => GIVEN.find((kind) => (f.boxes[kind] ?? 0) > 0);

/** The kind the next box opens as; with none waiting, the one that is still growing. */
export function nextKind(f: FarmState, now: Time): BoxKind {
	const kind = timedBoxes(f, now) ? 'plain' : (nextGiven(f) ?? 'plain');
	return kind === 'plain' && f.fortune > 0 ? 'good' : kind;
}

/**
 * Opens one box, those that filled with time first because they hold up the next ones. The item goes into the bag, or
 * is lost when five of it are there already (`kept` 0).
 */
export function openBox(
	f: FarmState,
	now: Time,
	random: Random
): { farm: FarmState; item: ItemId; kind: BoxKind; kept: number } {
	const timed = timedBoxes(f, now) > 0;
	const given = timed ? 'plain' : nextGiven(f);
	if (!given) throw new DomainError('Chưa có thùng nào để mở.', 409);
	const kind = nextKind(f, now);
	const lucky = kind !== given;
	const opened: FarmState = {
		...f,
		...(timed
			? { boxesAt: startFor(f, now, growth(f, now) - BOX) }
			: { boxes: { ...f.boxes, [given]: f.boxes[given]! - 1 } }),
		...(lucky && { fortune: f.fortune - 1 })
	};
	const item = walk(itemOdds(luckOf(f, now), kind), random());
	return { ...addItem(opened, item), item, kind };
}
