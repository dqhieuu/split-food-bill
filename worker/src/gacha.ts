import { z } from 'zod';
import { checkIn, emptyGachaState, type GachaState } from '../../src/lib/domain/check-in';
import { pull, secureRandom, toPulledCard, type PulledCard } from '../../src/lib/domain/gacha';
import { DomainError, localDate } from '../../src/lib/domain/ledger';
import { requireGroup } from './groups';
import type { DataStore } from './store';

/**
 * One document per member, outside the group's seven bill collections and without touching the group version, so
 * balances, polling, backups and restores never see it. A database reset walks every collection and removes it.
 */
const pathOf = (groupId: string, uid: string) => `groups/${groupId}/gacha/${uid}`;
type SavedGacha = GachaState & { lastPull?: { id: string; pulled: PulledCard[] } };
export type GachaReply = { state: GachaState; today: string };

const pullRequest = z.object({ count: z.union([z.literal(1), z.literal(10)]), requestId: z.uuid() }).strict();
const visible = ({ lastPull: _, ...state }: SavedGacha): GachaState => state;

/** The server owns the date, the rolls and the draw; `now` and `random` are parameters for tests only. */
export async function readGacha(
	store: DataStore,
	groupId: string,
	uid: string,
	now = new Date()
): Promise<GachaReply> {
	await requireGroup(store, groupId, uid);
	const saved = await store.get<SavedGacha>(pathOf(groupId, uid));
	return { state: visible(saved ?? emptyGachaState()), today: localDate(now) };
}

/** A second tap or tab on the same day earns 0: the serializable transaction sees the first one. */
export async function gachaCheckIn(
	store: DataStore,
	groupId: string,
	uid: string,
	now = new Date()
): Promise<GachaReply & { reward: number }> {
	const today = localDate(now);
	return store.transaction(async (tx, writes) => {
		await requireGroup(store, groupId, uid, false, tx);
		const saved: SavedGacha = (await store.get<SavedGacha>(pathOf(groupId, uid), tx)) ?? emptyGachaState();
		const result = checkIn(saved, today);
		if (!result) return { state: visible(saved), today, reward: 0 };
		const next: SavedGacha = { ...saved, ...result.state };
		writes.push(store.write(pathOf(groupId, uid), next));
		return { state: visible(next), today, reward: result.reward };
	});
}

/** Repeating a request id returns the cards already drawn, so a retry after a lost reply never spends twice. */
export async function gachaPull(
	store: DataStore,
	groupId: string,
	uid: string,
	input: unknown,
	now = new Date(),
	random: () => number = secureRandom
): Promise<GachaReply & { pulled: PulledCard[] }> {
	const { count, requestId } = pullRequest.parse(input);
	const today = localDate(now);
	return store.transaction(async (tx, writes) => {
		await requireGroup(store, groupId, uid, false, tx);
		const saved: SavedGacha = (await store.get<SavedGacha>(pathOf(groupId, uid), tx)) ?? emptyGachaState();
		if (saved.lastPull?.id === requestId)
			return { state: visible(saved), today, pulled: saved.lastPull.pulled };
		if (saved.rolls < count) throw new DomainError('Không đủ lượt quay.', 409);
		const { state, results } = pull(visible(saved), count, random, today);
		const pulled = results.map(toPulledCard);
		const next: SavedGacha = { ...state, lastPull: { id: requestId, pulled } };
		writes.push(store.write(pathOf(groupId, uid), next));
		return { state, today, pulled };
	});
}

export async function gachaRoute(
	store: DataStore,
	groupId: string,
	uid: string,
	action: string | undefined,
	request: Request
): Promise<GachaReply> {
	if (!action && request.method === 'GET') return readGacha(store, groupId, uid);
	if (action === 'check-in' && request.method === 'POST') return gachaCheckIn(store, groupId, uid);
	if (action === 'pull' && request.method === 'POST')
		return gachaPull(store, groupId, uid, await request.json());
	throw new DomainError('Không tìm thấy API.', 404);
}
