import { z } from 'zod';
import {
	FINISH_IDS,
	checkIn,
	emptyGachaState,
	settleChristmas,
	type GachaState
} from '../../src/lib/domain/check-in';
import { badgeProfile, newLevels, type BadgeProfile } from '../../src/lib/domain/card-stats';
import { pull, secureRandom, toPulledCard, type PulledCard } from '../../src/lib/domain/gacha';
import { DomainError, localDate } from '../../src/lib/domain/ledger';
import { SHOWCASE_SIZE, canHang, gachaProfile, type GachaProfile } from '../../src/lib/domain/showcase';
import { recordPulls } from '../../src/lib/domain/pull-history';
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
const hangRequest = z
	.object({
		cards: z
			.array(z.object({ cardId: z.string().max(100), finish: z.enum(FINISH_IDS) }).strict())
			.max(SHOWCASE_SIZE)
	})
	.strict();
const badgeId = z.string().regex(/^[a-z0-9-]{1,40}$/);
const pinRequest = z
	.object({
		badges: z
			.array(badgeId)
			.max(5)
			.refine((ids) => new Set(ids).size === ids.length)
	})
	.strict();
const seenRequest = z
	.object({
		levels: z
			.record(badgeId, z.number().int().min(1).max(5))
			.refine((levels) => Object.keys(levels).length <= 200)
	})
	.strict();
/** Every read goes through here, so late Christmas rolls show at once and are saved with the next change. */
const settled = (saved: SavedGacha | null): SavedGacha => settleChristmas(saved ?? emptyGachaState());
const visible = ({ lastPull: _, ...state }: SavedGacha): GachaState => state;

/** The server owns the date, the rolls and the draw; `now` and `random` are parameters for tests only. */
export async function readGacha(
	store: DataStore,
	groupId: string,
	uid: string,
	now = new Date()
): Promise<GachaReply> {
	await requireGroup(store, groupId, uid);
	const saved = settled(await store.get<SavedGacha>(pathOf(groupId, uid)));
	return { state: visible(saved), today: localDate(now) };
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
		const saved = settled(await store.get<SavedGacha>(pathOf(groupId, uid), tx));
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
		const saved = settled(await store.get<SavedGacha>(pathOf(groupId, uid), tx));
		if (saved.lastPull?.id === requestId)
			return { state: visible(saved), today, pulled: saved.lastPull.pulled };
		if (saved.rolls < count) throw new DomainError('Không đủ lượt quay.', 409);
		const { state: drawn, results } = pull(visible(saved), count, random, today);
		const state: GachaState = { ...drawn, history: recordPulls(saved.history, results, today) };
		const pulled = results.map(toPulledCard);
		const next: SavedGacha = { ...state, lastPull: { id: requestId, pulled } };
		writes.push(store.write(pathOf(groupId, uid), next));
		return { state, today, pulled };
	});
}

/** Hangs the member's own dog cards on their profile; the saved collection decides which ones they may use. */
export async function gachaHang(
	store: DataStore,
	groupId: string,
	uid: string,
	input: unknown,
	now = new Date()
): Promise<GachaReply> {
	const { cards } = hangRequest.parse(input);
	return store.transaction(async (tx, writes) => {
		await requireGroup(store, groupId, uid, false, tx);
		const saved = settled(await store.get<SavedGacha>(pathOf(groupId, uid), tx));
		if (!canHang(saved, cards)) throw new DomainError('Chỉ treo được thẻ chó bạn đang có.', 409);
		const next: SavedGacha = { ...saved, showcase: cards };
		writes.push(store.write(pathOf(groupId, uid), next));
		return { state: visible(next), today: localDate(now) };
	});
}

/**
 * Pins achievements to the member's own profile. They are earned from bills and cards the client already has, so a pin
 * is only a wish: every client leaves out the ones that were not earned.
 */
export async function gachaPinBadges(
	store: DataStore,
	groupId: string,
	uid: string,
	input: unknown,
	now = new Date()
): Promise<GachaReply> {
	const { badges } = pinRequest.parse(input);
	return store.transaction(async (tx, writes) => {
		await requireGroup(store, groupId, uid, false, tx);
		const saved = settled(await store.get<SavedGacha>(pathOf(groupId, uid), tx));
		const next: SavedGacha = { ...saved, badges };
		writes.push(store.write(pathOf(groupId, uid), next));
		return { state: visible(next), today: localDate(now) };
	});
}

/** Remembers which levels the member was told about. `fresh` is what only this request added, so two tabs tell once. */
export async function gachaSeeBadges(
	store: DataStore,
	groupId: string,
	uid: string,
	input: unknown,
	now = new Date()
): Promise<GachaReply & { fresh: Record<string, number> }> {
	const { levels } = seenRequest.parse(input);
	return store.transaction(async (tx, writes) => {
		await requireGroup(store, groupId, uid, false, tx);
		const saved = settled(await store.get<SavedGacha>(pathOf(groupId, uid), tx));
		const fresh = newLevels(saved.badgesSeen, levels);
		if (!Object.keys(fresh).length) return { state: visible(saved), today: localDate(now), fresh };
		const next: SavedGacha = { ...saved, badgesSeen: { ...saved.badgesSeen, ...fresh } };
		writes.push(store.write(pathOf(groupId, uid), next));
		return { state: visible(next), today: localDate(now), fresh };
	});
}

/** Another member's board, for anyone active in the same group. */
export async function readGachaProfile(
	store: DataStore,
	groupId: string,
	uid: string,
	memberId: string,
	now = new Date()
): Promise<GachaProfile & BadgeProfile> {
	await requireGroup(store, groupId, uid);
	const [member, saved] = await Promise.all([
		store.get(`groups/${groupId}/members/${memberId}`),
		store.get<SavedGacha>(pathOf(groupId, memberId))
	]);
	if (!member) throw new DomainError('Không tìm thấy thành viên.', 404);
	const state = saved ?? emptyGachaState();
	return { ...gachaProfile(state, localDate(now)), ...badgeProfile(state) };
}

export async function gachaRoute(
	store: DataStore,
	groupId: string,
	uid: string,
	action: string | undefined,
	request: Request
): Promise<GachaReply | GachaProfile> {
	if (!action && request.method === 'GET') return readGacha(store, groupId, uid);
	if (action === 'check-in' && request.method === 'POST') return gachaCheckIn(store, groupId, uid);
	if (action === 'pull' && request.method === 'POST')
		return gachaPull(store, groupId, uid, await request.json());
	if (action === 'showcase' && request.method === 'POST')
		return gachaHang(store, groupId, uid, await request.json());
	if (action === 'badges' && request.method === 'POST')
		return gachaPinBadges(store, groupId, uid, await request.json());
	if (action === 'badges-seen' && request.method === 'POST')
		return gachaSeeBadges(store, groupId, uid, await request.json());
	if (action && request.method === 'GET') return readGachaProfile(store, groupId, uid, action);
	throw new DomainError('Không tìm thấy API.', 404);
}
