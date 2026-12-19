import { applyCommand, compactBillMemberNames, DomainError } from '../../src/lib/domain/ledger';
import {
	collectionKeys,
	type AppState,
	type Bill,
	type CollectionKey,
	type GlobalUser,
	type Group,
	type GroupDelta,
	type GroupDeltaChanges,
	type GroupSummary,
	type Member
} from '../../src/lib/domain/types';
import type { DataStore as Store } from './store';
import { isLocal, type Env } from './env';
import { avatarUrl, Discord, type DiscordProfile } from './discord';

export const userId = (discordId: string) => `discord_${discordId}`;
export function profileUser(profile: DiscordProfile, existing: GlobalUser | null, env: Env): GlobalUser {
	const now = new Date().toISOString();
	return {
		id: userId(profile.id),
		discordId: profile.id,
		role: env.DISCORD_ADMIN_IDS?.split(',')
			.map((id) => id.trim())
			.includes(profile.id)
			? 'admin'
			: (existing?.role ?? 'member'),
		name: profile.global_name || profile.username,
		username: profile.username,
		avatarUrl: isLocal(env) ? '' : avatarUrl(profile),
		email: profile.email ?? existing?.email ?? '',
		createdAt: existing?.createdAt ?? now,
		updatedAt: now,
		...(existing?.lastActiveGroupId ? { lastActiveGroupId: existing.lastActiveGroupId } : {}),
		...(existing?.preferences ? { preferences: existing.preferences } : {})
	};
}
export function groupMember(profile: DiscordProfile, env: Env): Member {
	return {
		id: userId(profile.id),
		name: profile.global_name || profile.username,
		avatarUrl: isLocal(env) ? '' : avatarUrl(profile),
		active: false,
		role: 'member',
		bankCode: '',
		bankAccount: '',
		color: '#6c8b70'
	};
}
export async function requireGroup(
	store: Store,
	groupId: string,
	uid: string,
	admin = false,
	transaction?: string
) {
	if (!/^[\w-]{1,100}$/.test(groupId)) throw new DomainError('Nhóm không hợp lệ.', 400);
	const group = await store.get<Group>(`groups/${groupId}`, transaction);
	const member = await store.get<Member>(`groups/${groupId}/members/${uid}`, transaction);
	if (!group || !member?.active) throw new DomainError('Bạn chưa được kích hoạt trong nhóm này.', 403);
	if (admin && member.role !== 'admin')
		throw new DomainError('Chỉ quản trị viên của nhóm được thao tác.', 403);
	return { group, member };
}
export async function activeGroupsForUser(store: Store, uid: string): Promise<GroupSummary[]> {
	const all = await store.list<Group>('groups');
	if (!all.length) return [];
	const members = await store.getMany<Member>(all.map((group) => `groups/${group.id}/members/${uid}`));
	const groups: GroupSummary[] = [];
	for (const group of all) {
		const member = members.get(`groups/${group.id}/members/${uid}`);
		if (member?.active) groups.push({ ...group, role: member.role });
	}
	return groups;
}
export async function session(store: Store, user: GlobalUser) {
	const groups = await activeGroupsForUser(store, user.id);
	return {
		user,
		groups,
		selectedGroupId: groups.find((group) => group.id === user.lastActiveGroupId)?.id ?? groups[0]?.id ?? null
	};
}
const MAX_DELTA_STEPS = 50;

function compactStateBills(state: AppState): AppState {
	return { ...state, bills: state.bills.map(compactBillMemberNames) };
}

async function readGroupState(store: Store, groupId: string, uid: string, transaction: string) {
	const { group } = await requireGroup(store, groupId, uid, false, transaction);
	const state = { version: group.version } as AppState;
	const entries = await Promise.all(
		collectionKeys.map((key) => store.list(`groups/${groupId}/${key}`, transaction))
	);
	collectionKeys.forEach((key, index) => {
		(state[key] as unknown[]) = entries[index];
	});
	return { group, state };
}
/** A poll that already holds `knownVersion` costs two document reads instead of the whole group. */
export async function loadGroup(
	store: Store,
	groupId: string,
	uid: string,
	knownVersion?: number,
	options: { delta?: boolean } = {}
) {
	if (knownVersion !== undefined) {
		const { group } = await requireGroup(store, groupId, uid);
		if (group.version === knownVersion) return { unchanged: true as const, group, actor: uid };
		if (options.delta && group.version > knownVersion && group.version - knownVersion <= MAX_DELTA_STEPS) {
			const deltaCount = group.version - knownVersion;
			const deltaPaths = Array.from(
				{ length: deltaCount },
				(_, index) => `groups/${groupId}/deltas/${knownVersion + 1 + index}`
			);
			const deltaMap = await store.getMany<GroupDelta>(deltaPaths);
			if (deltaPaths.every((path, index) => deltaMap.get(path)?.version === knownVersion + 1 + index)) {
				const changes: GroupDeltaChanges = {};
				const merged = new Map<CollectionKey, Map<string, { id: string }>>();
				for (const path of deltaPaths) {
					const delta = deltaMap.get(path)!;
					for (const key of collectionKeys) {
						const entries = delta.changes?.[key];
						if (!entries?.length) continue;
						let map = merged.get(key);
						if (!map) {
							map = new Map();
							merged.set(key, map);
						}
						for (const entry of entries as { id: string }[]) map.set(entry.id, entry);
					}
				}
				for (const [key, map] of merged)
					changes[key] = Array.from(map.values()).map((entry) =>
						key === 'bills' ? compactBillMemberNames(entry as Bill) : entry
					) as never;
				return {
					delta: true as const,
					fromVersion: knownVersion,
					group,
					actor: uid,
					changes
				};
			}
		}
	}
	return store.transaction(async (tx) => {
		const loaded = await readGroupState(store, groupId, uid, tx);
		return {
			group: loaded.group,
			state: compactStateBills(loaded.state),
			actor: uid
		};
	});
}
export async function groupCommand(
	store: Store,
	groupId: string,
	uid: string,
	command: string,
	input: unknown
) {
	return store.transaction(async (tx, writes) => {
		const { group, state } = await readGroupState(store, groupId, uid, tx);
		if (command === 'saveMember') {
			const id = (input as { id?: string })?.id;
			if (!state.members.some((member) => member.id === id))
				throw new DomainError('Đồng bộ thành viên từ Discord trước khi chỉnh sửa.', 400);
			if (!/^discord_\d{17,20}$/.test(id ?? ''))
				throw new DomainError('ID thành viên phải lấy từ Discord.', 400);
		}
		const before = structuredClone(state);
		if (command === 'importLedger') {
			const entries = (input as { entries?: { from: string; to: string }[] })?.entries;
			if (
				!Array.isArray(entries) ||
				entries.some(
					(entry) =>
						!state.members.some((member) => member.id === entry.from) ||
						!state.members.some((member) => member.id === entry.to)
				)
			)
				throw new DomainError('Tệp nhập phải dùng ID Discord của thành viên đã có trong nhóm.', 400);
		}
		const result = applyCommand(state, uid, command, input);
		const changes: GroupDeltaChanges = {};
		for (const key of collectionKeys) {
			const originals = new Map(before[key].map((entry) => [entry.id, JSON.stringify(entry)]));
			const updated: unknown[] = [];
			for (const entry of state[key])
				if (originals.get(entry.id) !== JSON.stringify(entry)) {
					writes.push(store.write(`groups/${groupId}/${key}/${entry.id}`, entry));
					updated.push(entry);
				}
			if (updated.length) changes[key] = updated as never;
		}
		writes.push(store.write(`groups/${groupId}`, { ...group, version: state.version }));
		if (state.version > group.version)
			writes.push(
				store.write(`groups/${groupId}/deltas/${state.version}`, {
					version: state.version,
					changes
				})
			);
		if (writes.length > 450)
			throw new DomainError('Thao tác có quá nhiều bản ghi. Hãy chia thành các lô nhỏ hơn.', 400);
		return {
			state: compactStateBills(state),
			result,
			actor: uid,
			group: { ...group, version: state.version }
		};
	});
}
export async function createGroup(store: Store, user: GlobalUser, env: Env, name: string, guildId: string) {
	if (user.role !== 'admin') throw new DomainError('Chỉ quản trị viên hệ thống được tạo nhóm.', 403);
	const discord = new Discord(env);
	const guild = (await discord.guilds()).find((entry) => entry.id === guildId);
	if (!guild) throw new DomainError('Máy chủ Discord không hợp lệ.', 400);
	const profiles = await discord.members(guildId);
	if (profiles.length > 200)
		throw new DomainError('Nhóm hiện hỗ trợ tối đa 200 thành viên. Chọn máy chủ nhỏ hơn.', 400);
	const group: Group = {
		id: crypto.randomUUID(),
		name,
		discordGuildId: guildId,
		createdBy: user.id,
		createdAt: new Date().toISOString(),
		version: 1
	};
	return store.transaction(async (tx, writes) => {
		const current = await store.get<GlobalUser>(`users/${user.id}`, tx);
		if (current?.role !== 'admin') throw new DomainError('Bạn không có quyền tạo nhóm.', 403);
		if (await store.get(`discordGuilds/${guildId}`, tx))
			throw new DomainError('Máy chủ này đã liên kết với một nhóm.', 409);
		const members = profiles.map((profile) => groupMember(profile, env));
		const creator = members.find((member) => member.id === user.id);
		if (creator) {
			creator.active = true;
			creator.role = 'admin';
		} else
			members.push({
				id: user.id,
				name: user.name,
				avatarUrl: user.avatarUrl,
				active: true,
				role: 'admin',
				bankCode: '',
				bankAccount: '',
				color: '#44735a'
			});
		const existingUsers = await store.getMany<GlobalUser>(
			profiles.map((profile) => `users/${userId(profile.id)}`),
			tx
		);
		for (const profile of profiles) {
			const existing = existingUsers.get(`users/${userId(profile.id)}`);
			if (!existing) writes.push(store.write(`users/${userId(profile.id)}`, profileUser(profile, null, env)));
		}
		writes.push(
			store.write(`groups/${group.id}`, group, true),
			store.write(`discordGuilds/${guildId}`, { guildId, groupId: group.id }, true)
		);
		for (const member of members) writes.push(store.write(`groups/${group.id}/members/${member.id}`, member));
		writes.push(store.write(`users/${user.id}`, { ...current, lastActiveGroupId: group.id }));
		if (writes.length > 450) throw new DomainError('Có quá nhiều thành viên mới cho một lần tạo nhóm.', 400);
		return group;
	});
}
/** Changes group metadata and the unique Discord-server association in one transaction. */
export async function configureGroup(
	store: Store,
	env: Env,
	groupId: string,
	uid: string,
	name: string,
	guildId: string
): Promise<Group> {
	const { group: before } = await requireGroup(store, groupId, uid, true);
	if (
		guildId !== before.discordGuildId &&
		!(await new Discord(env).guilds()).some((guild) => guild.id === guildId)
	)
		throw new DomainError('Máy chủ Discord không hợp lệ.', 400);
	return store.transaction(async (tx, writes) => {
		const { group } = await requireGroup(store, groupId, uid, true, tx);
		if (group.discordGuildId !== before.discordGuildId)
			throw new DomainError('Cấu hình nhóm đã thay đổi. Vui lòng mở lại.', 409);
		if (guildId !== group.discordGuildId) {
			const destination = await store.get<{ groupId: string }>(`discordGuilds/${guildId}`, tx);
			const previous = await store.get<{ groupId: string }>(`discordGuilds/${group.discordGuildId}`, tx);
			if (destination && destination.groupId !== groupId)
				throw new DomainError('Máy chủ này đã liên kết với một nhóm.', 409);
			if (previous?.groupId === groupId) writes.push(store.delete(`discordGuilds/${group.discordGuildId}`));
			writes.push(store.write(`discordGuilds/${guildId}`, { guildId, groupId }, !destination));
		}
		const updated = { ...group, name, discordGuildId: guildId, version: group.version + 1 };
		const audit = {
			id: crypto.randomUUID(),
			actor: uid,
			action: 'configureGroup',
			reference: groupId,
			date: new Date().toISOString()
		};
		writes.push(
			store.write(`groups/${groupId}`, updated),
			store.write(`groups/${groupId}/audit/${audit.id}`, audit),
			store.write(`groups/${groupId}/deltas/${updated.version}`, {
				version: updated.version,
				changes: { audit: [audit] }
			})
		);
		return updated;
	});
}

export async function syncMembers(store: Store, env: Env, groupId: string, user: GlobalUser) {
	const { group } = await requireGroup(store, groupId, user.id, true);
	const profiles = await new Discord(env).members(group.discordGuildId, true);
	if (profiles.length > 200)
		throw new DomainError('Đồng bộ hiện hỗ trợ tối đa 200 thành viên mỗi máy chủ.', 400);
	await store.transaction(async (tx, writes) => {
		const { group: current } = await requireGroup(store, groupId, user.id, true, tx);
		const existingMembers = await store.getMany<Member>(
			profiles.map((profile) => `groups/${groupId}/members/${userId(profile.id)}`),
			tx
		);
		const existingUsers = await store.getMany<GlobalUser>(
			profiles.map((profile) => `users/${userId(profile.id)}`),
			tx
		);
		const addedMembers: Member[] = [];
		for (const profile of profiles) {
			const uid = userId(profile.id);
			const member = existingMembers.get(`groups/${groupId}/members/${uid}`);
			const globalUser = existingUsers.get(`users/${uid}`);
			if (!member) {
				const created = groupMember(profile, env);
				addedMembers.push(created);
				writes.push(store.write(`groups/${groupId}/members/${uid}`, created));
			}
			if (!globalUser) writes.push(store.write(`users/${uid}`, profileUser(profile, null, env)));
		}
		const version = current.version + 1;
		const audit = {
			id: crypto.randomUUID(),
			actor: user.id,
			action: 'syncDiscordMembers',
			reference: groupId,
			date: new Date().toISOString()
		};
		writes.push(
			store.write(`groups/${groupId}`, { ...current, version }),
			store.write(`groups/${groupId}/audit/${audit.id}`, audit),
			store.write(`groups/${groupId}/deltas/${version}`, {
				version,
				changes: {
					...(addedMembers.length ? { members: addedMembers } : {}),
					audit: [audit]
				}
			})
		);
	});
	return loadGroup(store, groupId, user.id);
}
