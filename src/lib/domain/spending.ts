import type { Bill, LedgerEntry } from './types';
import { individualAllocations } from './calendar';
import { cancelledEntryIds, compareLedgerEntries, localDate } from './ledger';

export type SpendingGranularity = 'day' | 'week' | 'month';
export type SpendingScope = 'group' | 'me';

export type CumulativePaymentPoint = {
	/** Vietnam-local payment day (`YYYY-MM-DD`). */
	date: string;
	/** Paid amount added on this day. */
	delta: number;
	/** Cumulative paid total through the end of this day. */
	total: number;
};
export type CumulativePayerSeries = {
	memberId: string;
	total: number;
	/** Cumulative paid total for this payer on each day in `points`. */
	cumulative: number[];
};
export type PayerPaymentEvent = {
	date: string;
	reference: string;
	payerId: string;
	amount: number;
	description: string;
};
export type CumulativePayments = {
	points: CumulativePaymentPoint[];
	payers: CumulativePayerSeries[];
	total: number;
	start: string | null;
	end: string | null;
};

const dateFromKey = (key: string) => new Date(`${key}T00:00:00Z`);
const keyFromDate = (date: Date) => date.toISOString().slice(0, 10);

function periodStart(key: string, granularity: SpendingGranularity): Date {
	const date = dateFromKey(key);
	if (granularity === 'month') date.setUTCDate(1);
	if (granularity === 'week') date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
	return date;
}

function shiftPeriod(date: Date, granularity: SpendingGranularity, steps: number): Date {
	const shifted = new Date(date);
	if (granularity === 'month') shifted.setUTCMonth(shifted.getUTCMonth() + steps);
	else shifted.setUTCDate(shifted.getUTCDate() + steps * (granularity === 'week' ? 7 : 1));
	return shifted;
}

/** Contiguous windows in Vietnam time. Weeks run Monday–Sunday; missing periods stay zero. */
export function spendingWindow(
	bills: Bill[],
	granularity: SpendingGranularity,
	windowOffset = 0,
	today = localDate(new Date()),
	memberId?: string
) {
	const count = granularity === 'day' ? 7 : 6;
	const current = periodStart(today, granularity);
	const last = shiftPeriod(current, granularity, -Math.max(0, windowOffset) * count);
	const buckets = Array.from({ length: count }, (_, i) => {
		const start = shiftPeriod(last, granularity, i - count + 1);
		return {
			key: keyFromDate(start),
			end: keyFromDate(shiftPeriod(start, granularity, 1)),
			current: start.getTime() === current.getTime(),
			value: 0
		};
	});
	for (const bill of bills) {
		if (!Number.isFinite(bill.total)) continue;
		const amount = memberId ? (individualAllocations(bill).get(memberId) ?? 0) : bill.total;
		const key = localDate(bill.date);
		const bucket = buckets.find((period) => key >= period.key && key < period.end);
		if (bucket) bucket.value += amount;
	}
	const lastDay = dateFromKey(buckets.at(-1)!.end);
	lastDay.setUTCDate(lastDay.getUTCDate() - 1);
	return { buckets, start: buckets[0].key, end: keyFromDate(lastDay) };
}

export type PaidBill = Pick<Bill, 'id' | 'description' | 'date' | 'total' | 'undoneAt' | 'lines'>;

const payableBill = (bill: PaidBill) =>
	!bill.undoneAt && Number.isFinite(bill.total) && bill.total > 0;

/**
 * Cumulative amount each active member owes as their share across bills, grouped by the
 * Vietnam-local bill date (not creation time). Missing days stay flat.
 */
export function cumulativePayerPayments(
	bills: PaidBill[],
	memberIds: Iterable<string>,
	today = localDate(new Date())
): CumulativePayments {
	const ids = new Set(memberIds);
	const memberOrder = [...ids];
	const daily = new Map<string, Map<string, number>>();
	const payerTotals = new Map<string, number>();
	for (const bill of bills) {
		if (!payableBill(bill)) continue;
		const shares = individualAllocations(bill);
		const key = localDate(bill.date);
		const day = daily.get(key) ?? new Map<string, number>();
		for (const memberId of ids) {
			const amount = shares.get(memberId) ?? 0;
			if (!(amount > 0)) continue;
			day.set(memberId, (day.get(memberId) ?? 0) + amount);
			payerTotals.set(memberId, (payerTotals.get(memberId) ?? 0) + amount);
		}
		if (day.size) daily.set(key, day);
	}
	if (!daily.size) return { points: [], payers: [], total: 0, start: null, end: null };
	const dates = [...daily.keys()].sort();
	const start = dates[0];
	const end = today > dates.at(-1)! ? today : dates.at(-1)!;
	const orderIndex = new Map(memberOrder.map((id, index) => [id, index]));
	const payers: CumulativePayerSeries[] = memberOrder
		.filter((memberId) => (payerTotals.get(memberId) ?? 0) > 0)
		.sort(
			(a, b) =>
				(payerTotals.get(b) ?? 0) - (payerTotals.get(a) ?? 0) ||
				(orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0)
		)
		.map((memberId) => ({
			memberId,
			total: payerTotals.get(memberId) ?? 0,
			cumulative: []
		}));
	const running = new Map(payers.map((series) => [series.memberId, 0]));
	const points: CumulativePaymentPoint[] = [];
	let total = 0;
	const day = dateFromKey(start);
	for (let key = keyFromDate(day); key <= end; key = keyFromDate(day)) {
		const entries = daily.get(key);
		let delta = 0;
		for (const payer of payers) {
			const amount = entries?.get(payer.memberId) ?? 0;
			delta += amount;
			const next = (running.get(payer.memberId) ?? 0) + amount;
			running.set(payer.memberId, next);
			payer.cumulative.push(next);
		}
		total += delta;
		points.push({ date: key, delta, total });
		day.setUTCDate(day.getUTCDate() + 1);
	}
	return { points, payers, total, start, end };
}

/**
 * Bill share events grouped by bill date and member. The events for a day sum to that day's
 * `delta` in `cumulativePayerPayments`.
 */
export function dailyPayerPaymentEvents(
	bills: PaidBill[],
	memberIds: Iterable<string>
): Map<string, PayerPaymentEvent[]> {
	const ids = new Set(memberIds);
	const byDate = new Map<string, PayerPaymentEvent[]>();
	for (const bill of bills) {
		if (!payableBill(bill)) continue;
		const shares = individualAllocations(bill);
		const date = localDate(bill.date);
		for (const memberId of ids) {
			const amount = shares.get(memberId) ?? 0;
			if (!(amount > 0)) continue;
			const event: PayerPaymentEvent = {
				date,
				reference: bill.id,
				payerId: memberId,
				amount,
				description: bill.description
			};
			const day = byDate.get(date);
			if (day) day.push(event);
			else byDate.set(date, [event]);
		}
	}
	for (const day of byDate.values())
		day.sort(
			(a, b) =>
				b.amount - a.amount ||
				a.description.localeCompare(b.description, 'vi') ||
				a.payerId.localeCompare(b.payerId, 'vi')
		);
	return byDate;
}

export function isPaymentNotificationUnread(
	entry: Pick<LedgerEntry, 'createdAt' | 'date'>,
	cursor?: string | null
) {
	if (!cursor) return false;
	const cutoff = Date.parse(cursor);
	const created = Date.parse(entry.createdAt ?? entry.date);
	return Number.isFinite(cutoff) && Number.isFinite(created) && created > cutoff;
}

type PaymentHistoryDirection = 'you-paid-for' | 'paid-for-you' | 'sent-transfer' | 'received-transfer';

type PaymentHistoryItem = {
	entry: LedgerEntry;
	counterpartyId: string;
	direction: PaymentHistoryDirection;
};

/** Bill debts describe who paid on whose behalf; repayments describe actual transfer direction. */
export function personalPaymentHistory(
	ledger: LedgerEntry[],
	actor: string,
	activeIds: Set<string>
): PaymentHistoryItem[] {
	const cancelled = cancelledEntryIds(ledger);
	const items: PaymentHistoryItem[] = [];
	const paidBills = new Map<string, PaymentHistoryItem>();
	for (const entry of ledger) {
		if (
			entry.source === 'settlement' ||
			cancelled.has(entry.id) ||
			entry.from === entry.to ||
			(entry.from !== actor && entry.to !== actor)
		)
			continue;
		const counterpartyId = entry.from === actor ? entry.to : entry.from;
		if (!activeIds.has(counterpartyId)) continue;
		const item: PaymentHistoryItem = {
			entry,
			counterpartyId,
			direction:
				entry.type === 'debt'
					? entry.to === actor
						? 'you-paid-for'
						: 'paid-for-you'
					: entry.from === actor
						? 'sent-transfer'
						: 'received-transfer'
		};
		if (entry.source === 'bill' && entry.type === 'debt' && entry.to === actor) {
			// A bill you paid is one event, not one row per person you covered.
			const grouped = paidBills.get(entry.reference);
			if (grouped) {
				grouped.entry.amount += entry.amount;
				continue;
			}
			const copy = { ...item, entry: { ...entry } };
			paidBills.set(entry.reference, copy);
			items.push(copy);
		} else {
			items.push(item);
		}
	}
	return items.sort((a, b) => compareLedgerEntries(a.entry, b.entry));
}
