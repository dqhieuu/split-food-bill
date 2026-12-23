import { VIETNAM_ACHIEVEMENTS } from './achievement-vietnam';
import { individualAllocations } from './calendar';
import { cancelledEntryIds } from './ledger';
import { dayBranch, solarTerm, toLunar } from './lunar';
import type { AppState, Bill } from './types';

/** Counts by achievement id; an id that is missing counts as 0. */
export type Stats = Record<string, number>;

const DAY_MS = 86_400_000;
const VIETNAM_MS = 7 * 3_600_000;
/** Being away this long makes the next meal a return. */
const AWAY_DAYS = 14;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** Fixed holidays as MM-DD. */
const HOLIDAYS = new Set(
	'01-01 02-14 03-08 04-30 05-01 06-01 09-02 10-20 10-31 11-20 12-24 12-25 12-31'.split(' ')
);

/**
 * Whole words or phrases, looked up in the bill's name and the member's own line. One that starts with `-` does not
 * count, even though it contains one that does.
 */
const DISHES: Record<string, string[]> = {
	pho: ['phở', 'pho'],
	bun: ['bún', 'bun'],
	com: ['cơm'],
	noodles: [
		'mì',
		'mỳ',
		'miến',
		'ramen',
		'udon',
		'malatang',
		'mala',
		'noodle',
		'noodles',
		'-bánh mì',
		'-bánh mỳ'
	],
	hotpot: ['lẩu', 'hotpot', 'haidilao', 'manwah', 'kichi'],
	grill: ['nướng', 'bbq', 'gogi', 'xiên', 'heo quay', 'lợn quay', 'gà quay', 'vịt quay'],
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
	coffee: ['cà phê', 'cafe', 'café', 'coffee', 'cf', 'nâu', 'highlands', 'starbucks', 'coffe'],
	tea: ['trà', 'trà sữa', 'tea', 'matcha', 'trân châu'],
	drinks: ['nhậu', 'bia', 'rượu', 'cocktail', 'beer', 'bar', 'pub'],
	poultry: ['gà', 'vịt', 'chicken', 'kfc', 'thịt ngan', 'bún ngan', 'miến ngan', 'cháo ngan'],
	seafood: [
		'cá',
		'hải sản',
		'ốc',
		'tôm',
		'cua',
		'mực',
		'lươn',
		'ngao',
		'hàu',
		'ghẹ',
		'sushi',
		'sashimi',
		'-cá nhân',
		'-cá độ',
		'-cá cược',
		'-cá tháng tư',
		'-cá viên'
	],
	beef: ['bò', 'bít tết', 'beef', 'steak', '-bò bía', '-bò húc'],
	pork: [
		'thịt',
		'heo',
		'lợn',
		'chả',
		'nem',
		'giò',
		'sườn',
		'-thịt chó',
		'-thịt bò',
		'-thịt gà',
		'-thịt dê',
		'-thịt trâu',
		'-thịt vịt',
		'-thịt cừu',
		'-thịt ngan',
		'-chả cá',
		'-chả mực'
	],
	western: ['pizza', 'burger', 'pasta', 'spaghetti', 'mỳ ý', 'mì ý', 'khoai tây', 'mcdonald', 'sandwich'],
	breakfast: ['xôi', 'cháo', 'bánh cuốn', 'ăn sáng']
};
const OUTINGS: Record<string, string[]> = {
	ride: [
		'xe',
		'taxi',
		'grab',
		'limo',
		'limousine',
		'xăng',
		'car',
		'gửi xe',
		'xanh sm',
		'green car',
		'green limo'
	],
	karaoke: ['karaoke', 'hát', 'kara', 'music box', 'squid box'],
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
	movie: ['phim', 'cgv', 'rạp', 'cinema', 'movie', 'dune', 'dunes'],
	trip: ['du lịch', 'khách sạn', 'homestay', 'villa', 'resort', 'phượt', 'tour', 'chuyến đi', 'đi chơi xa']
};

/** Achievement ids by the value their rule looks for, one map per kind of rule. */
const rules = new Map<string, Map<string, string[]>>();
for (const { id, rule } of VIETNAM_ACHIEVEMENTS) {
	const kind = rules.get(rule.kind) ?? new Map<string, string[]>();
	rules.set(rule.kind, kind);
	for (const value of rule.values) kind.set(value, [...(kind.get(value) ?? []), id]);
}
const matching = (kind: string, value: string | number) => rules.get(kind)?.get(String(value)) ?? [];
/** Phrases by achievement id; `except` are longer ones that mean something else and are taken out first. */
const WORDS = [
	...Object.entries(DISHES),
	...Object.entries(OUTINGS),
	...VIETNAM_ACHIEVEMENTS.filter(({ rule }) => rule.kind === 'words').map(
		({ id, rule }): [string, string[]] => [id, rule.values]
	)
].map(([id, phrases]) => ({
	id,
	phrases: phrases.filter((phrase) => !phrase.startsWith('-')),
	except: phrases.filter((phrase) => phrase.startsWith('-')).map((phrase) => ` ${phrase.slice(1)} `)
}));
const KINDS_OF_FOOD = [
	...Object.keys(DISHES),
	...VIETNAM_ACHIEVEMENTS.filter(({ group }) => group === 'specialty').map(({ id }) => id)
];
const DIGITS = [...(rules.get('digits') ?? [])];
/** `9` closes a run such as 789; money never starts with 0, so 012 cannot appear on its own. */
const RUNS = ['123', '234', '345', '456', '567', '678', '789'];
const isMirror = (digits: string) => digits.length > 2 && digits === [...digits].reverse().join('');

/** Vietnam has no daylight saving, so adding seven hours is exact and far cheaper than Intl for every row. */
const dayOf = (date: string) => new Date(Date.parse(date) + VIETNAM_MS).toISOString().slice(0, 10);
const dayNumber = (day: string) => Date.parse(day) / DAY_MS;
/** Weeks run Monday to Sunday; 1 January 1970 was a Thursday. */
const weekNumber = (day: string) => Math.floor((dayNumber(day) + 3) / 7);

/** Whether the day with this number is the first day of the lunar year. */
function isLunarNewYear(number: number): boolean {
	const [year, month, date] = new Date(number * DAY_MS).toISOString().slice(0, 10).split('-').map(Number);
	const lunar = toLunar(date, month, year);
	return !lunar.leap && lunar.month === 1 && lunar.day === 1;
}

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
/** Imported lines may lack a description. */
const wordsOf = (text: string | undefined) =>
	` ${(text ?? '')
		.normalize('NFC')
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.join(' ')} `;
/** A phrase counts unless it is turned down, as in "không bia". */
function mentions(words: string, phrase: string): boolean {
	for (let at = words.indexOf(` ${phrase} `); at >= 0; at = words.indexOf(` ${phrase} `, at + 1))
		if (!/ (không|ko)$/.test(words.slice(0, at))) return true;
	return false;
}
/** A fare is named after where it leads: "xe đi ăn cá" is a ride, not fish. */
const withoutDestination = (words: string) =>
	words.replace(/ (xe|xanh|green|taxi|grab) (đi|về|đến|tới|ve|den) .*$/, ' xe ');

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
	const companies = new Tally<string>();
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
			['year-end', month === 12 && date >= 28],
			['gio-trai-dat', month === 3 && weekday === 6 && date > 24],
			['ngay-cua-me', month === 5 && weekday === 0 && date > 7 && date < 15],
			['ngay-cua-cha', month === 6 && weekday === 0 && date > 14 && date < 22],
			['black-friday', month === 11 && weekday === 5 && date > 22 && date < 30],
			['mua-anime', month % 3 === 1 && date <= 7],
			['giao-thua', isLunarNewYear(dayNumber(day) + 1)]
		];
		const lunarDay = `${String(lunar.month).padStart(2, '0')}-${String(lunar.day).padStart(2, '0')}`;
		const result = [
			...facts.filter(([, applies]) => applies).map(([id]) => id),
			...matching('solar', day.slice(5)),
			// Festivals are held in the regular month, not in the leap month that repeats it.
			...(lunar.leap ? [] : matching('lunar', lunarDay)),
			...matching('month', lunar.month),
			...matching('term', solarTerm(date, month, year)),
			...matching('branch', dayBranch(date, month, year))
		];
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
		if (people.size >= 3) companies.add([...people].sort().join());
		for (const id of matching('people', people.size)) stats.add(id);
		for (const person of people) if (person !== memberId) companions.add(person);

		stats.add('spent', share);
		top('share-max', share);
		spentByMonth.add(day.slice(0, 7), share);
		if (share > 0 && share <= 50_000) stats.add('cheap');
		if (share >= 300_000) stats.add('pricey');
		if (share > 0 && share % 100_000 === 0) stats.add('round');
		if (share % 1000 !== 0) stats.add('odd');
		if (share === 0) stats.add('duoc-bao');
		const digits = String(share);
		for (const [part, ids] of DIGITS) if (digits.includes(part)) ids.forEach((id) => stats.add(id));
		for (const id of matching('exact', share)) stats.add(id);
		if (/([1-9])\1\1/.test(digits)) stats.add('tam-hoa');
		if (RUNS.some((run) => digits.includes(run))) stats.add('sanh');
		if (isMirror(digits.replace(/0+$/, ''))) stats.add('soi-guong');

		const own = bill.lines.filter((line) => line.memberId === memberId);
		const words = [bill.description, ...own.map((line) => line.description)]
			.map((text) => withoutDestination(wordsOf(text)))
			.join('');
		for (const { id, phrases, except } of WORDS) {
			const rest = except.reduce((text, phrase) => text.replaceAll(phrase, ' | '), words);
			if (phrases.some((phrase) => mentions(rest, phrase))) stats.add(id);
		}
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
	stats.set('full-week', Math.min(...WEEKDAYS.map((day) => stats.get(day) ?? 0)));
	stats.set('variety', KINDS_OF_FOOD.filter((dish) => stats.has(dish)).length);
	const eaten = [...days.keys()].map(dayNumber).sort((a, b) => a - b);
	stats.set('chien-huu', companies.highest);
	stats.set('tro-ve', eaten.filter((day, index) => index && day - eaten[index - 1] >= AWAY_DAYS).length);
	stats.set('hai-bua', [...days.values()].filter((count) => count > 1).length);
	// Day 0 was a Thursday, so a Saturday is 2 more than a multiple of 7.
	stats.set('tron-cuoi-tuan', eaten.filter((day) => day % 7 === 2 && eaten.includes(day + 1)).length);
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
