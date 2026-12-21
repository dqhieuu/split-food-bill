import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DataStore as Store, Write } from '../../worker/src/store';
import { createGroup, groupMember, profileUser, syncMembers } from '../../worker/src/groups';
import { Discord, type DiscordProfile } from '../../worker/src/discord';
import type { Env } from '../../worker/src/env';

const env = {
	APP_ENV: 'local',
	FIREBASE_PROJECT_ID: 'demo-split-food-bill',
	DISCORD_ADMIN_IDS: '100000000000000001'
} as Env;
const profiles: DiscordProfile[] = Array.from({ length: 200 }, (_, index) => ({
	id: String(100000000000000001n + BigInt(index)),
	username: `member${index}`
}));
const admin = profileUser(profiles[0], null, env);
const guildId = '300000000000000001';

function fixture() {
	const records = new Map<string, any>([[`users/${admin.id}`, admin]]);
	const apply = (writes: Write[]) => {
		for (const write of writes) {
			if ('delete' in write) records.delete(write.path);
			else records.set(write.path, structuredClone(write.value));
		}
	};
	const store = {
		get: vi.fn(async (path: string) => structuredClone(records.get(path) ?? null)),
		getMany: vi.fn(async (paths: string[]) => {
			const values = new Map<string, any>();
			for (const path of paths) values.set(path, structuredClone(records.get(path) ?? null));
			return values;
		}),
		list: vi.fn(async (path: string) => {
			const prefix = `${path}/`;
			return [...records]
				.filter(([key]) => key.startsWith(prefix) && !key.slice(prefix.length).includes('/'))
				.map(([, value]) => structuredClone(value));
		}),
		write: (path: string, value: object, createOnly = false): Write => ({
			path,
			value,
			...(createOnly ? { createOnly } : {})
		}),
		delete: (path: string): Write => ({ path, delete: true }),
		commit: vi.fn(async (writes: Write[]) => apply(writes)),
		transaction: vi.fn(async (operation: (tx: string, writes: Write[]) => Promise<unknown>) => {
			const writes: Write[] = [];
			const result = await operation('tx', writes);
			apply(writes);
			return result;
		}),
		collectionIds: vi.fn(),
		documentPaths: vi.fn(),
		close: vi.fn(async () => {})
	};
	vi.spyOn(Discord.prototype, 'guilds').mockResolvedValue([{ id: guildId, name: 'Lunch' }]);
	vi.spyOn(Discord.prototype, 'members').mockResolvedValue(profiles);
	return { store: store as unknown as Store, records };
}
afterEach(() => vi.restoreAllMocks());

describe('batched Discord member imports', () => {
	it('creates a 200-person group in one transaction while preserving existing profiles', async () => {
		const { store, records } = fixture();
		const existing = { ...profileUser(profiles[1], null, env), email: 'saved@example.test', role: 'admin' };
		records.set(`users/${existing.id}`, existing);
		const group = await createGroup(store, admin, env, 'Lunch', guildId);
		expect(store.transaction).toHaveBeenCalledTimes(1);
		expect([...records.keys()].filter((path) => path.startsWith(`groups/${group.id}/members/`))).toHaveLength(
			200
		);
		expect(records.get(`users/${existing.id}`)).toEqual(existing);
		expect(records.get(`groups/${group.id}/members/${existing.id}`)).toMatchObject({
			active: false,
			role: 'member'
		});
		expect(records.get(`groups/${group.id}/members/${existing.id}`)).not.toHaveProperty('email');
		expect(records.get(`groups/${group.id}/members/${admin.id}`)).toMatchObject({
			active: true,
			role: 'admin'
		});
		expect(records.get(`discordGuilds/${guildId}`).groupId).toBe(group.id);
	});

	it('refreshes 200 members while preserving activation, roles and bank data', async () => {
		const { store, records } = fixture();
		records.set('groups/test', { id: 'test', discordGuildId: guildId, version: 1 });
		const member = { ...groupMember(profiles[0], env), active: true, role: 'admin', bankAccount: '123456' };
		records.set(`groups/test/members/${admin.id}`, member);
		await syncMembers(store, env, 'test', admin);
		expect(records.get(`groups/test/members/${admin.id}`)).toEqual(member);
		expect(records.get(`groups/test/members/discord_${profiles[1].id}`)).toMatchObject({
			active: false,
			role: 'member'
		});
		expect(records.get('groups/test').version).toBe(2);
		expect(Discord.prototype.members).toHaveBeenCalledWith(guildId, true);
	});
});
