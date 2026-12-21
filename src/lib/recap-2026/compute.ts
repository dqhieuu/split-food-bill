import { individualAllocations } from '$lib/domain/calendar';
import { courtRanking } from '$lib/domain/leaderboard';
import { cancelledEntryIds, localDate, netBalance } from '$lib/domain/ledger';
import type { AppState, Member } from '$lib/domain/types';
import { getRecapCutoffDate, RECAP_START_DATE, RECAP_YEAR } from './config';
import type { RecapData } from './types';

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
const WEEKDAY_LABELS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const MONTH_LABELS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];

export type BuildRecapOptions = {
	year?: number;
	startDate?: string;
	cutoffDate?: string;
	generatedAt?: string;
	now?: Date;
};

/**
 * Builds the exact same recap structure as `recap-2026/scripts/build-recap.mjs`,
 * directly from the group state already loaded in the browser.
 *
 * Everything is computed locally; nothing is uploaded. The window ends at the
 * end of `cutoffDate` in Asia/Ho_Chi_Minh — by default min(today, 31 December
 * of the recap year), so it updates daily until the year ends and then freezes.
 */
export function buildRecap(
	state: AppState,
	actorId: string,
	groupName: string,
	options: BuildRecapOptions = {}
): RecapData | null {
	const year = options.year ?? RECAP_YEAR;
	const startKey = options.startDate ?? (year === RECAP_YEAR ? RECAP_START_DATE : `${year}-01-01`);
	const cutoffKey = options.cutoffDate ?? getRecapCutoffDate(options.now ?? new Date(), year);
	const selectedMember = state.members.find((member) => member.id === actorId);
	if (!selectedMember) return null;

	const members = state.members;
	const bills = state.bills;
	const ledger = state.ledger;
	const activeMembers = members.filter((member) => member.active !== false);
	const memberById = new Map(members.map((member) => [member.id, member]));

	const inWindow = (value?: string) => {
		if (!value) return false;
		const key = localDate(value);
		return key >= startKey && key <= cutoffKey;
	};

	const validYearBills = bills.filter((bill) => !bill.undoneAt && inWindow(bill.date));
	const cancelled = cancelledEntryIds(ledger);
	const ledgerInWindow = ledger.filter((entry) => inWindow(entry.date) && !cancelled.has(entry.id));
	const ledgerUpToCutoff = ledger.filter((entry) => localDate(entry.date) <= cutoffKey);

	const memberStats = new Map(
		activeMembers.map((member) => [
			member.id,
			{ id: member.id, name: member.name, meals: 0, share: 0, organized: 0, organizedTotal: 0 }
		])
	);
	const monthly = Array.from({ length: 12 }, (_, index) => ({
		month: index + 1,
		label: MONTH_LABELS[index],
		share: 0,
		meals: 0,
		groupTotal: 0
	}));
	const dayMap = new Map<string, { date: string; count: number; amount: number }>();
	const dishMap = new Map<string, { count: number; total: number }>();
	const placeMap = new Map<string, { count: number; total: number }>();
	const companionMap = new Map<string, number>();
	const weekdayMeals = new Array<number>(7).fill(0);

	let mealsJoined = 0;
	let totalShare = 0;
	let organizedBills = 0;
	let organizedTotal = 0;
	let biggestMeal: { name: string; amount: number; date: string; dateLabel: string } | null = null;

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

		if (bill.organizer === actorId) {
			organizedBills += 1;
			organizedTotal += total;
		}
		const organizerStats = memberStats.get(bill.organizer);
		if (organizerStats) {
			organizerStats.organized += 1;
			organizerStats.organizedTotal += total;
		}

		if (!participants.includes(actorId)) continue;
		const userShare = shares.get(actorId) ?? 0;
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
			if (line.memberId !== actorId) continue;
			const dish = cleanText(line.description) || cleanText(bill.description) || 'Món khác';
			addCount(dishMap, dish, 1, finiteAmount(line.amount));
			const place = extractPlace(dish) ?? extractPlace(cleanText(bill.description));
			if (place) addCount(placeMap, place, 1, finiteAmount(line.amount));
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
			if (otherId === actorId) continue;
			if (!memberById.has(otherId)) continue;
			companionMap.set(otherId, (companionMap.get(otherId) ?? 0) + 1);
		}
	}

	const days: Array<{ date: string; count: number; amount: number }> = [];
	for (let key = startKey; key <= cutoffKey; key = nextDateKey(key)) {
		const entry = dayMap.get(key);
		days.push({ date: key, count: entry?.count ?? 0, amount: entry?.amount ?? 0 });
	}
	let longestStreak = 0;
	let longestStreakRange: { start: string; end: string } | null = null;
	let running = 0;
	for (const day of days) {
		if (day.count > 0) {
			running += 1;
			if (running > longestStreak) {
				longestStreak = running;
				longestStreakRange = { start: addDaysKey(day.date, -(running - 1)), end: day.date };
			}
		} else running = 0;
	}
	const activeDays = days.filter((day) => day.count > 0).length;
	const peakDay = days.reduce<{ date: string; count: number; amount: number } | null>(
		(best, day) =>
			day.amount > (best?.amount ?? -1) ||
			(day.amount === (best?.amount ?? -1) && day.amount > 0 && day.count > (best?.count ?? 0))
				? day
				: best,
		null
	);
	let favoriteWeekdayIndex = 0;
	for (let index = 1; index < 7; index++)
		if (weekdayMeals[index] > weekdayMeals[favoriteWeekdayIndex]) favoriteWeekdayIndex = index;
	const mondayFirst = [1, 2, 3, 4, 5, 6, 0].find(
		(day) => weekdayMeals[day] === weekdayMeals[favoriteWeekdayIndex]
	);
	if (mondayFirst !== undefined && weekdayMeals[mondayFirst] === weekdayMeals[favoriteWeekdayIndex])
		favoriteWeekdayIndex = mondayFirst;

	const statsList = [...memberStats.values()].sort(
		(a, b) => b.share - a.share || a.name.localeCompare(b.name, 'vi') || a.id.localeCompare(b.id)
	);
	const shareRank = Math.max(1, statsList.findIndex((entry) => entry.id === actorId) + 1);
	const mealsList = [...memberStats.values()].sort(
		(a, b) => b.meals - a.meals || b.share - a.share || a.name.localeCompare(b.name, 'vi')
	);
	const mealsRank = Math.max(1, mealsList.findIndex((entry) => entry.id === actorId) + 1);

	const courtRankingList = courtRanking(activeMembers, ledgerUpToCutoff);
	const courtEntry = courtRankingList.find((entry) => entry.member.id === actorId);
	const court = courtEntry
		? { ...courtEntry, rankTotal: courtRankingList.length }
		: {
				rank: courtRankingList.length + 1,
				rankTotal: courtRankingList.length + 1,
				title: 'Thành viên',
				tier: 'commoner' as const,
				credit: netBalance(ledgerUpToCutoff, actorId),
				member: selectedMember
			};
	const podium = courtRankingList.slice(0, 3).map((entry) => {
		const index = activeMembers.findIndex((member) => member.id === entry.member.id);
		return {
			id: entry.member.id,
			name: entry.member.name ?? entry.member.id,
			initials: initialsOf(entry.member.name ?? entry.member.id),
			color:
				entry.member.id === actorId
					? BRAND_GREEN
					: index >= 0
						? CHART_PALETTE[index % CHART_PALETTE.length]
						: BRAND_GREEN,
			rank: entry.rank,
			title: entry.title,
			credit: entry.credit,
			isUser: entry.member.id === actorId
		};
	});

	const userPayments = ledgerInWindow.filter(
		(entry) =>
			entry.type === 'payment' &&
			entry.from === actorId &&
			entry.to !== actorId &&
			entry.source !== 'bill' &&
			entry.source !== 'settlement'
	);
	const paymentsCount = userPayments.length;
	const paymentsTotal = userPayments.reduce((sum, entry) => sum + finiteAmount(entry.amount), 0);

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

	const colorById = new Map(
		activeMembers.map((member, index) => [
			member.id,
			member.id === actorId ? memberColor(member) : CHART_PALETTE[index % CHART_PALETTE.length]
		])
	);
	if (!colorById.has(actorId)) colorById.set(actorId, memberColor(selectedMember));
	const topCompanions = [...companionMap.entries()]
		.sort(
			(a, b) =>
				b[1] - a[1] ||
				(memberById.get(a[0])?.name ?? '').localeCompare(memberById.get(b[0])?.name ?? '', 'vi')
		)
		.slice(0, 3)
		.map(([memberId, sharedBills]) => {
			const member = memberById.get(memberId);
			return {
				id: memberId,
				name: member?.name ?? memberId,
				initials: initialsOf(member?.name ?? memberId),
				color: memberId === actorId ? BRAND_GREEN : (colorById.get(memberId) ?? '#6e7865'),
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
		topCompanionShared: topCompanions[0]?.sharedBills ?? 0
	});

	const groupTotal = validYearBills.reduce((sum, bill) => sum + finiteAmount(bill.total), 0);
	return {
		meta: {
			appName: 'Chia tiền ăn',
			groupName: groupName || 'Nhóm của bạn',
			year,
			cutoffDate: cutoffKey,
			cutoffLabel: formatDateKey(cutoffKey),
			windowStart: startKey,
			generatedAt: options.generatedAt ?? new Date().toISOString(),
			source: 'device',
			memberCount: activeMembers.length,
			groupBills: validYearBills.length,
			groupTotal,
			activeMonths,
			firstActiveMonth: firstActiveMonth
				? { month: firstActiveMonth.month, label: firstActiveMonth.label }
				: null,
			lastActiveMonth: lastActiveMonth ? { month: lastActiveMonth.month, label: lastActiveMonth.label } : null
		},
		user: {
			id: actorId,
			name: selectedMember.name ?? 'Thành viên',
			initials: initialsOf(selectedMember.name ?? '?'),
			color: memberColor(selectedMember),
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
			days,
			activeDays,
			longestStreak,
			longestStreakRange,
			favoriteWeekday: { index: favoriteWeekdayIndex, label: WEEKDAY_LABELS[favoriteWeekdayIndex] },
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
}

function formatDateKey(key: string) {
	const [y, m, d] = key.split('-');
	return `${d}/${m}/${y}`;
}

function addDaysKey(key: string, amount: number) {
	const date = new Date(`${key}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + amount);
	return date.toISOString().slice(0, 10);
}

function nextDateKey(key: string) {
	return addDaysKey(key, 1);
}

function dayOfWeek(key: string) {
	return new Date(`${key}T00:00:00Z`).getUTCDay();
}

function finiteAmount(value: number | undefined) {
	return Number.isFinite(value) ? (value as number) : 0;
}

function cleanText(value: unknown) {
	return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function extractPlace(description: string) {
	if (!description) return null;
	const matches = [...description.matchAll(/\s(?:ở|tại)\s+(.+)$/giu)];
	if (!matches.length) return null;
	const place = cleanText(matches[matches.length - 1][1]).replace(/[.,;:!?]+$/u, '');
	return place.length >= 2 ? place : null;
}

function addCount(
	map: Map<string, { count: number; total: number }>,
	name: string,
	count: number,
	total: number
) {
	const existing = map.get(name);
	if (existing) {
		existing.count += count;
		existing.total += total;
	} else map.set(name, { count, total });
}

function memberColor(member: Pick<Member, 'color'>) {
	if (member.color && member.color !== DEFAULT_MIGRATED_COLOR) return member.color;
	return BRAND_GREEN;
}

function initialsOf(name: string) {
	const words = String(name).trim().split(/\s+/).filter(Boolean);
	if (!words.length) return '?';
	return words
		.slice(-2)
		.map((word) => word[0])
		.join('')
		.toLocaleUpperCase('vi');
}

function formatVnd(value: number) {
	return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} ₫`;
}

function choosePersona(input: {
	organizedBills: number;
	organizedTotal: number;
	mealsJoined: number;
	mealsRank: number;
	shareRank: number;
	totalShare: number;
	topCompanionShared: number;
}): RecapData['persona'] {
	const {
		organizedBills,
		organizedTotal,
		mealsJoined,
		mealsRank,
		shareRank,
		totalShare,
		topCompanionShared
	} = input;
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
			description: `${formatVnd(totalShare)} tiền ăn · hạng #1 chi tiêu năm ${RECAP_YEAR}`,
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
