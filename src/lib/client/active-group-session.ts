import { writable } from 'svelte/store';
import { applyGroupDelta } from '../domain/ledger';
import {
	updateSettlementFlowPreference,
	type AppState,
	type Group,
	type Receipt,
	type Session,
	type SettlementFlowUpdate
} from '../domain/types';
import type { GroupState, GroupStateReply } from './api';
import { ApiError } from './api-error';
import type { CachedGroupState, GroupStateCache } from './group-cache';

type SessionApi = Pick<
	typeof import('./api'),
	| 'initializeAuth'
	| 'logout'
	| 'getSession'
	| 'selectGroup'
	| 'fetchState'
	| 'sendCommand'
	| 'saveDiscordNotificationPreference'
	| 'saveSettlementFlowPreference'
	| 'saveNotificationCursor'
>;
type Snapshot = {
	session: Session | null;
	active: (GroupState & { command: (command: string, input: unknown) => Promise<string> }) | null;
	loading: boolean;
	busy: boolean;
	error: string;
};
type GroupContext = {
	selecting: boolean;
	commands: number;
	issued: number;
	applied: number;
};
type GroupPrefetch = {
	groupId: string;
	session: Promise<Session>;
	cached: Promise<CachedGroupState | null>;
	state: Promise<GroupStateReply | null>;
	cancel: () => void;
};
type PrefetchSeed = { groupId: string; uid: string };

const deniedLink = 'Bạn chưa được kích hoạt trong nhóm của liên kết này.';
const RECENT_DELIVERY_MS = 10 * 60 * 1000;
const GROUP_HINT_PREFIX = 'split-food-bill:active-group:';

function readGroupHint(uid: string): string | null {
	if (typeof window === 'undefined') return null;
	try {
		return localStorage.getItem(`${GROUP_HINT_PREFIX}${uid}`);
	} catch {
		return null;
	}
}

function writeGroupHint(uid: string, groupId: string) {
	if (typeof window === 'undefined') return;
	try {
		localStorage.setItem(`${GROUP_HINT_PREFIX}${uid}`, groupId);
	} catch {
		/* A browser that blocks storage simply loses the prefetch hint. */
	}
}

function hasActiveDelivery(receipts: Receipt[], now = Date.now()) {
	return receipts.some((receipt) => {
		if (!['queued', 'sending'].includes(receipt.status)) return false;
		const createdAt = Date.parse(receipt.createdAt);
		return Number.isFinite(createdAt) && now - createdAt < RECENT_DELIVERY_MS;
	});
}

export class GroupSessionChanged extends Error {
	constructor() {
		super('Nhóm hiện tại đã thay đổi.');
	}
}

export function createActiveGroupSession(
	api: SessionApi,
	requestedGroup: () => string | null,
	cache?: GroupStateCache | null
) {
	let snapshot: Snapshot = { session: null, active: null, loading: true, busy: false, error: '' };
	const store = writable(snapshot);
	let context: GroupContext = { selecting: false, commands: 0, issued: 0, applied: 0 };
	let account = 0;
	let persistedGroupId: string | null = null;
	let selectionWrites = Promise.resolve();
	let preferenceWrites = Promise.resolve();

	function publish(change: Partial<Snapshot>) {
		snapshot = { ...snapshot, ...change };
		store.set(snapshot);
	}

	function beginSelection(change: Partial<Snapshot> = {}) {
		const current: GroupContext = { selecting: true, commands: 0, issued: 0, applied: 0 };
		context = current;
		publish({ busy: true, error: '', ...change });
		return current;
	}

	function finishSelection(current: GroupContext) {
		if (current !== context) return;
		current.selecting = false;
		publish({ loading: false, busy: false });
	}

	function withGroup(session: Session, next: Group): Session {
		return {
			...session,
			groups: session.groups.map((group) =>
				group.id === next.id && group.version <= next.version ? { ...group, ...next } : group
			)
		};
	}

	function updateGroup(next: Group) {
		const { session, active } = snapshot;
		if (!session) return;
		publish({
			session: withGroup(session, next),
			active:
				active?.group.id === next.id && active.group.version <= next.version
					? { ...active, group: next }
					: active
		});
	}

	async function resolveStateReply(
		groupId: string,
		reply: GroupStateReply,
		baseState?: AppState
	): Promise<GroupState | null> {
		if ('unchanged' in reply) {
			if (!baseState) return null;
			return { group: reply.group, actor: reply.actor, state: baseState };
		}
		if ('delta' in reply) {
			if (baseState && reply.fromVersion === baseState.version)
				return {
					group: reply.group,
					actor: reply.actor,
					state: applyGroupDelta(baseState, reply.group.version, reply.changes)
				};
			return api.fetchState(groupId);
		}
		return reply;
	}

	function publishActive(current: GroupContext, session: Session, active: GroupState) {
		const latest = withGroup(snapshot.session ?? session, active.group);
		const group = latest.groups.find((entry) => entry.id === active.group.id) ?? active.group;
		writeGroupHint(latest.user.id, active.group.id);
		// Keep commands bound to the selection that supplied the view's data.
		publish({
			active: {
				...active,
				group,
				command: (command, input) => send(active.group.id, command, input, current)
			},
			session: { ...latest, selectedGroupId: active.group.id },
			loading: false
		});
	}

	function startPrefetch(current: GroupContext, seed: PrefetchSeed): GroupPrefetch {
		let cancelled = false;
		const session = api.getSession();
		const cached = cache ? cache.read(seed.uid, seed.groupId) : Promise.resolve(null);
		// The state endpoint is authenticated by the bearer token and does not need the session reply.
		// Start it as soon as the cached version is known so both requests overlap.
		const state = cached.then((value) => {
			if (cancelled || current !== context) return null;
			const knownVersion =
				value && !hasActiveDelivery(value.state.receipts) ? value.state.version : undefined;
			return knownVersion !== undefined
				? api.fetchState(seed.groupId, knownVersion)
				: api.fetchState(seed.groupId);
		});
		// A prefetched request can become irrelevant after an early session rejection or group switch.
		void cached.catch(() => {});
		void state.catch(() => {});
		return {
			groupId: seed.groupId,
			session,
			cached,
			state,
			cancel: () => {
				cancelled = true;
			}
		};
	}

	async function loadGroup(
		current: GroupContext,
		explicitId: string | null,
		isLink = false,
		prefetchSeed?: PrefetchSeed
	) {
		try {
			await preferenceWrites;
			if (current !== context) return false;
			const prefetch = prefetchSeed ? startPrefetch(current, prefetchSeed) : null;
			const session = await (prefetch?.session ?? api.getSession());
			if (current !== context) return false;
			if (persistedGroupId === null || snapshot.session?.user.id !== session.user.id)
				persistedGroupId = session.selectedGroupId;
			const groupId = explicitId ?? session.selectedGroupId;
			if (snapshot.session && snapshot.session.user.id !== session.user.id) {
				account++;
				publish({ session, active: null });
			} else publish({ session });
			if (isLink && !session.groups.some((group) => group.id === groupId)) throw new Error(deniedLink);
			if (!groupId) {
				publish({ active: null });
				return false;
			}
			const usePrefetch = prefetch?.groupId === groupId;
			if (prefetch && !usePrefetch) prefetch.cancel();
			const cached = usePrefetch
				? await prefetch!.cached
				: cache
					? await cache.read(session.user.id, groupId)
					: null;
			if (current !== context) return false;
			if (cached && cached.group.id === groupId && cached.actor === session.user.id)
				publishActive(current, snapshot.session ?? session, cached);
			if (groupId !== persistedGroupId) {
				persistedGroupId = groupId;
				// The Worker remembers selection. Finish an earlier write before persisting a newer choice.
				const write = selectionWrites.then(async () => {
					if (current === context) await api.selectGroup(groupId);
				});
				selectionWrites = write.catch(() => {
					persistedGroupId = null;
				});
				await write;
				if (current !== context) return false;
			}
			const knownVersion =
				cached && !hasActiveDelivery(cached.state.receipts) ? cached.state.version : undefined;
			let reply: GroupStateReply | null;
			if (usePrefetch) {
				reply = await prefetch!.state;
				if (!reply) return false;
			} else
				reply =
					knownVersion !== undefined
						? await api.fetchState(groupId, knownVersion)
						: await api.fetchState(groupId);
			if (current !== context) return false;
			if (reply.group.id !== groupId || reply.actor !== session.user.id)
				throw new Error('Không tải được dữ liệu của nhóm đã chọn.');
			const active =
				(await resolveStateReply(groupId, reply, cached?.state)) ?? (await api.fetchState(groupId));
			if (current !== context) return false;
			if (active.group.id !== groupId || active.actor !== session.user.id)
				throw new Error('Không tải được dữ liệu của nhóm đã chọn.');
			void cache?.write(active);
			publishActive(current, snapshot.session ?? session, active);
			return true;
		} catch (cause) {
			if (current !== context) return false;
			if (cause instanceof ApiError && cause.status === 403 && snapshot.session && snapshot.active)
				void cache?.remove(snapshot.session.user.id, snapshot.active.group.id);
			if (cause instanceof ApiError && cause.status === 401) await signOut();
			else {
				const error =
					isLink && cause instanceof ApiError && cause.status === 403 ? deniedLink : (cause as Error).message;
				publish({ active: null, error });
			}
			return false;
		} finally {
			finishSelection(current);
		}
	}

	async function initialize() {
		account++;
		const current = beginSelection({ active: null, loading: true });
		try {
			const auth = await api.initializeAuth();
			if (current !== context) return;
			if (auth.signedIn) {
				const groupId = requestedGroup();
				const uid = auth.uid ?? '';
				const prefetchGroup = groupId ?? (uid ? readGroupHint(uid) : null);
				const prefetchSeed = uid && prefetchGroup ? { groupId: prefetchGroup, uid } : undefined;
				await loadGroup(current, groupId, !!groupId, prefetchSeed);
			} else publish({ session: null });
		} catch (cause) {
			if (current === context) publish({ error: (cause as Error).message });
		} finally {
			if (current.selecting) finishSelection(current);
		}
	}

	function select(groupId: string) {
		if (!snapshot.session || snapshot.loading) return Promise.resolve(false);
		return loadGroup(beginSelection(), groupId);
	}

	async function signOut() {
		account++;
		persistedGroupId = null;
		const current = beginSelection({ session: null, active: null, loading: true });
		try {
			await api.logout();
		} catch (cause) {
			if (current === context) publish({ error: (cause as Error).message });
		} finally {
			finishSelection(current);
		}
	}

	function acceptSnapshot(current: GroupContext, request: number, state: AppState, group?: Group) {
		const { active, session } = snapshot;
		if (current !== context || !active || !session) return;
		if (
			state.version < active.state.version ||
			(state.version === active.state.version && request < current.applied)
		)
			return;
		current.applied = Math.max(current.applied, request);
		const nextGroup = group && group.version >= active.group.version ? group : active.group;
		void cache?.write({ actor: active.actor, group: nextGroup, state });
		publish({
			active: {
				...active,
				state,
				group: nextGroup
			},
			session: group ? withGroup(session, group) : session
		});
	}

	async function refresh() {
		const { active } = snapshot;
		const current = context;
		if (!active || current.selecting) return;
		const request = ++current.issued;
		const groupId = active.group.id;
		// Notification delivery can change receipts without bumping the ledger version.
		const delivering = hasActiveDelivery(active.state.receipts);
		try {
			const reply = await api.fetchState(groupId, delivering ? undefined : active.state.version);
			if (current !== context || reply.group.id !== groupId || reply.actor !== active.actor) return;
			if ('unchanged' in reply) {
				if (request >= current.applied) {
					current.applied = request;
					updateGroup(reply.group);
				}
			} else if ('delta' in reply) {
				if (request < current.applied) return;
				const latest = snapshot.active;
				if (!latest || latest.group.id !== groupId) return;
				if (reply.fromVersion === latest.state.version) {
					acceptSnapshot(
						current,
						request,
						applyGroupDelta(latest.state, reply.group.version, reply.changes),
						reply.group
					);
				} else if (reply.group.version > latest.state.version) {
					const full = await api.fetchState(groupId);
					if (current !== context || full.group.id !== groupId || full.actor !== active.actor) return;
					acceptSnapshot(current, request, full.state, full.group);
				}
			} else acceptSnapshot(current, request, reply.state, reply.group);
		} catch (cause) {
			if (current !== context || request < current.applied) return;
			if (cause instanceof ApiError && cause.status === 401) await signOut();
			else if (cause instanceof ApiError && cause.status === 403) {
				void cache?.remove(active.actor, groupId);
				const linkedGroup = requestedGroup() === groupId ? groupId : null;
				await loadGroup(beginSelection({ active: null }), linkedGroup, !!linkedGroup);
			} else throw cause;
		}
	}

	async function send(groupId: string, command: string, input: unknown, current?: GroupContext) {
		const signedInAccount = account;
		if (!snapshot.session || (current && (current !== context || current.selecting)))
			throw new GroupSessionChanged();
		const activeContext = !context.selecting && snapshot.active?.group.id === groupId ? context : undefined;
		const request = activeContext ? ++activeContext.issued : 0;
		if (current) {
			current.commands++;
			publish({ busy: true });
		}
		try {
			const reply = await api.sendCommand(groupId, command, input);
			if (signedInAccount !== account || (current && current !== context)) throw new GroupSessionChanged();
			const { group } = reply;
			if (group && group.id !== groupId) throw new Error('Không tải được dữ liệu của nhóm đã chọn.');
			if (activeContext && activeContext === context)
				acceptSnapshot(activeContext, request, reply.state, group);
			else if (group) updateGroup(group);
			return reply.result.reference || 'ok';
		} catch (cause) {
			if (signedInAccount !== account || (current && current !== context)) throw new GroupSessionChanged();
			if (
				activeContext === context &&
				request >= context.applied &&
				cause instanceof ApiError &&
				(cause.status === 401 || cause.status === 403)
			)
				void refresh().catch(() => {});
			throw cause;
		} finally {
			if (current && current === context) {
				current.commands--;
				publish({ busy: current.commands > 0 });
			}
		}
	}

	async function changeDiscordNotificationPreference(enabled: boolean) {
		if (!snapshot.session) throw new GroupSessionChanged();
		const signedInAccount = account;
		const {
			preferences: { discordBillNotifications }
		} = await api.saveDiscordNotificationPreference(enabled);
		const { session } = snapshot;
		if (!session || account !== signedInAccount) return;
		const user = { ...session.user, preferences: { ...session.user.preferences, discordBillNotifications } };
		publish({ session: { ...session, user } });
	}

	function changeSettlementFlowPreference(groupId: string, change: SettlementFlowUpdate) {
		const { session } = snapshot;
		if (!session || snapshot.active?.group.id !== groupId) return Promise.resolve();
		const signedInAccount = account;
		const flow = session.user.preferences?.settlementFlow;
		const updated = updateSettlementFlowPreference(flow?.[groupId], change);
		const user = {
			...session.user,
			preferences: { ...session.user.preferences, settlementFlow: { ...flow, [groupId]: updated } }
		};
		publish({ session: { ...session, user } });
		const write = preferenceWrites.then(async () => {
			if (account === signedInAccount) await api.saveSettlementFlowPreference(groupId, change);
		});
		preferenceWrites = write.catch(() => {});
		return write.catch((cause: unknown) => {
			if (account === signedInAccount) throw cause;
		});
	}

	function changeNotificationCursor(groupId: string, cursor: string | null) {
		const { session } = snapshot;
		if (!session || snapshot.active?.group.id !== groupId) return Promise.resolve();
		const signedInAccount = account;
		const notifications = session.user.preferences?.notifications;
		const user = {
			...session.user,
			preferences: {
				...session.user.preferences,
				notifications: {
					...notifications,
					[groupId]: { ...notifications?.[groupId], cursor }
				}
			}
		};
		publish({ session: { ...session, user } });
		const write = preferenceWrites.then(async () => {
			if (account === signedInAccount) await api.saveNotificationCursor(groupId, cursor);
		});
		preferenceWrites = write.catch(() => {});
		return write.catch((cause: unknown) => {
			if (account === signedInAccount) throw cause;
		});
	}

	return {
		subscribe: store.subscribe,
		initialize,
		select,
		signOut,
		refresh,
		configure: (groupId: string, command: string, input: unknown) => send(groupId, command, input),
		changeDiscordNotificationPreference,
		changeSettlementFlowPreference,
		changeNotificationCursor
	};
}
