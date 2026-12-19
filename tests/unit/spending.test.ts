import { describe, expect, it } from 'vitest';
import {
	cumulativePayerPayments,
	dailyPayerPaymentEvents,
	personalPaymentHistory,
	spendingWindow
} from '../../src/lib/domain/spending';
import { calendarMonth, spendingPercentageColor } from '../../src/lib/domain/calendar';
import { memberCashflowTotals } from '../../src/lib/domain/ledger';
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
	const entry = (
		input: Partial<LedgerEntry> &
			Pick<LedgerEntry, 'id' | 'from' | 'to' | 'type' | 'amount' | 'date'>
	): LedgerEntry => ({
		description: input.id,
		note: '',
		creator: 'an',
		source: 'bill',
		reference: input.id,
		...input
	});

	it('accumulates by payment date instead of creation date, stays flat on missing days, and matches the debt matrix paid total', () => {
		const ledger = [
			entry({
				id: 'bill-1',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 60000,
				date: '2026-10-25T16:30:00.000Z',
				createdAt: '2026-10-29T00:00:00.000Z'
			}),
			// 17:30 UTC is already 26 Oct in Vietnam, even though it was created earlier.
			entry({
				id: 'bill-2',
				from: 'huy',
				to: 'an',
				type: 'debt',
				amount: 40000,
				date: '2026-10-25T17:30:00.000Z',
				createdAt: '2026-10-20T00:00:00.000Z'
			}),
			entry({
				id: 'manual-1',
				from: 'linh',
				to: 'huy',
				type: 'payment',
				amount: 25000,
				date: '2026-10-28T03:00:00.000Z',
				source: 'manual'
			})
		];
		const series = cumulativePayerPayments(ledger, ['an', 'linh', 'huy'], '2026-10-28');
		expect(series).toMatchObject({ start: '2026-10-25', end: '2026-10-28', total: 125000 });
		expect(series.points.map(({ date, delta, total }) => [date, delta, total])).toEqual([
			['2026-10-25', 60000, 60000],
			['2026-10-26', 40000, 100000],
			['2026-10-27', 0, 100000],
			['2026-10-28', 25000, 125000]
		]);
		const totals = memberCashflowTotals(ledger, ['an', 'linh', 'huy']);
		const matrixPaidTotal = [...totals.values()].reduce((sum, member) => sum + member.paid, 0);
		expect(series.total).toBe(matrixPaidTotal);
		expect(series.payers).toEqual([
			{ memberId: 'an', total: 100000, cumulative: [60000, 100000, 100000, 100000] },
			{ memberId: 'linh', total: 25000, cumulative: [0, 0, 0, 25000] }
		]);
		expect(
			series.points.map(
				(_, index) =>
					series.payers.reduce((sum, payer) => sum + payer.cumulative[index], 0) -
					series.points[index].total
			)
		).toEqual([0, 0, 0, 0]);
	});

	it('excludes QR repayments from the chart while the debt matrix still counts them', () => {
		const ledger = [
			entry({
				id: 'bill-1',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 60000,
				date: '2026-10-26T05:00:00.000Z'
			}),
			entry({
				id: 'qr-1',
				from: 'linh',
				to: 'an',
				type: 'payment',
				amount: 25000,
				date: '2026-10-27T05:00:00.000Z',
				source: 'qr'
			})
		];
		const series = cumulativePayerPayments(ledger, ['an', 'linh'], '2026-10-27');
		expect(series).toMatchObject({ start: '2026-10-26', end: '2026-10-27', total: 60000 });
		expect(series.points).toEqual([
			{ date: '2026-10-26', delta: 60000, total: 60000 },
			{ date: '2026-10-27', delta: 0, total: 60000 }
		]);
		expect(series.payers).toEqual([
			{ memberId: 'an', total: 60000, cumulative: [60000, 60000] }
		]);
		const totals = memberCashflowTotals(ledger, ['an', 'linh']);
		const matrixPaidTotal = [...totals.values()].reduce((sum, member) => sum + member.paid, 0);
		expect(matrixPaidTotal).toBe(85000);
	});

	it('excludes settlements, self entries, inactive members, and undone bills while counting both sides of already-paid bills', () => {
		const ledger = [
			entry({
				id: 'settled',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 50000,
				date: '2026-10-01T05:00:00.000Z',
				source: 'settlement'
			}),
			entry({
				id: 'old-bill',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 70000,
				date: '2026-10-02T05:00:00.000Z'
			}),
			entry({
				id: 'old-bill-undo',
				from: 'an',
				to: 'linh',
				type: 'debt',
				amount: 70000,
				date: '2026-10-10T05:00:00.000Z',
				source: 'reversal'
			}),
			entry({
				id: 'former',
				from: 'former',
				to: 'an',
				type: 'debt',
				amount: 30000,
				date: '2026-10-03T05:00:00.000Z',
				source: 'import'
			}),
			entry({
				id: 'self',
				from: 'an',
				to: 'an',
				type: 'debt',
				amount: 10000,
				date: '2026-10-04T05:00:00.000Z',
				source: 'manual'
			}),
			entry({
				id: 'paid-share-debt',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 20000,
				date: '2026-10-05T05:00:00.000Z'
			}),
			entry({
				id: 'paid-share-payment',
				from: 'linh',
				to: 'an',
				type: 'payment',
				amount: 20000,
				date: '2026-10-05T05:00:00.000Z'
			})
		];
		const series = cumulativePayerPayments(ledger, ['an', 'linh'], '2026-10-07');
		expect(series).toMatchObject({ start: '2026-10-05', end: '2026-10-07', total: 40000 });
		expect(series.points.map(({ date, delta, total }) => [date, delta, total])).toEqual([
			['2026-10-05', 40000, 40000],
			['2026-10-06', 0, 40000],
			['2026-10-07', 0, 40000]
		]);
		expect(series.payers).toEqual([
			{ memberId: 'an', total: 20000, cumulative: [20000, 20000, 20000] },
			{ memberId: 'linh', total: 20000, cumulative: [20000, 20000, 20000] }
		]);
	});

	it('returns an empty series without payments and includes future-dated payment days', () => {
		expect(cumulativePayerPayments([], ['an'], '2026-10-28')).toEqual({
			points: [],
			payers: [],
			total: 0,
			start: null,
			end: null
		});
		const future = cumulativePayerPayments(
			[
				entry({
					id: 'future',
					from: 'linh',
					to: 'an',
					type: 'debt',
					amount: 30000,
					date: '2026-10-30T05:00:00.000Z'
				})
			],
			['an', 'linh'],
			'2026-10-28'
		);
		expect(future).toMatchObject({ start: '2026-10-30', end: '2026-10-30', total: 30000 });
		expect(future.points).toEqual([{ date: '2026-10-30', delta: 30000, total: 30000 }]);
	});
});

describe('daily payer payment events', () => {
	const entry = (
		input: Partial<LedgerEntry> &
			Pick<LedgerEntry, 'id' | 'from' | 'to' | 'type' | 'amount' | 'date'>
	): LedgerEntry => ({
		description: input.id,
		note: '',
		creator: 'an',
		source: 'bill',
		reference: input.id,
		...input
	});

	it('groups a bill per payer, splits already-paid entries by payer, and sums to the daily delta', () => {
		const ledger = [
			entry({
				id: 'bill-1-a',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 60000,
				date: '2026-10-26T05:00:00.000Z',
				reference: 'bill-1'
			}),
			entry({
				id: 'bill-1-b',
				from: 'huy',
				to: 'an',
				type: 'debt',
				amount: 40000,
				date: '2026-10-26T05:00:00.000Z',
				reference: 'bill-1'
			}),
			entry({
				id: 'paid-1',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 20000,
				date: '2026-10-26T05:00:00.000Z',
				reference: 'paid-bill'
			}),
			entry({
				id: 'paid-2',
				from: 'linh',
				to: 'an',
				type: 'payment',
				amount: 20000,
				date: '2026-10-26T05:00:00.000Z',
				reference: 'paid-bill'
			}),
			entry({
				id: 'manual-1',
				from: 'huy',
				to: 'an',
				type: 'payment',
				amount: 15000,
				date: '2026-10-26T05:00:00.000Z',
				source: 'manual',
				reference: 'manual-ref'
			}),
			entry({
				id: 'qr-1',
				from: 'huy',
				to: 'an',
				type: 'payment',
				amount: 12000,
				date: '2026-10-26T05:00:00.000Z',
				source: 'qr',
				reference: 'qr-ref'
			})
		];
		const events = dailyPayerPaymentEvents(ledger, ['an', 'linh', 'huy']);
		const day = events.get('2026-10-26')!;
		expect(
			day.map(({ source, reference, payerId, amount }) => ({
				source,
				reference,
				payerId,
				amount
			}))
		).toEqual([
			{ source: 'bill', reference: 'bill-1', payerId: 'an', amount: 100000 },
			{ source: 'bill', reference: 'paid-bill', payerId: 'an', amount: 20000 },
			{ source: 'bill', reference: 'paid-bill', payerId: 'linh', amount: 20000 },
			{ source: 'manual', reference: 'manual-ref', payerId: 'huy', amount: 15000 }
		]);
		expect(day.reduce((sum, event) => sum + event.amount, 0)).toBe(
			cumulativePayerPayments(ledger, ['an', 'linh', 'huy'], '2026-10-26').points.at(-1)?.delta
		);
	});

	it('excludes cancelled, settlement, self, and inactive events', () => {
		const ledger = [
			entry({
				id: 'settled',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 50000,
				date: '2026-10-26T05:00:00.000Z',
				source: 'settlement'
			}),
			entry({
				id: 'undone',
				from: 'linh',
				to: 'an',
				type: 'debt',
				amount: 50000,
				date: '2026-10-26T05:00:00.000Z'
			}),
			entry({
				id: 'undone-undo',
				from: 'an',
				to: 'linh',
				type: 'debt',
				amount: 50000,
				date: '2026-10-27T05:00:00.000Z',
				source: 'reversal'
			}),
			entry({
				id: 'former',
				from: 'former',
				to: 'an',
				type: 'debt',
				amount: 50000,
				date: '2026-10-26T05:00:00.000Z'
			}),
			entry({
				id: 'self',
				from: 'an',
				to: 'an',
				type: 'debt',
				amount: 50000,
				date: '2026-10-26T05:00:00.000Z'
			})
		];
		expect(dailyPayerPaymentEvents(ledger, ['an', 'linh']).size).toBe(0);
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
