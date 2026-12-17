import type { Bill, LedgerEntry } from './types';
import { individualAllocations } from './calendar';
import { cancelledEntryIds, compareLedgerEntries, localDate } from './ledger';

export type SpendingGranularity = 'day' | 'week' | 'month';
export type SpendingScope = 'group' | 'me';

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
