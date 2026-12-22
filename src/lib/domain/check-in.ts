/** Daily check-in: one per member per local day. Rolls come only from here, never from real balances. */
/** How a card is printed, from everyday to spectacular. */
export const FINISH_IDS = ['plain', 'color', 'foil', 'prism'] as const;
export type FinishId = (typeof FINISH_IDS)[number];
export type OwnedCard = { first: string; copies: Partial<Record<FinishId, number>> };

export type GachaState = {
	version: 2;
	/** Local dates (YYYY-MM-DD), oldest first, no repeats. */
	checkIns: string[];
	rolls: number;
	totalRolls: number;
	cards: Record<string, OwnedCard>;
};

/** Rolls for each day of a seven-day streak; the cycle then starts again. */
export const STREAK_REWARDS = [1, 1, 2, 1, 2, 2, 5];
export const FIRST_CHECK_IN_BONUS = 10;

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const emptyGachaState = (): GachaState => ({
	version: 2,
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
	return reward + (state.checkIns.length ? 0 : FIRST_CHECK_IN_BONUS);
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const isDate = (value: unknown): value is string =>
	typeof value === 'string' && DATE_PATTERN.test(value) && Number.isFinite(dayNumber(value));
const counter = (value: unknown) =>
	Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : 0;

/** Version 1 had one printing only, stored as a bare count. */
function parseCard(value: unknown): OwnedCard | null {
	if (!isRecord(value) || !isDate(value.first)) return null;
	const saved = isRecord(value.copies) ? value.copies : { plain: value.count };
	const copies = Object.fromEntries(
		FINISH_IDS.map((id) => [id, counter(saved[id as keyof typeof saved])]).filter(([, count]) => count)
	) as OwnedCard['copies'];
	return Object.keys(copies).length ? { first: value.first, copies } : null;
}

/** Reads saved data defensively: anyone can edit localStorage. Returns null when nothing usable is there. */
export function parseGachaState(raw: string | null): GachaState | null {
	if (!raw) return null;
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!isRecord(data) || ![1, 2].includes(data.version as number)) return null;
	if (!Array.isArray(data.checkIns) || !isRecord(data.cards)) return null;
	const cards = Object.entries(data.cards).flatMap(([id, value]) => {
		const card = parseCard(value);
		return card ? [[id, card] as const] : [];
	});
	return {
		version: 2,
		checkIns: [...new Set(data.checkIns.filter(isDate))].sort(),
		rolls: counter(data.rolls),
		totalRolls: counter(data.totalRolls),
		cards: Object.fromEntries(cards)
	};
}
