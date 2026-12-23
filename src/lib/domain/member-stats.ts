import { individualAllocations } from './calendar';
import { cancelledEntryIds } from './ledger';
import { toLunar } from './lunar';
import type { AppState, Bill } from './types';

/** Counts by achievement id; an id that is missing counts as 0. */
export type Stats = Record<string, number>;

const DAY_MS = 86_400_000;
const VIETNAM_MS = 7 * 3_600_000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** Fixed holidays as MM-DD. */
const HOLIDAYS = new Set(
	'01-01 02-14 03-08 04-30 05-01 06-01 09-02 10-20 10-31 11-20 12-24 12-25 12-31'.split(' ')
);

/** Whole words or phrases, looked up in the bill's name and the member's own line. */
const DISHES: Record<string, string[]> = {
	pho: ['phở', 'pho'],
	bun: ['bún', 'bun'],
	com: ['cơm'],
	noodles: ['mì', 'mỳ', 'miến', 'ramen', 'udon', 'malatang', 'mala', 'noodle', 'noodles'],
	hotpot: ['lẩu', 'hotpot', 'haidilao', 'manwah', 'kichi'],
	grill: ['nướng', 'bbq', 'gogi', 'xiên', 'quay'],
	'banh-mi': ['bánh mì', 'bánh mỳ', 'banh mi'],
	sweets: [
		'bánh ngọt',
		'bánh kem',
		'kem',
		'chè',
		'cookie',
		'eclair',
		'choco',
		'vani',
		'tráng miệng',
		'cake',
		'sữa chua'
	],
	coffee: ['cà phê', 'cafe', 'café', 'coffee', 'cf', 'nâu', 'highlands', 'starbucks'],
	tea: ['trà', 'trà sữa', 'tea', 'matcha', 'trân châu'],
	drinks: ['nhậu', 'bia', 'rượu', 'cocktail', 'beer', 'bar', 'pub'],
	poultry: ['gà', 'vịt', 'ngan', 'chicken', 'kfc'],
	seafood: ['cá', 'hải sản', 'ốc', 'tôm', 'cua', 'mực', 'lươn', 'ngao', 'hàu', 'ghẹ', 'sushi', 'sashimi'],
	beef: ['bò', 'bít tết', 'beef', 'steak'],
	pork: ['thịt', 'heo', 'lợn', 'chả', 'nem', 'giò', 'sườn'],
	western: ['pizza', 'burger', 'pasta', 'spaghetti', 'mỳ ý', 'mì ý', 'khoai tây', 'mcdonald', 'sandwich'],
	breakfast: ['xôi', 'cháo', 'bánh cuốn', 'ăn sáng', 'trứng']
};
const OUTINGS: Record<string, string[]> = {
	ride: ['xe', 'taxi', 'grab', 'limo', 'limousine', 'xăng', 'car', 'gửi xe', 'tàu', 'máy bay'],
	karaoke: ['karaoke', 'hát', 'kara'],
	games: [
		'game',
		'games',
		'bowling',
		'arcade',
		'bida',
		'bi a',
		'net',
		'gigo',
		'timezone',
		'boardgame',
		'đánh bài'
	],
	movie: ['phim', 'cgv', 'rạp', 'cinema', 'movie'],
	trip: ['chuyến', 'du lịch', 'khách sạn', 'homestay', 'villa', 'resort', 'phượt', 'tour', 'dunes', 'cồn cát']
};

/** Vietnam has no daylight saving, so adding seven hours is exact and far cheaper than Intl for every row. */
const dayOf = (date: string) => new Date(Date.parse(date) + VIETNAM_MS).toISOString().slice(0, 10);
const dayNumber = (day: string) => Date.parse(day) / DAY_MS;
/** Weeks run Monday to Sunday; 1 January 1970 was a Thursday. */
const weekNumber = (day: string) => Math.floor((dayNumber(day) + 3) / 7);

function longestRun(values: Iterable<number>): number {
	let best = 0;
	let run = 0;
	let previous = NaN;
	for (const value of [...new Set(values)].sort((a, b) => a - b)) {
		run = value === previous + 1 ? run + 1 : 1;
		best = Math.max(best, run);
		previous = value;
	}
	return best;
}
class Tally<T> extends Map<T, number> {
	add(key: T, amount = 1) {
		this.set(key, (this.get(key) ?? 0) + amount);
	}
	get highest() {
		return Math.max(0, ...this.values());
	}
}
const wordsOf = (...texts: (string | undefined)[]) =>
	` ${texts
		.join(' ')
		.normalize('NFC')
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.join(' ')} `;
const mentions = (words: string, phrases: string[]) =>
	phrases.some((phrase) => words.includes(` ${phrase} `));

/** Everything a member's achievements count from the group's bills and payments. Undone ones never happened. */
export function memberStats({ bills, ledger }: Pick<AppState, 'bills' | 'ledger'>, memberId: string): Stats {
	const stats = new Tally<string>();
	const top = (id: string, value: number) => stats.set(id, Math.max(stats.get(id) ?? 0, value));

	const days = new Tally<string>();
	const months = new Tally<string>();
	const spentByMonth = new Tally<string>();
	const companions = new Tally<string>();
	const hostMonths = new Tally<string>();
	const guests = new Set<string>();
	const dayFacts = new Map<string, string[]>();

	/** Achievements that depend only on the calendar day. */
	function factsOf(day: string): string[] {
		const known = dayFacts.get(day);
		if (known) return known;
		const [year, month, date] = day.split('-').map(Number);
		const weekday = new Date(day).getUTCDay();
		const lunar = toLunar(date, month, year);
		const newYear = !lunar.leap && lunar.month === 1 && lunar.day <= 3;
		const midAutumn = !lunar.leap && lunar.month === 8 && lunar.day === 15;
		const ancestors = !lunar.leap && lunar.month === 3 && lunar.day === 10;
		const facts: [string, boolean][] = [
			[WEEKDAYS[weekday], true],
			['new-moon', lunar.day === 1],
			['full-moon', lunar.day === 15],
			['payday', date <= 5],
			['month-end', date >= 26],
			['friday-13', weekday === 5 && date === 13],
			['double-day', date === month],
			['holidays', HOLIDAYS.has(day.slice(5)) || newYear || midAutumn || ancestors],
			['tet', newYear],
			['mid-autumn', midAutumn],
			['halloween', month === 10 && date === 31],
			['noel', month === 12 && (date === 24 || date === 25)],
			['year-end', month === 12 && date >= 28]
		];
		const result = facts.filter(([, applies]) => applies).map(([id]) => id);
		dayFacts.set(day, result);
		return result;
	}

	function eat(bill: Bill, day: string, people: Set<string>) {
		const share = individualAllocations(bill).get(memberId) ?? 0;
		stats.add('meals');
		days.add(day);
		months.add(day.slice(0, 7));
		for (const fact of factsOf(day)) stats.add(fact);

		top('big-table', people.size);
		if (people.size >= 5) stats.add('crowd');
		if (people.size === 2) stats.add('duo');
		for (const person of people) if (person !== memberId) companions.add(person);

		stats.add('spent', share);
		top('share-max', share);
		spentByMonth.add(day.slice(0, 7), share);
		if (share > 0 && share <= 50_000) stats.add('cheap');
		if (share >= 300_000) stats.add('pricey');
		if (share > 0 && share % 100_000 === 0) stats.add('round');
		if (share % 1000 !== 0) stats.add('odd');

		const own = bill.lines.filter((line) => line.memberId === memberId);
		const words = wordsOf(bill.description, ...own.map((line) => line.description));
		for (const [id, phrases] of Object.entries({ ...DISHES, ...OUTINGS }))
			if (mentions(words, phrases)) stats.add(id);
	}

	function pay(bill: Bill, day: string, people: Set<string>) {
		stats.add('host');
		stats.add('host-amount', bill.total);
		top('host-max', bill.total);
		top('host-crowd', people.size);
		hostMonths.add(day.slice(0, 7));
		for (const person of people)
			if (person !== memberId) {
				guests.add(person);
				stats.add('host-guests');
			}
	}

	for (const bill of bills) {
		if (bill.undoneAt) continue;
		const day = dayOf(bill.date);
		const people = new Set(bill.lines.map((line) => line.memberId));
		if (people.has(memberId)) eat(bill, day, people);
		if (bill.organizer === memberId) pay(bill, day, people);
		if (bill.creator === memberId) {
			stats.add('recorder');
			if (bill.image) stats.add('photographer');
			if (bill.organizer !== memberId) stats.add('helper');
			if (bill.alreadyPaid) stats.add('on-the-spot');
		}
	}
	stats.set('meal-days', days.size);
	stats.set('meal-months', months.size);
	stats.set('day-streak', longestRun([...days.keys()].map(dayNumber)));
	stats.set('week-streak', longestRun([...days.keys()].map(weekNumber)));
	stats.set('best-day', days.highest);
	stats.set('best-month', months.highest);
	stats.set('friends', companions.size);
	stats.set('best-friend', companions.highest);
	stats.set('full-week', WEEKDAYS.filter((day) => stats.has(day)).length);
	stats.set('variety', Object.keys(DISHES).filter((dish) => stats.has(dish)).length);
	stats.set('month-max', spentByMonth.highest);
	stats.set('host-people', guests.size);
	stats.set('host-month', hostMonths.highest);

	const cancelled = cancelledEntryIds(ledger);
	const paidTo = new Set<string>();
	const paidByDay = new Tally<string>();
	const settlements = new Set<string>();
	for (const entry of ledger) {
		const paying = entry.from === memberId;
		if ((!paying && entry.to !== memberId) || entry.from === entry.to || cancelled.has(entry.id)) continue;
		if (entry.source === 'settlement') settlements.add(entry.reference);
		// Repayments recorded with an already paid bill, and settlement bookkeeping, are not somebody paying.
		if (entry.type !== 'payment' || entry.source === 'settlement' || entry.source === 'bill') continue;
		if (paying) {
			stats.add('payments');
			stats.add('paid-amount', entry.amount);
			top('paid-max', entry.amount);
			if (entry.source === 'qr') stats.add('qr');
			paidTo.add(entry.to);
			paidByDay.add(dayOf(entry.date));
		} else {
			stats.add('received');
			stats.add('received-amount', entry.amount);
		}
	}
	stats.set('paid-people', paidTo.size);
	stats.set('pay-spree', paidByDay.highest);
	stats.set('settlement', settlements.size);
	return Object.fromEntries(stats);
}
