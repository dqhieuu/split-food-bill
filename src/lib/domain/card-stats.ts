import { FINISH_IDS, type GachaState } from './check-in';
import { CARDS, RANKS, copiesOf, isFoil } from './gacha';

/** Totals the achievements count from the gacha. Plain numbers, so the collection itself stays private. */
export type CardStats = {
	checkIns: number;
	bestStreak: number;
	fullWeeks: number;
	comebacks: number;
	rolls: number;
	cards: number;
	dogs: number;
	foods: number;
	prized: number;
	ultra: number;
	color: number;
	foil: number;
	prism: number;
	duplicate: number;
	printings: number;
	hung: number;
};
/** What the profile reply carries besides the board itself. */
export type BadgeProfile = { badges: string[]; cardStats: CardStats };

const DAY_MS = 86_400_000;
const PRIZED_FROM = RANKS.findIndex(({ id }) => id === 'SR');
const rankIndex = new Map(RANKS.map(({ id }, index) => [id, index]));

/** Lengths of every run of consecutive days, oldest first. */
function streaks(checkIns: string[]): number[] {
	const runs: number[] = [];
	checkIns.forEach((date, index) => {
		const follows = index > 0 && Date.parse(date) - Date.parse(checkIns[index - 1]) === DAY_MS;
		if (follows) runs[runs.length - 1]++;
		else runs.push(1);
	});
	return runs;
}

export function cardStats(state: GachaState): CardStats {
	const runs = streaks(state.checkIns);
	const stats: CardStats = {
		checkIns: state.checkIns.length,
		bestStreak: Math.max(0, ...runs),
		fullWeeks: runs.reduce((sum, days) => sum + Math.floor(days / 7), 0),
		comebacks: Math.max(0, runs.length - 1),
		rolls: state.totalRolls,
		cards: 0,
		dogs: 0,
		foods: 0,
		prized: 0,
		ultra: 0,
		color: 0,
		foil: 0,
		prism: 0,
		duplicate: 0,
		printings: 0,
		hung: state.showcase?.length ?? 0
	};
	for (const card of CARDS) {
		const owned = state.cards[card.id];
		const copies = copiesOf(owned);
		if (!owned || !copies) continue;
		stats.cards++;
		stats[card.kind === 'dog' ? 'dogs' : 'foods']++;
		if ((rankIndex.get(card.rank) ?? 0) >= PRIZED_FROM) stats.prized += copies;
		if (card.rank === 'UR') stats.ultra += copies;
		stats.color += owned.copies.color ?? 0;
		stats.foil += FINISH_IDS.filter(isFoil).reduce((sum, finish) => sum + (owned.copies[finish] ?? 0), 0);
		stats.prism += owned.copies.prism ?? 0;
		stats.duplicate = Math.max(stats.duplicate, copies);
		stats.printings = Math.max(stats.printings, FINISH_IDS.filter((finish) => owned.copies[finish]).length);
	}
	return stats;
}

/** Levels above the ones the member already knows about. */
export const newLevels = (seen: Record<string, number> = {}, levels: Record<string, number>) =>
	Object.fromEntries(Object.entries(levels).filter(([id, level]) => level > (seen[id] ?? 0)));

export const badgeProfile = (state: GachaState): BadgeProfile => ({
	badges: state.badges ?? [],
	cardStats: cardStats(state)
});
