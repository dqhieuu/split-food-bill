import { describe, expect, it } from 'vitest';
import { applyCommand, pairBalance } from '../../src/lib/domain/ledger';
import { createDemoState } from '../../src/lib/domain/seed';

const now = '2026-10-27T05:00:00.000Z';
const later = '2026-10-28T06:00:00.000Z';
const newDate = '2026-10-20T05:00:00.000Z';

function withBill(organizer = 'linh', alreadyPaid = false) {
	const state = createDemoState(new Date(now));
	applyCommand(
		state,
		organizer,
		'createBill',
		{
			id: 'lunch',
			description: 'Cơm trưa',
			date: now,
			alreadyPaid,
			discordNotification: false,
			lines: [
				{ memberId: organizer, amount: 30000, description: '', note: '' },
				{ memberId: 'huy', amount: 40000, description: 'Bún', note: '' },
				{ memberId: 'mai', amount: 50000, description: '', note: '' }
			]
		},
		now
	);
	return state;
}

describe('updating a submitted bill', () => {
	it('lets the bill owner change its name and date and keeps linked ledger entries on the bill date', () => {
		const state = withBill();
		const bill = state.bills.find((entry) => entry.id === 'lunch')!;
		const balances = state.members.map((member) => pairBalance(state.ledger, member.id, 'linh'));
		const version = state.version;
		applyCommand(
			state,
			'linh',
			'updateBill',
			{ id: 'lunch', description: 'Cơm tối', date: newDate },
			later
		);
		expect(bill).toMatchObject({
			description: 'Cơm tối',
			date: newDate,
			createdAt: now,
			organizer: 'linh'
		});
		expect(bill.lines.map((line) => line.description)).toEqual(['Cơm tối', 'Bún', 'Cơm tối']);
		const entries = state.ledger.filter((entry) => entry.source === 'bill' && entry.reference === 'lunch');
		expect(entries).toHaveLength(2);
		expect(entries.every((entry) => entry.date === newDate && entry.createdAt === now)).toBe(true);
		expect(entries.map((entry) => entry.description).sort()).toEqual(['Bún', 'Cơm tối']);
		expect(state.members.map((member) => pairBalance(state.ledger, member.id, 'linh'))).toEqual(balances);
		expect(state.version).toBe(version + 1);
		expect(state.audit.at(-1)).toMatchObject({
			actor: 'linh',
			action: 'updateBill',
			date: later,
			reference: 'lunch'
		});
	});

	it('lets a group admin edit a bill paid by another member', () => {
		const state = withBill('linh');
		applyCommand(
			state,
			'an',
			'updateBill',
			{ id: 'lunch', description: 'Cơm trưa công ty', date: newDate },
			later
		);
		expect(state.bills.find((entry) => entry.id === 'lunch')).toMatchObject({
			description: 'Cơm trưa công ty',
			date: newDate
		});
	});

	it('rejects other regular members and undone bills without changing state', () => {
		const state = withBill('linh');
		const before = structuredClone(state);
		expect(() =>
			applyCommand(
				state,
				'huy',
				'updateBill',
				{ id: 'lunch', description: 'Không được', date: newDate },
				later
			)
		).toThrow(expect.objectContaining({ status: 403 }));
		expect(state).toEqual(before);

		applyCommand(state, 'linh', 'undoBill', { id: 'lunch' }, later);
		const afterUndo = structuredClone(state);
		expect(() =>
			applyCommand(
				state,
				'linh',
				'updateBill',
				{ id: 'lunch', description: 'Đã hoàn tác', date: newDate },
				later
			)
		).toThrow(expect.objectContaining({ status: 409 }));
		expect(state).toEqual(afterUndo);
	});

	it('updates both ledger sides of an already-paid bill and stays idempotent on retry', () => {
		const state = withBill('linh', true);
		expect(state.ledger.filter((entry) => entry.reference === 'lunch')).toHaveLength(4);
		const update = { id: 'lunch', description: 'Cơm đã trả', date: newDate };
		applyCommand(state, 'linh', 'updateBill', update, later);
		const entries = state.ledger.filter((entry) => entry.source === 'bill' && entry.reference === 'lunch');
		expect(entries).toHaveLength(4);
		expect(entries.every((entry) => entry.date === newDate)).toBe(true);
		expect(
			entries
				.filter((entry) => entry.type === 'payment')
				.map((entry) => entry.description)
				.sort()
		).toEqual(['Đã thanh toán: Bún', 'Đã thanh toán: Cơm đã trả']);
		const afterUpdate = structuredClone(state);
		applyCommand(state, 'linh', 'updateBill', update, later);
		expect(state).toEqual(afterUpdate);
	});

	it('rejects missing bills and invalid names or dates', () => {
		const state = withBill();
		const before = structuredClone(state);
		expect(() =>
			applyCommand(
				state,
				'linh',
				'updateBill',
				{ id: 'missing', description: 'Tên', date: newDate },
				later
			)
		).toThrow(expect.objectContaining({ status: 404 }));
		expect(() =>
			applyCommand(state, 'linh', 'updateBill', { id: 'lunch', description: '   ', date: newDate }, later)
		).toThrow();
		expect(() =>
			applyCommand(state, 'linh', 'updateBill', { id: 'lunch', description: 'Tên', date: 'not-a-date' }, later)
		).toThrow();
		expect(state).toEqual(before);
	});
});
