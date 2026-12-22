import { describe, expect, it } from 'vitest';
import {
	discountShares,
	equalShares,
	netBalance,
	pairBalance,
	roundUpTo,
	settlementPlan,
	shortCurrency
} from '../../src/lib/domain/ledger';
import { createDemoState } from '../../src/lib/domain/seed';
import { toLunar } from '../../src/lib/domain/lunar';
import { calendarMonth, consecutiveEatingRanges, severityHue } from '../../src/lib/domain/calendar';
import type { Bill, LedgerEntry } from '../../src/lib/domain/types';

describe('bill splitting', () => {
	it('rounds equal shares up so the payer never receives less', () => {
		expect(roundUpTo(3456, 2)).toBe(3500);
		expect(roundUpTo(3400, 2)).toBe(3400);
		expect(roundUpTo(3456, 0)).toBe(3456);
		expect(roundUpTo(3456.2, 0)).toBe(3457);
		const shares = equalShares(100000, 3, 2);
		expect(shares).toEqual([33400, 33400, 33400]);
		expect(shares.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(100000);
		expect(equalShares(0, 2, 2)).toEqual([0, 0]);
	});

	it('scales listed prices to the discounted total with the last person absorbing rounding', () => {
		expect(discountShares([45000, 35000, 20000], 80000)).toEqual([36000, 28000, 16000]);
		const uneven = discountShares([33333, 33333, 33334], 70001);
		expect(uneven).toEqual([23333, 23333, 23335]);
		expect(uneven.reduce((a, b) => a + b, 0)).toBe(70001);
		expect(uneven.every(Number.isInteger)).toBe(true);
		expect(discountShares([20000, 20000, 0], 10001)).toEqual([5001, 5000, 0]);
		expect(discountShares([30000, 30000, 30000, 0], 70000)).toEqual([23333, 23333, 23334, 0]);
		expect(discountShares([10000, 20000], 0)).toEqual([10000, 20000]);
	});

	it('rounds discounted shares up independently at the selected step', () => {
		expect(discountShares([45000, 35000, 20000], 80001, 3)).toEqual([37000, 29000, 17000]);
		expect(discountShares([45000, 35000, 20000], 80001, 2)).toEqual([36100, 28100, 16100]);
		expect(discountShares([45000, 35000, 20000], 80000, 3)).toEqual([36000, 28000, 16000]);
		expect(discountShares([45000, 35000, 20000], 80001, 0)).toEqual([36000, 28000, 16001]);
	});

	it('keeps no-round equal splits exact by assigning the remainder to the last person', () => {
		expect(equalShares(100000, 3, 0)).toEqual([33333, 33333, 33334]);
		expect(equalShares(100001, 3, 0)).toEqual([33334, 33334, 33333]);
		expect(equalShares(100002, 3, 0)).toEqual([33334, 33334, 33334]);
		expect(equalShares(100001, 1, 0)).toEqual([100001]);
	});

	it('formats compact amounts without decimals', () => {
		expect(shortCurrency(1_550_000)).toBe('1.550k ₫');
		expect(shortCurrency(0)).toBe('0 ₫');
	});
});

describe('debt simplification (Proof-of-Anti-Stake)', () => {
	it('zeroes pairs, routes debtors through the lowest net position and preserves every net', () => {
		const state = createDemoState(new Date('2026-10-25T12:00:00.000Z'));
		const before = Object.fromEntries(state.members.map((m) => [m.id, netBalance(state.ledger, m.id)]));
		const plan = settlementPlan(state);
		expect(plan.hub).toBe(Object.entries(before).sort((a, b) => a[1] - b[1])[0][0]);
		const ledger: LedgerEntry[] = [
			...state.ledger,
			...plan.entries.map((entry, i) => ({
				...entry,
				id: `s-${i}`,
				date: '2026-10-26T00:00:00.000Z',
				creator: 'an',
				reference: 's'
			}))
		];
		for (const member of state.members) {
			expect(netBalance(ledger, member.id)).toBe(before[member.id]);
			for (const other of state.members)
				if (other.id !== member.id && member.id !== plan.hub && other.id !== plan.hub)
					expect(pairBalance(ledger, member.id, other.id)).toBe(0);
		}
		expect(plan.entries.some((e) => e.from === e.to)).toBe(false);
	});
});

describe('lunar calendar', () => {
	it('matches known Tết and mid-autumn dates', () => {
		expect(toLunar(17, 2, 2026)).toEqual({ day: 1, month: 1, year: 2026, leap: false });
		expect(toLunar(29, 1, 2025)).toEqual({ day: 1, month: 1, year: 2025, leap: false });
		expect(toLunar(25, 9, 2026)).toMatchObject({ day: 15, month: 8 });
		expect(toLunar(16, 2, 2026)).toMatchObject({ day: 29, month: 12, year: 2025 });
	});
	it('flags the 2025 leap sixth month', () => {
		expect(toLunar(25, 7, 2025)).toMatchObject({ day: 1, month: 6, leap: true });
	});
});

describe('spending calendar month', () => {
	const bill = (id: string, date: string, total: number, organizer = 'an'): Bill => ({
		id,
		organizer,
		description: `Bữa ${id}`,
		date,
		lines: [],
		total,
		discordNotification: false,
		memberNames: { an: 'Minh An', linh: 'Thảo Linh' }
	});
	const name = (b: Bill) => b.memberNames?.[b.organizer] ?? b.organizer;
	const bills = [
		bill('a', '2026-10-05T06:00:00.000Z', 100000),
		bill('b', '2026-10-05T05:00:00.000Z', 400000, 'linh'),
		bill('c', '2026-10-20T05:00:00.000Z', 200000),
		bill('d', '2026-09-30T05:00:00.000Z', 900000)
	];

	it('maps severity from green (cheap) through yellow to red (most expensive)', () => {
		expect(severityHue(0)).toBe(142);
		expect(severityHue(0.5)).toBe(71);
		expect(severityHue(1)).toBe(0);
		expect(severityHue(2)).toBe(0);
	});

	it('groups a month by local day, scaled to its largest bill and busiest day', () => {
		const month = calendarMonth(bills, '2026-10', name);
		expect(month.maxBill).toBe(400000);
		expect(month.maxDayTotal).toBe(500000);
		expect(month.monthTotal).toBe(700000);
		expect(month.days.get('2026-10-05')!.map((b) => [b.id, b.payer, b.ratio])).toEqual([
			['b', 'Thảo Linh', 1],
			['a', 'Minh An', 0.25]
		]);
		expect(month.days.has('2026-09-30')).toBe(false);
	});

	it('rescales when filtered to one payer', () => {
		const month = calendarMonth(bills, '2026-10', name, 'an');
		expect(month.maxBill).toBe(200000);
		expect(month.days.get('2026-10-05')!.map((b) => b.id)).toEqual(['a']);
		expect(month.monthTotal).toBe(300000);
	});
});

describe('consecutive eating ranges', () => {
	const on = (...dates: string[]) => dates.map((date) => ({ date }));

	it('keeps ranges of at least five consecutive days and ignores shorter runs', () => {
		expect(
			consecutiveEatingRanges(
				on(
					'2026-10-01',
					'2026-10-02',
					'2026-10-03',
					'2026-10-04',
					'2026-10-05',
					'2026-10-08',
					'2026-10-09',
					'2026-10-10',
					'2026-10-11'
				)
			)
		).toEqual([{ start: '2026-10-01', end: '2026-10-05', days: 5 }]);
	});

	it('merges consecutive days across month and year boundaries', () => {
		expect(
			consecutiveEatingRanges(on('2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03'))
		).toEqual([{ start: '2026-10-30', end: '2026-11-03', days: 5 }]);
		expect(
			consecutiveEatingRanges(on('2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'))
		).toEqual([{ start: '2026-12-30', end: '2027-01-03', days: 5 }]);
	});

	it('deduplicates multiple bills on the same day and keeps separate long ranges', () => {
		expect(
			consecutiveEatingRanges(
				on(
					'2026-10-01',
					'2026-10-01',
					'2026-10-02',
					'2026-10-03',
					'2026-10-04',
					'2026-10-05',
					'2026-10-10',
					'2026-10-11',
					'2026-10-12',
					'2026-10-13',
					'2026-10-14',
					'2026-10-15'
				)
			)
		).toEqual([
			{ start: '2026-10-01', end: '2026-10-05', days: 5 },
			{ start: '2026-10-10', end: '2026-10-15', days: 6 }
		]);
	});
});
