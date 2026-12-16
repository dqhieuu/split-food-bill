import { describe, expect, it } from 'vitest';
import { createIndexedDbGroupCache } from '../../src/lib/client/group-cache';
import {
	applyGroupDelta,
	compactBillMemberNames,
	participantMemberNames
} from '../../src/lib/domain/ledger';
import { createDemoState } from '../../src/lib/domain/seed';
import type { Bill } from '../../src/lib/domain/types';

describe('group delta and payload compaction helpers', () => {
	it('keeps only participating member names on new and compacted bills', () => {
		const picked = participantMemberNames(
			[
				{ id: 'an', name: 'Minh An' },
				{ id: 'linh', name: 'Thảo Linh' },
				{ id: 'unused', name: 'Khách' }
			],
			['an', undefined, 'linh']
		);
		expect(picked).toEqual({ an: 'Minh An', linh: 'Thảo Linh' });

		const bill: Bill = {
			id: 'bill-1',
			organizer: 'an',
			creator: 'huy',
			description: 'Cơm trưa',
			date: '2026-12-17T05:00:00.000Z',
			total: 60000,
			discordNotification: false,
			memberNames: { an: 'Minh An', huy: 'Gia Huy', linh: 'Thảo Linh', extra: 'Dư' },
			lines: [{ memberId: 'linh', amount: 60000, description: 'Cơm', note: '' }]
		};
		expect(compactBillMemberNames(bill).memberNames).toEqual({
			an: 'Minh An',
			huy: 'Gia Huy',
			linh: 'Thảo Linh'
		});
	});

	it('merges collection updates and new entries in applyGroupDelta without duplicating records', () => {
		const base = createDemoState(new Date('2026-12-17T05:00:00.000Z'));
		const firstMember = { ...base.members[0], name: 'Tên mới' };
		const newBill: Bill = {
			id: 'delta-bill',
			organizer: base.members[0].id,
			description: 'Trà sữa',
			date: '2026-12-17T06:00:00.000Z',
			total: 40000,
			discordNotification: false,
			lines: [{ memberId: base.members[1].id, amount: 40000, description: 'Trà sữa', note: '' }]
		};
		const updated = applyGroupDelta(base, base.version + 1, {
			members: [firstMember],
			bills: [newBill]
		});
		expect(updated.version).toBe(base.version + 1);
		expect(updated.members[0].name).toBe('Tên mới');
		expect(updated.members).toHaveLength(base.members.length);
		expect(updated.bills).toHaveLength(base.bills.length + 1);
		expect(updated.bills.at(-1)?.id).toBe('delta-bill');
		expect(updated.ledger).toBe(base.ledger);
	});

	it('degrades gracefully when indexedDB is unavailable', async () => {
		const cache = createIndexedDbGroupCache('https://example.invalid');
		await expect(cache.read('an', 'lunch')).resolves.toBeNull();
		await expect(cache.remove('an', 'lunch')).resolves.toBeUndefined();
	});
});
