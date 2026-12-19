import { describe, it, expect, vi, afterEach } from 'vitest';
import type { DataStore } from '../../worker/src/store';
import { loadGroup } from '../../worker/src/groups';

const uid = 'discord_100000000000000001';
const group = { id: 'group', name: 'Lunch', discordGuildId: '300000000000000001', version: 7 };
const member = { id: uid, active: true, role: 'member' };

function fixture() {
	const store = {
		get: vi.fn(),
		getMany: vi.fn(),
		list: vi.fn(),
		write: vi.fn((path: string, value: object) => ({ path, value })),
		delete: vi.fn((path: string) => ({ path, delete: true as const })),
		commit: vi.fn(async () => {}),
		transaction: vi.fn(),
		collectionIds: vi.fn(),
		documentPaths: vi.fn()
	};
	return { store, data: store as unknown as DataStore };
}

afterEach(() => vi.restoreAllMocks());
describe('group state polling', () => {
	it('answers an unchanged poll from the group and member documents without reading collections', async () => {
		const { store, data } = fixture();
		store.get.mockImplementation(async (path: string) => (path.includes('/members/') ? member : group));
		expect(await loadGroup(data, 'group', uid, 7)).toEqual({ unchanged: true, group, actor: uid });
		expect(store.get).toHaveBeenCalledTimes(2);
		expect(store.list).not.toHaveBeenCalled();
		expect(store.transaction).not.toHaveBeenCalled();
	});
	it('loads the full state when the known version is stale', async () => {
		const { store, data } = fixture();
		store.get.mockImplementation(async (path: string) => (path.includes('/members/') ? member : group));
		store.list.mockResolvedValue([]);
		store.transaction.mockImplementation(async (operation) => operation('tx', []));
		const result = await loadGroup(data, 'group', uid, 6);
		expect(result).toMatchObject({ group, actor: uid, state: { version: 7 } });
		expect(store.list).toHaveBeenCalled();
	});
	it('returns merged compact deltas when delta=1 is requested and delta docs exist', async () => {
		const { store, data } = fixture();
		const targetGroup = { ...group, version: 8 };
		store.get.mockImplementation(async (path: string) => (path.includes('/members/') ? member : targetGroup));
		const bill = {
			id: 'b1',
			organizer: uid,
			description: 'Bán chợ',
			date: '2026-12-17T00:00:00.000Z',
			total: 50000,
			discordNotification: false,
			memberNames: { [uid]: 'An', unused_1: 'Someone Else', linh: 'Linh' },
			lines: [{ memberId: uid, amount: 50000, description: 'Bán chợ', note: '' }]
		};
		store.getMany.mockResolvedValue(
			new Map([
				['groups/group/deltas/7', { version: 7, changes: { bills: [bill] } }],
				[
					'groups/group/deltas/8',
					{
						version: 8,
						changes: { audit: [{ id: 'a8', actor: uid, action: 'createBill', date: '', reference: 'b1' }] }
					}
				]
			])
		);
		const result = await loadGroup(data, 'group', uid, 6, { delta: true });
		expect(store.list).not.toHaveBeenCalled();
		expect(result).toMatchObject({
			delta: true,
			fromVersion: 6,
			group: targetGroup,
			actor: uid,
			changes: {
				bills: [{ id: 'b1', memberNames: { [uid]: 'An' } }],
				audit: [{ id: 'a8' }]
			}
		});
	});
	it('falls back to full state read when a delta doc is missing', async () => {
		const { store, data } = fixture();
		store.get.mockImplementation(async (path: string) => (path.includes('/members/') ? member : group));
		store.getMany.mockResolvedValue(new Map());
		store.list.mockResolvedValue([]);
		store.transaction.mockImplementation(async (operation) => operation('tx', []));
		const result = await loadGroup(data, 'group', uid, 6, { delta: true });
		expect(result).toMatchObject({ group, actor: uid, state: { version: 7 } });
		expect(store.list).toHaveBeenCalledTimes(7);
	});
});
