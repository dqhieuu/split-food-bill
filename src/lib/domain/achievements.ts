import { ACHIEVEMENTS, type Achievement } from './achievement-list';
import type { CardStats } from './card-stats';
import { currency, shortCurrency } from './ledger';
import { memberStats, type Stats } from './member-stats';
import type { AppState } from './types';

/** Places for badges on a member's profile. */
export const BADGE_SLOTS = 5;
/** Lowest to highest. An achievement with fewer levels skips the lowest ones, so its last is still Kim cương. */
export const TIERS = [
	{ id: 'bronze', name: 'Đồng' },
	{ id: 'silver', name: 'Bạc' },
	{ id: 'gold', name: 'Vàng' },
	{ id: 'platinum', name: 'Bạch kim' },
	{ id: 'diamond', name: 'Kim cương' }
] as const;
export type Tier = (typeof TIERS)[number];
export type Badge = {
	achievement: Achievement;
	value: number;
	/** Levels reached; 0 while the badge is still locked. */
	level: number;
	tier: Tier | null;
	/** The amount the next level asks for, or null once every level is reached. */
	next: number | null;
};

const fromCards = (cards: CardStats): Stats => ({
	'check-ins': cards.checkIns,
	streak: cards.bestStreak,
	'full-weeks': cards.fullWeeks,
	comeback: cards.comebacks,
	rolls: cards.rolls,
	collection: cards.cards,
	dogs: cards.dogs,
	foods: cards.foods,
	prized: cards.prized,
	ultra: cards.ultra,
	color: cards.color,
	foil: cards.foil,
	prism: cards.prism,
	duplicate: cards.duplicate,
	printings: cards.printings,
	hung: cards.hung
});

export function badgeOf(achievement: Achievement, value: number): Badge {
	const { levels } = achievement;
	const level = levels.filter((amount) => value >= amount).length;
	return {
		achievement,
		value,
		level,
		tier: level ? TIERS[TIERS.length - levels.length + level - 1] : null,
		next: levels[level] ?? null
	};
}

/** Every achievement in catalogue order. `cards` is null while a Worker from before the badges answers. */
export function memberBadges(
	state: Pick<AppState, 'bills' | 'ledger'>,
	memberId: string,
	cards: CardStats | null
): Badge[] {
	const stats = { ...memberStats(state, memberId), ...(cards ? fromCards(cards) : {}) };
	const badges = ACHIEVEMENTS.map((achievement) => badgeOf(achievement, stats[achievement.id] ?? 0));
	// These two count the others, so they are worked out last and never count themselves.
	const others = badges.filter(({ achievement }) => !['hunter', 'diamonds'].includes(achievement.id));
	const totals: Stats = {
		hunter: others.filter(({ level }) => level).length,
		diamonds: others.filter(({ tier }) => tier?.id === 'diamond').length
	};
	return badges.map((badge) =>
		badge.achievement.id in totals ? badgeOf(badge.achievement, totals[badge.achievement.id]) : badge
	);
}

const tierIndex = ({ tier }: Badge) => (tier ? TIERS.indexOf(tier) : -1);
/** How far along the last level a badge is, to tell apart badges of one tier. */
const progress = ({ achievement, value }: Badge) => value / achievement.levels[achievement.levels.length - 1];

/** Best badges for a member who has not picked: highest tier first, one per group before any group repeats. */
function bestBadges(badges: Badge[]): Badge[] {
	const ranked = badges
		.filter(({ level }) => level)
		.sort((a, b) => tierIndex(b) - tierIndex(a) || progress(b) - progress(a));
	const seen = new Set<string>();
	const leaders = ranked.filter(({ achievement: { group } }) => !seen.has(group) && seen.add(group));
	return [...leaders, ...ranked.filter((badge) => !leaders.includes(badge))].slice(0, BADGE_SLOTS);
}

/** Badges shown on the profile. Pins of badges that are unknown or no longer earned are left out. */
export function pinnedBadges(badges: Badge[], pinned: string[]): Badge[] {
	const chosen = pinned.flatMap(
		(id) => badges.find(({ achievement, level }) => achievement.id === id && level) ?? []
	);
	return pinned.length ? chosen : bestBadges(badges);
}

export type BadgeSlot = string | null;
export const toBadgeSlots = (ids: string[]): BadgeSlot[] =>
	Array.from({ length: BADGE_SLOTS }, (_, index) => ids[index] ?? null);
/** Takes a badge down, or puts it in the first free place. Full places stay as they are. */
export function toggleBadge(slots: BadgeSlot[], id: string): BadgeSlot[] {
	const pinned = slots.indexOf(id);
	const target = pinned >= 0 ? pinned : slots.indexOf(null);
	return target < 0 ? slots : slots.with(target, pinned >= 0 ? null : id);
}
/** Puts a badge in one place. A badge that is already pinned swaps with whatever was there. */
export function placeBadge(slots: BadgeSlot[], id: string, target: number): BadgeSlot[] {
	if (!(target in slots) || slots[target] === id) return slots;
	const from = slots.indexOf(id);
	return slots.map((slot, index) => (index === target ? id : index === from ? slots[target] : slot));
}

const amount = ({ money }: Achievement, value: number) =>
	money ? currency(value) : value.toLocaleString('vi-VN');
/** The next goal, or the last one once everything is reached. */
export const goalOf = ({ achievement, next }: Badge): string =>
	achievement.goal.replace(
		'{n}',
		amount(achievement, next ?? achievement.levels[achievement.levels.length - 1])
	);
const short = ({ money }: Achievement, value: number) =>
	money ? shortCurrency(value) : value.toLocaleString('vi-VN');
export const progressLabel = ({ achievement, value, next }: Badge): string =>
	next === null ? short(achievement, value) : `${short(achievement, value)} / ${short(achievement, next)}`;
/** The running count on the badge itself; only endless achievements have one. */
export const counterOf = ({ achievement, value, level }: Badge): string | null =>
	achievement.endless && level ? short(achievement, value) : null;
