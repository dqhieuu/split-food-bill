#!/usr/bin/env node
/**
 * Computes a 2026 year-in-review JSON for one member of a Chia tiền ăn group.
 *
 * Data sources:
 *   - local PostgreSQL (default): reads groups/<group>/{members,bills,ledger,settlements}
 *   - --backup <file>: a "Tải bản sao JSON" backup exported from the app
 *
 * The window is always 1 January of --year through the end of --cutoff
 * (inclusive, Asia/Ho_Chi_Minh). Bills and ledger entries after the cutoff are
 * ignored, so the recap is reproducible even while the group keeps eating.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const DEFAULT_DB = 'postgresql://postgres:postgres@127.0.0.1:54329/split_food_bill_dev';

const args = parseArgs(process.argv.slice(2));
const group = args.group ?? 'local';
const year = Number(args.year ?? 2026);
const cutoffKey = args.cutoff ?? defaultCutoffKey(year);
const cutoffLabel = formatDateKey(cutoffKey);
const startKey = `${year}-01-01`;

if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffKey)) throw new Error('--cutoff must be YYYY-MM-DD');
if (!/^\d{4}$/.test(String(year))) throw new Error('--year must be a 4-digit year');
if (cutoffKey < startKey) throw new Error('--cutoff must not be before the start of --year');

const CHART_PALETTE = [
	'#527d62',
	'#bd7e57',
	'#6a83a8',
	'#ad6e86',
	'#85874d',
	'#8171a6',
	'#4e8a90',
	'#a8894a',
	'#b26d55',
	'#6473a0',
	'#99658f',
	'#769163',
	'#b09a68',
	'#768396'
];
const BRAND_GREEN = '#315e47';
const DEFAULT_MIGRATED_COLOR = '#6c8b70';

const weekdayLabels = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const monthLabels = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];

// ---------------------------------------------------------------------------
// Input loading
// ---------------------------------------------------------------------------

let source;
if (args.backup) {
	const raw = (await readFile(args.backup, 'utf8')).replace(/^\uFEFF/, '');
	const snapshot = JSON.parse(raw);
	for (const key of ['members', 'bills', 'ledger'])
		if (!Array.isArray(snapshot[key])) throw new Error(`Backup is missing "${key}"`);
	source = {
		groupName: args['group-name'] ?? 'Nhóm của bạn',
		members: snapshot.members,
		bills: snapshot.bills,
		ledger: snapshot.ledger,
		settlements: snapshot.settlements ?? []
	};
} else {
	const url = args.db ?? process.env.SUPABASE_DATABASE_URL ?? DEFAULT_DB;
	const pool = new pg.Pool({ connectionString: url });
	try {
		const docs = await pool.query(
			`select path, data from app_data.documents where path = $1 or path like $2 or path like $3 or path like $4`,
			[`groups/${group}`, `groups/${group}/members/%`, `groups/${group}/bills/%`, `groups/${group}/ledger/%`]
		);
		const settlements = await pool.query(`select data from app_data.documents where path like $1`, [
			`groups/${group}/settlements/%`
		]);
		const byPath = new Map(docs.rows.map((row) => [row.path, row.data]));
		const groupDoc = byPath.get(`groups/${group}`);
		if (!groupDoc) throw new Error(`Group "groups/${group}" was not found in ${url}`);
		const list = (prefix) =>
			docs.rows.filter((row) => row.path.startsWith(`groups/${group}/${prefix}/`)).map((row) => row.data);
		source = {
			groupName: groupDoc.name ?? 'Nhóm của bạn',
			members: list('members'),
			bills: list('bills'),
			ledger: list('ledger'),
			settlements: settlements.rows.map((row) => row.data)
		};
	} finally {
		await pool.end();
	}
}

const { groupName, members, bills, ledger } = source;
const activeMembers = members.filter((member) => member.active !== false);
const memberById = new Map(members.map((member) => [member.id, member]));

// Pick a deterministic default member: the active admin with the most
// organized bills (falls back to the first active member).
let selectedMember;
if (args.member) {
	const needle = String(args.member).trim().toLocaleLowerCase('vi');
	const matches = members.filter(
		(member) =>
			member.id === args.member ||
			member.id === `discord_${args.member}` ||
			member.name?.toLocaleLowerCase('vi') === needle
	);
	if (!matches.length) {
		const names = members.map((member) => `  - ${member.name} (${member.id})`).join('\n');
		throw new Error(`Member "${args.member}" not found. Available members:\n${names}`);
	}
	selectedMember = matches[0];
} else {
	const admins = activeMembers.filter((member) => member.role === 'admin');
	const pool = admins.length ? admins : activeMembers;
	selectedMember =
		[...pool].sort(
			(a, b) =>
				bills.filter((bill) => bill.organizer === b.id).length -
					bills.filter((bill) => bill.organizer === a.id).length ||
				(a.name ?? '').localeCompare(b.name ?? '', 'vi')
		)[0] ?? members[0];
}
if (!selectedMember) throw new Error('No members found in the group.');
const userId = selectedMember.id;

// ---------------------------------------------------------------------------
// Period filtering (Vietnam-local calendar days, cutoff inclusive)
// ---------------------------------------------------------------------------

const inWindow = (value) => {
	if (!value) return false;
	const key = localDate(value);
	return key >= startKey && key <= cutoffKey;
};

const validYearBills = bills.filter((bill) => !bill.undoneAt && inWindow(bill.date));
const cancelled = cancelledEntryIds(ledger);
const ledgerInWindow = ledger.filter((entry) => inWindow(entry.date) && !cancelled.has(entry.id));
const ledgerUpToCutoff = ledger.filter((entry) => localDate(entry.date) <= cutoffKey);

// ---------------------------------------------------------------------------
// Per-bill aggregation
// ---------------------------------------------------------------------------

const memberStats = new Map(
	activeMembers.map((member) => [
		member.id,
		{ id: member.id, name: member.name, meals: 0, share: 0, organized: 0, organizedTotal: 0 }
	])
);
const monthly = Array.from({ length: 12 }, (_, i) => ({
	month: i + 1,
	label: monthLabels[i],
	share: 0,
	meals: 0,
	groupTotal: 0
}));
const dayMap = new Map();
const dishMap = new Map();
const placeMap = new Map();
const companionMap = new Map();
const weekdayMeals = new Array(7).fill(0);

let mealsJoined = 0;
let totalShare = 0;
let organizedBills = 0;
let organizedTotal = 0;
let biggestMeal = null;

for (const bill of validYearBills) {
	const shares = individualAllocations(bill);
	const participants = [...new Set((bill.lines ?? []).map((line) => line.memberId))];
	const dateKey = localDate(bill.date);
	const monthIndex = Number(dateKey.slice(5, 7)) - 1;
	const total = Number.isFinite(bill.total) ? bill.total : 0;

	if (dateKey >= startKey && dateKey <= cutoffKey && monthIndex >= 0 && monthIndex < 12)
		monthly[monthIndex].groupTotal += total;

	for (const [memberId, amount] of shares) {
		const stats = memberStats.get(memberId);
		if (!stats) continue;
		stats.share += amount;
		if (participants.includes(memberId)) stats.meals += 1;
	}

	if (bill.organizer === userId) {
		organizedBills += 1;
		organizedTotal += total;
	}
	const organizerStats = memberStats.get(bill.organizer);
	if (organizerStats) {
		organizerStats.organized += 1;
		organizerStats.organizedTotal += total;
	}

	if (!participants.includes(userId)) continue;
	const userShare = shares.get(userId) ?? 0;
	mealsJoined += 1;
	totalShare += userShare;
	weekdayMeals[dayOfWeek(dateKey)] += 1;

	if (monthIndex >= 0 && monthIndex < 12) {
		monthly[monthIndex].share += userShare;
		monthly[monthIndex].meals += 1;
	}

	const day = dayMap.get(dateKey) ?? { date: dateKey, count: 0, amount: 0 };
	day.count += 1;
	day.amount += userShare;
	dayMap.set(dateKey, day);

	for (const line of bill.lines ?? []) {
		if (line.memberId !== userId) continue;
		const dish = cleanText(line.description) || cleanText(bill.description) || 'Món khác';
		addCount(dishMap, dish, { count: 1, total: finiteAmount(line.amount) });
		const place = extractPlace(dish) ?? extractPlace(cleanText(bill.description));
		if (place) addCount(placeMap, place, { count: 1, total: finiteAmount(line.amount) });

		if (!biggestMeal || userShare > biggestMeal.amount) {
			biggestMeal = {
				name: cleanText(bill.description) || dish,
				amount: userShare,
				date: dateKey,
				dateLabel: formatDateKey(dateKey)
			};
		}
	}

	for (const otherId of participants) {
		if (otherId === userId) continue;
		const other = memberById.get(otherId);
		if (!other) continue;
		companionMap.set(otherId, (companionMap.get(otherId) ?? 0) + 1);
	}
}

// ---------------------------------------------------------------------------
// Calendar / streaks
// ---------------------------------------------------------------------------

const days = [];
for (let key = startKey; key <= cutoffKey; key = nextDateKey(key)) {
	const entry = dayMap.get(key);
	days.push({ date: key, count: entry?.count ?? 0, amount: entry?.amount ?? 0 });
}
let longestStreak = 0;
let longestStreakRange = null;
let running = 0;
for (const day of days) {
	if (day.count > 0) {
		running += 1;
		if (running > longestStreak) {
			longestStreak = running;
			longestStreakRange = {
				start: addDaysKey(day.date, -(running - 1)),
				end: day.date
			};
		}
	} else running = 0;
}
const activeDays = days.filter((day) => day.count > 0).length;
const peakDay = days.reduce(
	(best, day) =>
		day.amount > (best?.amount ?? -1) ||
		(day.amount === (best?.amount ?? -1) && day.amount > 0 && day.count > best.count)
			? day
			: best,
	null
);
let favoriteWeekdayIndex = 0;
for (let i = 1; i < 7; i++)
	if (weekdayMeals[i] > weekdayMeals[favoriteWeekdayIndex]) favoriteWeekdayIndex = i;
const prefersMondayFirst = [1, 2, 3, 4, 5, 6, 0].find(
	(day) => weekdayMeals[day] === weekdayMeals[favoriteWeekdayIndex]
);
if (weekdayMeals[prefersMondayFirst] === weekdayMeals[favoriteWeekdayIndex])
	favoriteWeekdayIndex = prefersMondayFirst;

// ---------------------------------------------------------------------------
// Rankings, court position, payments
// ---------------------------------------------------------------------------

const statsList = [...memberStats.values()].sort(
	(a, b) => b.share - a.share || a.name.localeCompare(b.name, 'vi') || a.id.localeCompare(b.id)
);
const shareRank = Math.max(1, statsList.findIndex((entry) => entry.id === userId) + 1);
const mealsList = [...memberStats.values()].sort(
	(a, b) => b.meals - a.meals || b.share - a.share || a.name.localeCompare(b.name, 'vi')
);
const mealsRank = Math.max(1, mealsList.findIndex((entry) => entry.id === userId) + 1);

const courtRanking = courtRankingAt(activeMembers, ledgerUpToCutoff);
const court = courtRanking.find((entry) => entry.id === userId) ?? {
	rank: courtRanking.length + 1,
	rankTotal: courtRanking.length + 1,
	title: 'Thành viên',
	tier: 'commoner',
	credit: netBalance(ledgerUpToCutoff, userId),
	id: userId
};
const podium = courtRanking.slice(0, 3).map((entry) => {
	const index = activeMembers.findIndex((member) => member.id === entry.id);
	return {
		id: entry.id,
		name: entry.name ?? entry.id,
		initials: initialsOf(entry.name ?? entry.id),
		color:
			entry.id === userId
				? BRAND_GREEN
				: index >= 0
					? CHART_PALETTE[index % CHART_PALETTE.length]
					: BRAND_GREEN,
		rank: entry.rank,
		title: entry.title,
		credit: entry.credit,
		isUser: entry.id === userId
	};
});

const userPayments = ledgerInWindow.filter(
	(entry) =>
		entry.type === 'payment' &&
		entry.from === userId &&
		entry.to !== userId &&
		entry.source !== 'bill' &&
		entry.source !== 'settlement'
);
const paymentsCount = userPayments.length;
const paymentsTotal = userPayments.reduce((sum, entry) => sum + finiteAmount(entry.amount), 0);

// ---------------------------------------------------------------------------
// Output shaping
// ---------------------------------------------------------------------------

const monthPeak = monthly.reduce(
	(best, entry) =>
		entry.share > best.share || (entry.share === best.share && entry.meals > best.meals) ? entry : best,
	monthly[0]
);
const firstActiveMonth = monthly.find((entry) => entry.meals > 0 || entry.share > 0);
const lastActiveMonth = [...monthly].reverse().find((entry) => entry.meals > 0 || entry.share > 0);
const activeMonths = monthly.filter((entry) => entry.share > 0 || entry.meals > 0).length;

const topDishes = [...dishMap.entries()]
	.map(([name, value]) => ({
		name,
		count: value.count,
		total: value.total,
		percent: mealsJoined ? value.count / mealsJoined : 0
	}))
	.sort((a, b) => b.count - a.count || b.total - a.total || a.name.localeCompare(b.name, 'vi'))
	.slice(0, 3);

const topPlaces = [...placeMap.entries()]
	.map(([name, value]) => ({ name, count: value.count, total: value.total }))
	.filter((place) => place.count >= 2)
	.sort((a, b) => b.count - a.count || b.total - a.total || a.name.localeCompare(b.name, 'vi'))
	.slice(0, 3);

const companionMembers = activeMembers.map((member, index) => ({
	member,
	color: member.id === userId ? memberColor(member, index) : CHART_PALETTE[index % CHART_PALETTE.length]
}));
const colorById = new Map(companionMembers.map((entry) => [entry.member.id, entry.color]));
const topCompanions = [...companionMap.entries()]
	.sort(
		(a, b) =>
			b[1] - a[1] || (memberById.get(a[0])?.name ?? '').localeCompare(memberById.get(b[0])?.name ?? '', 'vi')
	)
	.slice(0, 3)
	.map(([memberId, sharedBills]) => {
		const member = memberById.get(memberId);
		return {
			id: memberId,
			name: member?.name ?? memberId,
			initials: initialsOf(member?.name ?? memberId),
			color: colorById.get(memberId) ?? '#6e7865',
			sharedBills
		};
	});
const totalCompanions = companionMap.size;

const persona = choosePersona({
	organizedBills,
	organizedTotal,
	mealsJoined,
	mealsRank,
	shareRank,
	totalShare,
	topCompanionShared: topCompanions[0]?.sharedBills ?? 0,
	weekdayLabel: weekdayLabels[favoriteWeekdayIndex],
	cutoffLabel
});

const selectedIndex = activeMembers.findIndex((member) => member.id === userId);
const recap = {
	meta: {
		appName: 'Chia tiền ăn',
		groupName,
		year,
		cutoffDate: cutoffKey,
		cutoffLabel,
		windowStart: startKey,
		generatedAt: new Date().toISOString(),
		source: args.backup ? `backup:${path.basename(args.backup)}` : `db:${group}`,
		memberCount: activeMembers.length,
		groupBills: validYearBills.length,
		groupTotal: validYearBills.reduce((sum, bill) => sum + finiteAmount(bill.total), 0),
		activeMonths,
		firstActiveMonth: firstActiveMonth
			? { month: firstActiveMonth.month, label: firstActiveMonth.label }
			: null,
		lastActiveMonth: lastActiveMonth ? { month: lastActiveMonth.month, label: lastActiveMonth.label } : null
	},
	user: {
		id: userId,
		name: selectedMember.name ?? 'Thành viên',
		initials: initialsOf(selectedMember.name ?? '?'),
		color: selectedIndex >= 0 ? memberColor(selectedMember, selectedIndex) : BRAND_GREEN,
		role: selectedMember.role === 'admin' ? 'Quản trị viên' : 'Thành viên'
	},
	summary: {
		mealsJoined,
		mealsRank,
		mealsRankTotal: activeMembers.length,
		totalShare,
		averagePerMeal: mealsJoined ? Math.round(totalShare / mealsJoined) : 0,
		organizedBills,
		organizedTotal,
		shareRank,
		shareRankTotal: activeMembers.length,
		groupBills: validYearBills.length,
		activeDays
	},
	monthly: monthly.map((entry) => ({
		...entry,
		shareRatio: monthPeak.share > 0 ? entry.share / monthPeak.share : 0
	})),
	peakMonth: {
		month: monthPeak.month,
		label: monthPeak.label,
		share: monthPeak.share,
		meals: monthPeak.meals
	},
	topDishes,
	topPlaces,
	topCompanions,
	totalCompanions,
	calendar: {
		startDate: startKey,
		cutoffDate: cutoffKey,
		// Calendar year layout: 1 Jan through 31 Dec so week columns stay valid even after cutoff.
		days: days.length ? days : [],
		activeDays,
		longestStreak,
		longestStreakRange,
		favoriteWeekday: { index: favoriteWeekdayIndex, label: weekdayLabels[favoriteWeekdayIndex] },
		weekdayCounts: weekdayMeals,
		peakDay:
			peakDay && peakDay.amount > 0
				? {
						date: peakDay.date,
						label: formatDateKey(peakDay.date),
						amount: peakDay.amount,
						count: peakDay.count
					}
				: null,
		biggestMeal
	},
	payments: {
		count: paymentsCount,
		total: paymentsTotal,
		rank: court.rank,
		rankTotal: court.rankTotal,
		title: court.title,
		tier: court.tier,
		netBalance: court.credit,
		podium
	},
	persona
};

const outArg = args.out;
const bundledOut = path.join(projectRoot, 'src', 'data', 'recap.json');
await mkdir(path.dirname(bundledOut), { recursive: true });
await writeFile(bundledOut, JSON.stringify(recap, null, '\t') + '\n', 'utf8');
if (outArg) {
	const dataOut = path.resolve(outArg);
	await mkdir(path.dirname(dataOut), { recursive: true });
	await writeFile(dataOut, JSON.stringify(recap, null, '\t') + '\n', 'utf8');
	console.log(`  Extra copy: ${path.relative(projectRoot, dataOut)}`);
}

console.log(`Recap written for ${recap.user.name} (${groupName})`);
console.log(`  Window: ${startKey} → ${cutoffKey} (Asia/Ho_Chi_Minh, inclusive)`);
console.log(
	`  Meals: ${mealsJoined} · share: ${formatVnd(totalShare)} · organized: ${organizedBills} bills / ${formatVnd(organizedTotal)}`
);
console.log(`  Bundled: ${path.relative(projectRoot, bundledOut)}`);

if (args.list) {
	console.log('\nActive members in 2026:');
	for (const entry of [...statsList].sort((a, b) => b.meals - a.meals || b.share - a.share))
		console.log(
			`  - ${entry.name} (${entry.id}): ${entry.meals} bữa · ${formatVnd(entry.share)} · ${entry.organized} hóa đơn đứng tên`
		);
}

// ---------------------------------------------------------------------------
// Helpers (self-contained copies of the app's domain rules)
// ---------------------------------------------------------------------------

function parseArgs(argv) {
	const parsed = {};
	for (let i = 0; i < argv.length; i++) {
		const token = argv[i];
		if (!token.startsWith('--')) continue;
		const [rawKey, inline] = token.slice(2).split('=');
		const key = rawKey;
		if (inline !== undefined) parsed[key] = inline;
		else if (argv[i + 1] && !argv[i + 1].startsWith('--')) parsed[key] = argv[++i];
		else parsed[key] = true;
	}
	return parsed;
}

function localDate(value) {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Asia/Ho_Chi_Minh',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date(value));
}

/** min(today in Vietnam, 31 December of the recap year) */
function defaultCutoffKey(year) {
	const today = localDate(new Date());
	const endOfYear = `${year}-12-31`;
	return today < endOfYear ? today : endOfYear;
}

function formatDateKey(key) {
	const [y, m, d] = key.split('-');
	return `${d}/${m}/${y}`;
}

function addDaysKey(key, amount) {
	const date = new Date(`${key}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + amount);
	return date.toISOString().slice(0, 10);
}

function nextDateKey(key) {
	return addDaysKey(key, 1);
}

function dayOfWeek(key) {
	return new Date(`${key}T00:00:00Z`).getUTCDay();
}

function finiteAmount(value) {
	return Number.isFinite(value) ? value : 0;
}

function cleanText(value) {
	return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function extractPlace(description) {
	if (!description) return null;
	const matches = [...description.matchAll(/\s(?:ở|tại)\s+(.+)$/giu)];
	if (!matches.length) return null;
	const place = cleanText(matches[matches.length - 1][1]).replace(/[.,;:!?]+$/u, '');
	return place.length >= 2 ? place : null;
}

function addCount(map, name, delta) {
	const existing = map.get(name);
	if (existing) {
		existing.count += delta.count;
		existing.total += delta.total;
	} else map.set(name, { count: delta.count, total: delta.total });
}

function splitAmount(total, weights) {
	if (
		!Number.isSafeInteger(total) ||
		total <= 0 ||
		!weights.length ||
		weights.some((value) => !Number.isFinite(value) || value < 0) ||
		weights.reduce((a, b) => a + b, 0) <= 0
	)
		return weights.map(() => 0);
	const sum = weights.reduce((a, b) => a + b, 0);
	const raw = weights.map((weight) => (total * weight) / sum);
	const result = raw.map(Math.floor);
	const order = raw
		.map((value, index) => ({ fraction: value - result[index], index }))
		.sort((a, b) => b.fraction - a.fraction);
	const remainder = total - result.reduce((a, b) => a + b, 0);
	for (let i = 0; i < remainder; i++) result[order[i].index]++;
	return result;
}

/** Mirrors src/lib/domain/calendar.ts#individualAllocations. */
function individualAllocations(bill) {
	const allocations = new Map();
	const lines = (bill.lines ?? []).filter((line) => Number.isFinite(line.amount));
	const ids = [...new Set(lines.map((line) => line.memberId))];
	if (!ids.length || !Number.isSafeInteger(bill.total)) return allocations;
	if (lines.reduce((sum, line) => sum + line.amount, 0) === bill.total) {
		for (const line of lines)
			allocations.set(line.memberId, (allocations.get(line.memberId) ?? 0) + line.amount);
		return allocations;
	}
	splitAmount(
		bill.total,
		ids.map(() => 1)
	).forEach((share, index) => allocations.set(ids[index], share));
	return allocations;
}

function cancelledEntryIds(entries) {
	const ids = new Set();
	for (const entry of entries)
		if (entry.source === 'reversal') {
			ids.add(entry.id);
			ids.add(entry.id.replace(/-undo$/, ''));
		}
	return ids;
}

function netBalance(entries, memberId) {
	return entries.reduce((sum, entry) => {
		const sign = entry.type === 'debt' ? 1 : -1;
		return (
			sum +
			(entry.to === memberId ? sign * entry.amount : 0) -
			(entry.from === memberId ? sign * entry.amount : 0)
		);
	}, 0);
}

/** Mirrors src/lib/domain/leaderboard.ts#courtRanking, evaluated at the cutoff. */
function courtRankingAt(active, entries) {
	const positions = active
		.map((member) => ({ id: member.id, name: member.name, credit: netBalance(entries, member.id) }))
		.sort(
			(a, b) =>
				b.credit - a.credit || (a.name ?? '').localeCompare(b.name ?? '', 'vi') || a.id.localeCompare(b.id)
		);
	let rank = 1;
	return positions.map((position, index) => {
		if (index && position.credit !== positions[index - 1].credit) rank = index + 1;
		const tier =
			position.credit > 0
				? rank === 1
					? 'sovereign'
					: 'noble'
				: position.credit === 0
					? 'commoner'
					: 'servant';
		const title =
			tier === 'sovereign'
				? 'Quân vương'
				: tier === 'noble'
					? rank === 2
						? 'Công tước'
						: rank === 3
							? 'Hầu tước'
							: 'Quý tộc'
					: tier === 'commoner'
						? 'Thường dân'
						: 'Nô bộc';
		return { ...position, rank, rankTotal: positions.length, title, tier };
	});
}

function memberColor(member) {
	if (member.color && member.color !== DEFAULT_MIGRATED_COLOR) return member.color;
	return BRAND_GREEN;
}

function initialsOf(name) {
	const words = String(name).trim().split(/\s+/).filter(Boolean);
	if (!words.length) return '?';
	return words
		.slice(-2)
		.map((word) => word[0])
		.join('')
		.toLocaleUpperCase('vi');
}

function formatVnd(value) {
	return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

function choosePersona({
	organizedBills,
	organizedTotal,
	mealsJoined,
	mealsRank,
	shareRank,
	totalShare,
	topCompanionShared,
	cutoffLabel
}) {
	if (organizedBills >= 15 || organizedTotal >= 15_000_000) {
		return {
			id: 'feast-king',
			title: 'Trùm bao ăn',
			subtitle: 'Người rút ví trước cả hội',
			description: `${organizedBills} hóa đơn đứng tên · ${formatVnd(organizedTotal)} ứng trước cho cả nhóm`,
			accent: 'gold'
		};
	}
	if (mealsRank === 1 || mealsJoined >= 40) {
		return {
			id: 'table-legend',
			title: 'Thánh ăn cùng',
			subtitle: 'Bàn nào cũng có mặt',
			description: `${mealsJoined} bữa ăn trong năm · ${formatVnd(totalShare)} tiền phần của bạn`,
			accent: 'green'
		};
	}
	if (shareRank === 1) {
		return {
			id: 'big-spender',
			title: 'Đại gia bàn ăn',
			subtitle: 'Chi mạnh tay nhất hội',
			description: `${formatVnd(totalShare)} tiền ăn · hạng #1 chi tiêu năm ${cutoffLabel.slice(-4)}`,
			accent: 'gold'
		};
	}
	if (topCompanionShared >= 15) {
		return {
			id: 'social-soul',
			title: 'Linh hồn bàn nhậu',
			subtitle: 'Đi đâu cũng có bạn đồng hành',
			description: `${topCompanionShared} bữa chung với người bạn thân nhất · ${mealsJoined} bữa tổng cộng`,
			accent: 'green'
		};
	}
	return {
		id: 'steady-member',
		title: 'Thành viên thủy chung',
		subtitle: 'Ăn đều, chia đều, vui đều',
		description: `${mealsJoined} bữa ăn · ${formatVnd(totalShare)} tiền phần của bạn`,
		accent: 'green'
	};
}
