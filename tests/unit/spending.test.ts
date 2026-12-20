import { describe, expect, it } from 'vitest';
import {
	cumulativePayerPayments,
	dailyPayerPaymentEvents,
	personalPaymentHistory,
	spendingWindow
} from '../../src/lib/domain/spending';
import { calendarMonth, spendingPercentageColor } from '../../src/lib/domain/calendar';
import type { Bill, LedgerEntry } from '../../src/lib/domain/types';

const bill = (id: string, date: string, total: number): Bill => ({
	id,
	date,
	total,
	organizer: 'an',
	description: id,
	discordNotification: false,
	lines: [{ memberId: 'linh', amount: total, description: id, note: '' }]
});

describe('spending windows', () => {
	it('groups Vietnam-local days and fills missing days with zero', () => {
		const window = spendingWindow(
			[
				bill('before-midnight', '2026-10-25T16:59:00Z', 100),
				bill('after-midnight', '2026-10-25T17:00:00Z', 200)
			],
			'day',
			0,
			'2026-10-26'
		);
		expect(window.buckets).toHaveLength(7);
		expect(window.buckets.at(-2)?.value).toBe(100);
		expect(window.buckets.at(-1)?.value).toBe(200);
		expect(window.buckets[0].value).toBe(0);
	});
	it('starts weeks on Monday across month and year boundaries', () => {
		const window = spendingWindow(
			[
				bill('sunday', '2026-12-27T05:00:00Z', 100),
				bill('monday', '2026-12-28T05:00:00Z', 200),
				bill('sunday-again', '2027-01-03T05:00:00Z', 300),
				bill('next-monday', '2027-01-04T05:00:00Z', 400)
			],
			'week',
			0,
			'2027-01-03'
		);
		expect(window.buckets.at(-1)).toMatchObject({
			key: '2026-12-28',
			end: '2027-01-04',
			value: 500,
			current: true
		});
		expect(window.buckets.at(-2)?.value).toBe(100);
	});
	it('pages contiguous complete windows without gaps or overlap in all granularities', () => {
		for (const granularity of ['day', 'week', 'month'] as const) {
			const current = spendingWindow([], granularity, 0, '2028-03-01');
			const previous = spendingWindow([], granularity, 1, '2028-03-01');
			expect(previous.buckets.at(-1)?.end).toBe(current.start);
			expect(previous.buckets.some((bucket) => bucket.current)).toBe(false);
		}
		const months = spendingWindow([bill('leap-day', '2028-02-29T05:00:00Z', 100)], 'month', 0, '2028-03-01');
		expect(months.buckets.at(-2)).toMatchObject({ key: '2028-02-01', end: '2028-03-01', value: 100 });
	});
	it('computes personal spending from the selected member share across bills', () => {
		const shared: Bill = {
			id: 'shared',
			date: '2026-10-10T05:00:00Z',
			total: 100000,
			organizer: 'an',
			description: 'Lunch',
			discordNotification: false,
			lines: [
				{ memberId: 'an', amount: 35000, description: 'Cơm', note: '' },
				{ memberId: 'linh', amount: 65000, description: 'Phở', note: '' }
			]
		};
		const otherOnly: Bill = {
			id: 'other-only',
			date: '2026-10-11T05:00:00Z',
			total: 40000,
			organizer: 'an',
			description: 'Coffee',
			discordNotification: false,
			lines: [{ memberId: 'linh', amount: 40000, description: 'Cà phê', note: '' }]
		};
		const paidByOther: Bill = {
			id: 'paid-by-other',
			date: '2026-10-12T05:00:00Z',
			total: 80000,
			organizer: 'linh',
			description: 'Dinner',
			discordNotification: false,
			lines: [
				{ memberId: 'an', amount: 25000, description: 'Bún', note: '' },
				{ memberId: 'linh', amount: 55000, description: 'Lẩu', note: '' }
			]
		};
		const bills = [shared, otherOnly, paidByOther];
		expect(spendingWindow(bills, 'month', 0, '2026-10-20').buckets.at(-1)?.value).toBe(220000);
		expect(spendingWindow(bills, 'month', 0, '2026-10-20', 'an').buckets.at(-1)?.value).toBe(60000);
		expect(spendingWindow(bills, 'month', 0, '2026-10-20', 'linh').buckets.at(-1)?.value).toBe(160000);
		expect(spendingWindow(bills, 'month', 0, '2026-10-20', 'huy').buckets.at(-1)?.value).toBe(0);
	});
});

describe('cumulative payer payments', () => {
	it('accumulates each active member share by Vietnam-local bill date and stays flat on missing days', () => {
		const bills: Bill[] = [
			{
				...bill('bill-1', '2026-10-25T16:30:00.000Z', 70000),
				lines: [
					{ memberId: 'an', amount: 50000, description: 'Cơm', note: '' },
					{ memberId: 'linh', amount: 20000, description: 'Phở', note: '' }
				]
			},
			// 17:30 UTC is already 26 Oct in Vietnam.
			{
				...bill('bill-2', '2026-10-25T17:30:00.000Z', 60000),
				lines: [
					{ memberId: 'linh', amount: 15000, description: 'Trà', note: '' },
					{ memberId: 'huy', amount: 45000, description: 'Bún', note: '' }
				]
			},
			{
				...bill('bill-3', '2026-10-28T03:00:00.000Z', 25000),
				organizer: 'linh',
				lines: [
					{ memberId: 'an', amount: 15000, description: 'Bánh', note: '' },
					{ memberId: 'linh', amount: 10000, description: 'Sữa', note: '' }
				]
			}
		];
		const series = cumulativePayerPayments(bills, ['an', 'linh', 'huy'], '2026-10-28');
		expect(series).toMatchObject({ start: '2026-10-25', end: '2026-10-28', total: 155000 });
		expect(series.points.map(({ date, delta, total }) => [date, delta, total])).toEqual([
			['2026-10-25', 70000, 70000],
			['2026-10-26', 60000, 130000],
			['2026-10-27', 0, 130000],
			['2026-10-28', 25000, 155000]
		]);
		expect(series.payers).toEqual([
			{ memberId: 'an', total: 65000, cumulative: [50000, 50000, 50000, 65000] },
			{ memberId: 'linh', total: 45000, cumulative: [20000, 35000, 35000, 45000] },
			{ memberId: 'huy', total: 45000, cumulative: [0, 45000, 45000, 45000] }
		]);
		expect(
			series.points.map(
				(_, index) =>
					series.payers.reduce((sum, payer) => sum + payer.cumulative[index], 0) -
					series.points[index].total
			)
		).toEqual([0, 0, 0, 0]);
	});

	it('uses each member assigned share instead of the bill total or organizer', () => {
		const shared: Bill = {
			...bill('shared', '2026-10-26T05:00:00.000Z', 100000),
			organizer: 'an',
			lines: [
				{ memberId: 'an', amount: 30000, description: 'Cơm', note: '' },
				{ memberId: 'linh', amount: 70000, description: 'Phở', note: '' }
			]
		};
		const series = cumulativePayerPayments([shared], ['an', 'linh'], '2026-10-26');
		expect(series).toMatchObject({ start: '2026-10-26', end: '2026-10-26', total: 100000 });
		expect(series.payers).toEqual([
			{ memberId: 'linh', total: 70000, cumulative: [70000] },
			{ memberId: 'an', total: 30000, cumulative: [30000] }
		]);
	});

	it('excludes undone bills, inactive members, and non-positive shares', () => {
		const bills: Bill[] = [
			{
				...bill('undone', '2026-10-01T05:00:00.000Z', 70000),
				undoneAt: '2026-10-02T00:00:00.000Z',
				undoneBy: 'an',
				lines: [{ memberId: 'an', amount: 70000, description: 'Cơm', note: '' }]
			},
			{
				...bill('former-only', '2026-10-03T05:00:00.000Z', 30000),
				lines: [{ memberId: 'former', amount: 30000, description: 'Cơm', note: '' }]
			},
			{
				...bill('keep', '2026-10-07T05:00:00.000Z', 40000),
				lines: [
					{ memberId: 'an', amount: 15000, description: 'Cơm', note: '' },
					{ memberId: 'linh', amount: 25000, description: 'Phở', note: '' }
				]
			}
		];
		const series = cumulativePayerPayments(bills, ['an', 'linh'], '2026-10-07');
		expect(series).toMatchObject({ start: '2026-10-07', end: '2026-10-07', total: 40000 });
		expect(series.points).toEqual([{ date: '2026-10-07', delta: 40000, total: 40000 }]);
		expect(series.payers).toEqual([
			{ memberId: 'linh', total: 25000, cumulative: [25000] },
			{ memberId: 'an', total: 15000, cumulative: [15000] }
		]);
		expect(
			cumulativePayerPayments(
				[
					{ ...bill('zero', '2026-10-04T05:00:00.000Z', 0), lines: [] },
					{ ...bill('negative', '2026-10-05T05:00:00.000Z', -1000), lines: [] },
					{ ...bill('invalid', '2026-10-06T05:00:00.000Z', Number.NaN), lines: [] }
				],
				['an', 'linh'],
				'2026-10-07'
			)
		).toEqual({ points: [], payers: [], total: 0, start: null, end: null });
	});

	it('returns an empty series without bills and includes future-dated bill days', () => {
		expect(cumulativePayerPayments([], ['an'], '2026-10-28')).toEqual({
			points: [],
			payers: [],
			total: 0,
			start: null,
			end: null
		});
		const futureBills: Bill[] = [
			{
				...bill('future', '2026-10-30T05:00:00.000Z', 30000),
				organizer: 'linh',
				lines: [
					{ memberId: 'an', amount: 10000, description: 'Cơm', note: '' },
					{ memberId: 'linh', amount: 20000, description: 'Phở', note: '' }
				]
			}
		];
		const future = cumulativePayerPayments(futureBills, ['an', 'linh'], '2026-10-28');
		expect(future).toMatchObject({ start: '2026-10-30', end: '2026-10-30', total: 30000 });
		expect(future.points).toEqual([{ date: '2026-10-30', delta: 30000, total: 30000 }]);
		expect(future.payers).toEqual([
			{ memberId: 'linh', total: 20000, cumulative: [20000] },
			{ memberId: 'an', total: 10000, cumulative: [10000] }
		]);
	});
});

describe('daily payer payment events', () => {
	it('groups each member bill share by date and sums to that day delta', () => {
		const bills: Bill[] = [
			{
				...bill('lunch', '2026-10-26T05:00:00.000Z', 100000),
				lines: [
					{ memberId: 'an', amount: 60000, description: 'Cơm', note: '' },
					{ memberId: 'linh', amount: 40000, description: 'Phở', note: '' }
				]
			},
			{
				...bill('coffee', '2026-10-26T06:00:00.000Z', 40000),
				lines: [{ memberId: 'huy', amount: 40000, description: 'Cà phê', note: '' }]
			},
			{
				...bill('dinner', '2026-10-26T11:00:00.000Z', 150000),
				lines: [
					{ memberId: 'an', amount: 50000, description: 'Cơm', note: '' },
					{ memberId: 'linh', amount: 100000, description: 'Lẩu', note: '' }
				]
			},
			{
				...bill('next-day', '2026-10-27T05:00:00.000Z', 60000),
				lines: [{ memberId: 'linh', amount: 60000, description: 'Bún', note: '' }]
			}
		];
		const events = dailyPayerPaymentEvents(bills, ['an', 'linh', 'huy']);
		const day = events.get('2026-10-26')!;
		expect(
			day.map(({ date, reference, payerId, amount }) => ({
				date,
				reference,
				payerId,
				amount
			}))
		).toEqual([
			{ date: '2026-10-26', reference: 'dinner', payerId: 'linh', amount: 100000 },
			{ date: '2026-10-26', reference: 'lunch', payerId: 'an', amount: 60000 },
			{ date: '2026-10-26', reference: 'dinner', payerId: 'an', amount: 50000 },
			{ date: '2026-10-26', reference: 'coffee', payerId: 'huy', amount: 40000 },
			{ date: '2026-10-26', reference: 'lunch', payerId: 'linh', amount: 40000 }
		]);
		expect(day.reduce((sum, event) => sum + event.amount, 0)).toBe(
			cumulativePayerPayments(bills, ['an', 'linh', 'huy'], '2026-10-28').points.find(
				(point) => point.date === '2026-10-26'
			)?.delta
		);
		expect(
			events.get('2026-10-27')?.map(({ reference, payerId, amount }) => ({
				reference,
				payerId,
				amount
			}))
		).toEqual([{ reference: 'next-day', payerId: 'linh', amount: 60000 }]);
	});

	it('excludes undone bills, inactive members, and non-positive shares', () => {
		const bills: Bill[] = [
			{
				...bill('undone', '2026-10-26T05:00:00.000Z', 50000),
				undoneAt: '2026-10-27T00:00:00.000Z',
				lines: [{ memberId: 'an', amount: 50000, description: 'Cơm', note: '' }]
			},
			{
				...bill('former-only', '2026-10-26T05:00:00.000Z', 50000),
				lines: [{ memberId: 'former', amount: 50000, description: 'Cơm', note: '' }]
			},
			{ ...bill('zero', '2026-10-26T05:00:00.000Z', 0), lines: [] },
			{ ...bill('negative', '2026-10-26T05:00:00.000Z', -50000), lines: [] }
		];
		expect(dailyPayerPaymentEvents(bills, ['an', 'linh']).size).toBe(0);
		const mixed: Bill = {
			...bill('mixed', '2026-10-28T05:00:00.000Z', 30000),
			lines: [
				{ memberId: 'an', amount: 10000, description: 'Cơm', note: '' },
				{ memberId: 'former', amount: 20000, description: 'Phở', note: '' }
			]
		};
		const mixedEvents = [...dailyPayerPaymentEvents([mixed], ['an', 'linh']).values()].flat();
		expect(mixedEvents).toEqual([
			{
				date: '2026-10-28',
				reference: 'mixed',
				payerId: 'an',
				amount: 10000,
				description: 'mixed'
			}
		]);
	});
});

describe('personal payment history', () => {
	it('orders by creation time instead of payment date, falling back for legacy entries', () => {
		const base: LedgerEntry = {
			id: 'base',
			from: 'an',
			to: 'linh',
			type: 'debt',
			source: 'bill',
			amount: 50000,
			date: '2026-10-29T05:00:00.000Z',
			description: '',
			note: '',
			creator: 'an',
			reference: 'bill'
		};
		const entries = [
			{ ...base, id: 'old-created', date: '2030-01-01T00:00:00.000Z', createdAt: '2026-10-27T05:00:00.000Z' },
			{ ...base, id: 'new-created', date: '2020-01-01T00:00:00.000Z', createdAt: '2026-10-29T05:00:00.000Z' },
			{ ...base, id: 'legacy', date: '2026-10-28T05:00:00.000Z' }
		];
		expect(
			personalPaymentHistory(entries, 'an', new Set(['an', 'linh'])).map((item) => item.entry.id)
		).toEqual(['new-created', 'legacy', 'old-created']);
	});
	it('collapses a bill you paid into one row instead of one row per participant', () => {
		const entry = (id: string, from: string, to: string, reference: string, amount: number): LedgerEntry => ({
			id,
			from,
			to,
			type: 'debt',
			source: 'bill',
			amount,
			date: '2026-10-26T05:00:00Z',
			createdAt: '2026-10-26T05:00:00Z',
			description: id,
			note: '',
			creator: 'an',
			reference
		});
		const history = personalPaymentHistory(
			[
				entry('bill-1-0', 'linh', 'an', 'bill-1', 40000),
				entry('bill-1-1', 'huy', 'an', 'bill-1', 20000),
				entry('bill-2-0', 'an', 'linh', 'bill-2', 30000)
			],
			'an',
			new Set(['an', 'linh', 'huy'])
		);
		expect(history).toHaveLength(2);
		const paidBill = history.find((item) => item.entry.reference === 'bill-1')!;
		expect(paidBill.entry).toMatchObject({ id: 'bill-1-0', amount: 60000 });
		expect(history.find((item) => item.entry.reference === 'bill-2')!.entry.amount).toBe(30000);
	});
	it('distinguishes covering a meal from sending a repayment and omits synthetic/self/inactive entries', () => {
		const entry = (
			id: string,
			from: string,
			to: string,
			type: LedgerEntry['type'],
			source: LedgerEntry['source'] = 'bill'
		): LedgerEntry => ({
			id,
			from,
			to,
			type,
			source,
			amount: 50000,
			date: '2026-10-26T05:00:00Z',
			description: id,
			note: '',
			creator: 'an',
			reference: id
		});
		const history = personalPaymentHistory(
			[
				entry('1', 'linh', 'an', 'debt'),
				entry('2', 'an', 'linh', 'debt'),
				entry('3', 'an', 'linh', 'payment', 'qr'),
				entry('4', 'linh', 'an', 'payment', 'manual'),
				entry('5', 'an', 'linh', 'payment', 'settlement'),
				entry('6', 'an', 'an', 'debt'),
				entry('7', 'former', 'an', 'debt'),
				entry('8', 'linh', 'huy', 'debt')
			],
			'an',
			new Set(['an', 'linh', 'huy'])
		);
		expect(history.map((item) => [item.entry.id, item.direction, item.counterpartyId])).toEqual([
			['4', 'received-transfer', 'linh'],
			['3', 'sent-transfer', 'linh'],
			['2', 'paid-for-you', 'linh'],
			['1', 'you-paid-for', 'linh']
		]);
	});
});

it('maps the displayed spending percentage from green through yellow to red', () => {
	expect(spendingPercentageColor(0)).toBe('#22C55E');
	expect(spendingPercentageColor(0.5)).toBe('#EAB308');
	expect(spendingPercentageColor(1)).toBe('#EF4444');
	expect(spendingPercentageColor(-1)).toBe('#22C55E');
	expect(spendingPercentageColor(2)).toBe('#EF4444');
	const month = calendarMonth(
		[bill('cheap', '2026-10-05T05:00:00Z', 60000), bill('costly', '2026-10-06T05:00:00Z', 120000)],
		'2026-10',
		() => 'An'
	);
	expect(month.days.get('2026-10-05')![0].color).toBe('#EAB308');
	expect(month.days.get('2026-10-06')![0].color).toBe('#EF4444');
});
