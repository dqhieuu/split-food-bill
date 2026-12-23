import type { RankId } from '../gacha';
import { localDate } from '../ledger';
import { parseKey } from './cards';
import { combine, h, type Random } from './chance';
import { CLOSED_AFTER, ROB_AGAIN_AFTER, UNLOCK } from './config';
import { drawRaidEvent } from './events';
import { basePrice } from './income';
import { ITEMS } from './items';
import { printingOf } from './smash';
import type { CardKey, FarmState, ItemId, Time } from './types';

const GUARD: Record<RankId, number> = { C: 5, U: 8, R: 11, SR: 14, SSR: 17, UR: 20 };

export type RaidInput = {
	/** Points of the dogs at the gate, from `guardPoints`. */
	guard: number;
	traps: ItemId[];
	fence: boolean;
	/** Points of the dishes at the gate; loud music does not help against them. */
	food?: number;
	tools: ItemId[];
	/** Points of what happened on the way, with their sign. */
	event?: number;
	/** Points of the whistle, the drum and the GPS collar; join several with `combine`. */
	revenge?: number;
	key: CardKey;
	plus: number;
	thiefLevel: number;
	ownerLevel: number;
};

/** What all dogs at the gate take off together. Always positive. */
export const guardPoints = (f: Pick<FarmState, 'guards'>): number =>
	combine(
		...f.guards.flatMap((key) => {
			const printing = parseKey(key);
			return printing ? [GUARD[printing.card.rank]] : [];
		})
	);

/** Everything at the owner's gate, ready for `raidChance` and `playRaid`. */
export function gateOf(owner: FarmState, now: Time): Pick<RaidInput, 'guard' | 'traps' | 'fence' | 'food'> {
	const dishes = owner.buffs.filter(({ kind, until }) => kind === 'guard' && until > now);
	return {
		guard: guardPoints(owner),
		traps: owner.traps,
		fence: owner.fenceUntil > now,
		// 50 points leave no chance at all.
		food: owner.drunkGate ? 50 : Math.max(0, ...dishes.map(({ value }) => value))
	};
}

/** The better the dog, the harder to carry off; +0 Common is 1. */
export function rarityFactor(key: CardKey, plus: number): number {
	printingOf(key);
	return 1 / (1 + 0.5 * (Math.log2(basePrice(key) / 20_000) + Math.log2(1 + plus)));
}

/** Halves the chance for every ten levels the thief is ahead. */
export const bullyFactor = (thief: number, owner: number): number => 0.5 ** (Math.max(0, thief - owner) / 10);

export function raidChance(input: RaidInput): number {
	const { guard, traps, fence, food = 0, tools, event = 0, revenge = 0, key, plus } = input;
	const cuts = tools.includes('cutter');
	const locked = traps.includes('lock');
	const worth = (item: ItemId, use: 'trap' | 'tool') =>
		ITEMS[item].use === use ? (ITEMS[item].points ?? 0) : 0;
	const points = [
		tools.includes('lofi') ? 0 : -guard,
		-food,
		fence ? -ITEMS.fence.points! : 0,
		...traps.map((trap) => (cuts && trap === 'lock' ? 0 : -worth(trap, 'trap'))),
		...tools.map((tool) => (tool === 'cutter' && locked ? 10 : worth(tool, 'tool'))),
		event,
		revenge
	];
	const odds = points.reduce((product, d) => product * h(d), 1);
	return (odds / (1 + odds)) * rarityFactor(key, plus) * bullyFactor(input.thiefLevel, input.ownerLevel);
}

/**
 * Why this farm cannot be robbed right now, or null. With `revenge` the caller still has to check that the dog is
 * the one that was lost (`thief.revenge.key`).
 */
export function canRob(thief: FarmState, owner: FarmState, now: Time, revenge: boolean): string | null {
	if (thief.uid === owner.uid) return 'Đây là trại của chính bạn.';
	if (thief.level < UNLOCK.raid) return `Trại của bạn phải lên cấp ${UNLOCK.raid} mới đi trộm được.`;
	if (owner.level < UNLOCK.raid) return `Trại này chưa tới cấp ${UNLOCK.raid}, chưa trộm được.`;
	if (thief.raids.date === localDate(new Date(now)) && thief.raids.count >= 1)
		return 'Hôm nay bạn đã đi trộm rồi. Mai quay lại nhé.';
	if (now - owner.seenAt > CLOSED_AFTER) return 'Chủ trại đi vắng lâu ngày, trại đang đóng cửa.';
	if (owner.dogs.length <= 2) return 'Trại này chỉ còn 2 con ngoài sân, không ai nỡ trộm nữa.';
	if (revenge) {
		if (thief.revenge?.on !== owner.uid || thief.revenge.until <= now)
			return 'Không còn món nợ nào để trả thù ở nhà này.';
	} else if ((thief.robbed[owner.uid] ?? -Infinity) > now - ROB_AGAIN_AFTER)
		return 'Bạn vừa trộm nhà này trong 7 ngày qua.';
	// Only the drum gives this many points. It does not wait for the shield, but a stone dog or a feast stops it.
	const drum = revenge && thief.revengeBonus >= ITEMS.drum.points!;
	if (owner.wardUntil > now || (owner.shieldUntil > now && !drum)) return 'Trại này đang được bảo vệ.';
	return null;
}

/**
 * One whole raid. `before` and `chance` are the chances without and with the event. `safe` means a failed thief pays
 * nothing; a `cancelled` raid does not use up the day's attempt.
 */
export function playRaid(
	input: Omit<RaidInput, 'event'>,
	random: Random
): {
	won: boolean;
	event: string | null;
	before: number;
	chance: number;
	cancelled: boolean;
	safe: boolean;
	unmasked: boolean;
	gift?: ItemId;
} {
	const before = raidChance({ ...input, event: 0 });
	const event = drawRaidEvent(random);
	const cancelled = !!event?.cancel;
	const chance = event?.chicken ? 0 : event?.points ? raidChance({ ...input, event: event.points }) : before;
	return {
		won: !cancelled && random() < chance,
		event: event?.id ?? null,
		before,
		chance,
		cancelled,
		safe: cancelled || !!event?.chicken || input.tools.includes('exciter'),
		unmasked: !!event?.unmask,
		...(event?.gift && { gift: event.gift })
	};
}
