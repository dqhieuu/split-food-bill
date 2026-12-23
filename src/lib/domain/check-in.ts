import { CHRISTMAS, christmasRolls } from './christmas';

/** Daily check-in: one per member per local day. Rolls come only from here, never from real balances. */
/** How a card is printed, from everyday to spectacular. */
export const FINISH_IDS = ['plain', 'color', 'foil', 'prism'] as const;
export type FinishId = (typeof FINISH_IDS)[number];
export type OwnedCard = { first: string; copies: Partial<Record<FinishId, number>> };

/** One card on the member's profile board, in the printing they chose. */
export type HungCard = { cardId: string; finish: FinishId };
/** One pull worth showing off, with the local date it happened. */
export type PullRecord = HungCard & { date: string };

export type GachaState = {
	/** Local dates (YYYY-MM-DD), oldest first, no repeats. */
	checkIns: string[];
	rolls: number;
	totalRolls: number;
	cards: Record<string, OwnedCard>;
	/** Dog cards hung on the profile, left to right. Missing until the member hangs one. */
	showcase?: HungCard[];
	/** The latest pulls of prized dogs, newest first. */
	history?: PullRecord[];
	/** Achievements pinned to the profile, left to right. Missing until the member picks their own. */
	badges?: string[];
	/** Highest level of each achievement the member has been told about. */
	badgesSeen?: Record<string, number>;
	/** Days whose Christmas rolls came late, with `MAKEUP_ROLLS` on top. */
	makeup?: string[];
};

/** Rolls for each day of a seven-day streak; the cycle then starts again. */
export const STREAK_REWARDS = [1, 1, 2, 1, 2, 2, 5];
export const FIRST_CHECK_IN_BONUS = 10;
/** For the trouble, when the Christmas rolls of a day were missing at first. */
export const MAKEUP_ROLLS = 10;

const DAY_MS = 86_400_000;

export const emptyGachaState = (): GachaState => ({
	checkIns: [],
	rolls: 0,
	totalRolls: 0,
	cards: {}
});

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/** Consecutive days up to today, or up to yesterday while today's check-in is still open. */
export function streakOn(checkIns: string[], today: string): number {
	const last = checkIns.at(-1);
	if (!last || dayNumber(today) - dayNumber(last) > 1) return 0;
	let streak = 1;
	for (let i = checkIns.length - 1; i > 0; i--) {
		if (dayNumber(checkIns[i]) - dayNumber(checkIns[i - 1]) !== 1) break;
		streak++;
	}
	return streak;
}

/** A day on or before the last check-in is closed, which also stops a clock turned backwards. */
export function canCheckIn(state: GachaState, today: string): boolean {
	const last = state.checkIns.at(-1);
	return !last || today > last;
}

export function nextReward(state: GachaState, today: string): number {
	const reward = STREAK_REWARDS[streakOn(state.checkIns, today) % STREAK_REWARDS.length];
	return reward + (state.checkIns.length ? 0 : FIRST_CHECK_IN_BONUS) + christmasRolls(today);
}

/** What the check-ins should have paid so far, without anything for Christmas. */
function streakRolls(checkIns: string[]): number {
	let streak = 0;
	return checkIns.reduce((sum, day, index) => {
		streak = index && dayNumber(day) - dayNumber(checkIns[index - 1]) === 1 ? streak + 1 : 0;
		return sum + STREAK_REWARDS[streak % STREAK_REWARDS.length];
	}, checkIns.length && FIRST_CHECK_IN_BONUS);
}

/**
 * Whoever checked in after midnight on the 24th but before the event was live got no Christmas rolls. Rolls come from
 * check-ins alone, so those left and those spent add up to what was paid: the rest is still owed, for the earliest
 * days first. Settling a second time changes nothing.
 */
export function settleChristmas(state: GachaState): GachaState {
	const days = state.checkIns.filter((day) => christmasRolls(day) > 0);
	if (!days.length) return state;
	const makeup = state.makeup ?? [];
	const paid = state.rolls + state.totalRolls - streakRolls(state.checkIns) - makeup.length * MAKEUP_ROLLS;
	const late = days
		.filter((day) => !makeup.includes(day))
		.slice(0, Math.max(0, days.length - Math.round(paid / CHRISTMAS.rolls)));
	if (!late.length) return state;
	return {
		...state,
		rolls: state.rolls + late.length * (CHRISTMAS.rolls + MAKEUP_ROLLS),
		makeup: [...makeup, ...late]
	};
}

/** Returns null when today is already checked in. */
export function checkIn(state: GachaState, today: string): { state: GachaState; reward: number } | null {
	if (!canCheckIn(state, today)) return null;
	const reward = nextReward(state, today);
	return {
		reward,
		state: { ...state, checkIns: [...state.checkIns, today], rolls: state.rolls + reward }
	};
}
