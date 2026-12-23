import { christmasRolls } from './christmas';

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
};

/** Rolls for each day of a seven-day streak; the cycle then starts again. */
export const STREAK_REWARDS = [1, 1, 2, 1, 2, 2, 5];
export const FIRST_CHECK_IN_BONUS = 10;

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

/** Returns null when today is already checked in. */
export function checkIn(state: GachaState, today: string): { state: GachaState; reward: number } | null {
	if (!canCheckIn(state, today)) return null;
	const reward = nextReward(state, today);
	return {
		reward,
		state: { ...state, checkIns: [...state.checkIns, today], rolls: state.rolls + reward }
	};
}
