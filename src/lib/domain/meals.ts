import { individualAllocations } from './calendar';
import { compareBillsByCreatedAt, localDate } from './ledger';
import type { Bill } from './types';

export const RECENT_MEALS = 5;
export type Meal = { bill: Bill; amount: number };

/**
 * Every bill the member ate from, newest meal day first. Only having a line counts: paying for others is not eating.
 * Undone bills never happened.
 */
export function memberMeals(bills: Bill[], memberId: string): Meal[] {
	return bills
		.filter((bill) => !bill.undoneAt && bill.lines.some((line) => line.memberId === memberId))
		.map((bill) => ({ bill, amount: individualAllocations(bill).get(memberId) ?? 0 }))
		.sort(
			(a, b) =>
				localDate(b.bill.date).localeCompare(localDate(a.bill.date)) ||
				compareBillsByCreatedAt(a.bill, b.bill)
		);
}
