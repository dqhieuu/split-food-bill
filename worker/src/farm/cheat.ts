import { z } from 'zod';
import {
	CHEAT_ROLLS,
	LUCKY,
	allCards,
	dogToLose,
	drawFor,
	maxed,
	rewind,
	swapPair,
	withBones,
	withBoxes,
	withCards,
	withItems,
	withoutLimits,
	CHEAT_COPIES,
	type Cheat,
	type Luck
} from '../../../src/lib/domain/farm/cheat';
import { secure } from '../../../src/lib/domain/farm/chance';
import { HOUR_MS, MAX_LEVEL, UNLOCK } from '../../../src/lib/domain/farm/config';
import { newFarm } from '../../../src/lib/domain/farm/layout';
import type { CardKey, FarmReply, Time } from '../../../src/lib/domain/farm/types';
import type { GachaState } from '../../../src/lib/domain/check-in';
import { DomainError } from '../../../src/lib/domain/ledger';
import { requireGroup } from '../groups';
import type { DataStore } from '../store';
import { Turn, farmPath, gachaPath, logPath, readDiary, visible, type Player, type SavedFarm } from './store';
import { farmAction } from './index';

/*
 * Cheats for trying out the farm. `route` in `worker/src/index.ts` only comes here on a local Worker; in production
 * the address does not exist. The rules of the game are not touched: a cheat sets up a farm, the real actions play.
 */

const backupPath = (groupId: string, uid: string) => `groups/${groupId}/farmCheat/${uid}`;
type Backup = { farm: SavedFarm; gacha: GachaState | null };
type CheatReply = FarmReply | { farm: null; now: Time };

const plain = <T extends string>(...names: T[]) => z.object({ do: z.enum(names) }).strict();
const cheat = z.union([
	plain('all', 'bones', 'items', 'cards', 'boxes', 'rolls', 'limits'),
	plain('neighbours', 'robbed', 'offered', 'reset', 'restore'),
	z.object({ do: z.literal('level'), level: z.number().int().min(1).max(MAX_LEVEL) }).strict(),
	z.object({ do: z.literal('time'), hours: z.number().int().min(1).max(720) }).strict()
]) satisfies z.ZodType<Cheat>;
const luck = z.enum(['best', 'worst']);

const NEIGHBOUR = { level: 20, bones: 1_000_000, dogs: 8, copies: 3 };

/** Changes farms in one transaction. What the member had before the first cheat is kept for `restore`. */
async function change(
	store: DataStore,
	groupId: string,
	uid: string,
	now: Time,
	work: (turn: Turn, me: Player) => void | Promise<void>
): Promise<FarmReply> {
	return store.transaction(async (tx, writes) => {
		await requireGroup(store, groupId, uid, false, tx);
		const turn = new Turn(store, tx, writes, groupId, now, secure);
		const [me] = await turn.load([uid]);
		if (!me) throw new DomainError('Nhận chòi trước rồi hãy bật cheat nhé.', 409);
		if (!(await store.get(backupPath(groupId, uid), tx))) {
			const gacha = await store.get<GachaState>(gachaPath(groupId, uid), tx);
			writes.push(store.write(backupPath(groupId, uid), { farm: me.farm, gacha } satisfies Backup));
		}
		const before = await readDiary(store, groupId, uid, tx);
		turn.now = Math.max(now, me.farm.seenAt, me.farm.settledAt, before.entries[0]?.at ?? 0);
		turn.me = me;
		await work(turn, me);
		me.arrange();
		// The next visit fills the shop and tells the news, as it does after any absence.
		await turn.save(before);
		return { farm: visible(me.farm), now: turn.now, news: [] };
	});
}

/** The farm of another member as a thief or a trader needs it. */
function ready(player: Player, now: Time) {
	player.farm = {
		...withoutLimits(player.farm),
		level: Math.max(player.farm.level, UNLOCK.raid),
		seenAt: Math.max(player.farm.seenAt, now),
		shieldUntil: 0,
		wardUntil: 0
	};
}

/** Every member gets a farm that can be robbed and traded with; those who have one keep it. */
async function settleNeighbours(turn: Turn, me: Player) {
	const uids = await turn.others(me.uid);
	if (!uids.length) throw new DomainError('Nhóm này chưa có ai khác để làm hàng xóm.', 409);
	const settled = new Set((await turn.load(uids)).map(({ uid }) => uid));
	const cards = allCards().filter((key) => key.endsWith(':plain'));
	for (const [index, uid] of uids.entries()) {
		if (settled.has(uid)) continue;
		const gacha = await turn.store.get<GachaState>(gachaPath(turn.groupId, uid), turn.tx);
		const player = turn.add(uid, newFarm(uid, turn.now), gacha);
		const own = Array.from(
			{ length: NEIGHBOUR.dogs },
			(_, i): CardKey => cards[(index * 5 + i * 7) % cards.length]
		);
		player.farm = withCards(
			player.cards,
			{ ...player.farm, level: NEIGHBOUR.level, bones: NEIGHBOUR.bones },
			own,
			NEIGHBOUR.copies
		);
	}
	for (const player of await turn.load(uids)) {
		ready(player, turn.now);
		player.arrange();
	}
	me.farm = { ...me.farm, robbed: {}, raids: { date: '', count: 0 } };
}

/** The first neighbour with a farm, readied to act on the member. */
async function someone(turn: Turn, me: Player): Promise<Player> {
	const [player] = await turn.load(await turn.others(me.uid));
	if (!player) throw new DomainError('Bấm "Mời hàng xóm" trước đã.', 409);
	ready(player, turn.now);
	return player;
}

/** A neighbour comes at night, by the real rules but with all the luck. */
async function getRobbed(store: DataStore, groupId: string, uid: string, now: Time): Promise<CheatReply> {
	let thief = '';
	let key: CardKey | undefined;
	await change(store, groupId, uid, now, async (turn, me) => {
		thief = (await someone(turn, me)).uid;
		me.farm = {
			...me.farm,
			level: Math.max(me.farm.level, UNLOCK.raid),
			seenAt: turn.now,
			shieldUntil: 0,
			wardUntil: 0,
			drunkGate: false,
			traps: []
		};
		me.arrange();
		key = dogToLose(me.farm);
		if (!key || me.farm.dogs.length < 3) throw new DomainError('Thả ít nhất 3 con ra trại trước đã.', 409);
	});
	const requestId = crypto.randomUUID();
	const raid = { uid, key, tools: [], revenge: false, requestId };
	await farmAction(store, groupId, thief, 'raid', raid, new Date(now), () => 0);
	// The loot stands in the thief's yard, or there would be nothing to take back.
	return change(store, groupId, uid, now, async (turn) => {
		const [player] = await turn.load([thief]);
		player.farm = {
			...player.farm,
			pinned: [key!, ...player.farm.pinned.filter((other) => other !== key)],
			allowed: [...new Set([...player.farm.allowed, key!])]
		};
		player.arrange();
	});
}

async function getOffer(store: DataStore, groupId: string, uid: string, now: Time): Promise<CheatReply> {
	const { give, want } = swapPair(secure());
	let friend = '';
	const reply = await change(store, groupId, uid, now, async (turn, me) => {
		const player = await someone(turn, me);
		friend = player.uid;
		player.farm = withCards(player.cards, player.farm, [give], 2);
		me.farm = withCards(me.cards, { ...me.farm, level: Math.max(me.farm.level, UNLOCK.trade) }, [want], 2);
	});
	await farmAction(store, groupId, friend, 'offer', { to: uid, give, want }, new Date(now));
	return reply;
}

/** `restore` brings back the farm from before the first cheat, `reset` leaves none at all. */
async function replace(
	store: DataStore,
	groupId: string,
	uid: string,
	clock: Time,
	way: 'reset' | 'restore'
): Promise<CheatReply> {
	return store.transaction(async (tx, writes) => {
		await requireGroup(store, groupId, uid, false, tx);
		const path = backupPath(groupId, uid);
		const backup = await store.get<Backup>(path, tx);
		const cards = gachaPath(groupId, uid);
		const farm = await store.get<SavedFarm>(farmPath(groupId, uid), tx);
		const [last] = (await readDiary(store, groupId, uid, tx)).entries;
		// Never earlier than the last answer, or the page takes this one for an old one and drops it.
		const now = Math.max(clock, farm?.seenAt ?? 0, farm?.settledAt ?? 0, last?.at ?? 0);
		if (way === 'reset') {
			if (!backup && farm)
				writes.push(store.write(path, { farm, gacha: await store.get<GachaState>(cards, tx) }));
			writes.push(store.delete(farmPath(groupId, uid)), store.delete(logPath(groupId, uid)));
			return { farm: null, now };
		}
		if (!backup) throw new DomainError('Chưa cheat lần nào nên không có gì để trả lại.', 409);
		writes.push(
			store.write(farmPath(groupId, uid), backup.farm),
			backup.gacha ? store.write(cards, backup.gacha) : store.delete(cards),
			store.delete(path)
		);
		return { farm: visible(backup.farm), now, news: [] };
	});
}

async function runCheat(
	store: DataStore,
	groupId: string,
	uid: string,
	input: Cheat,
	now: Time
): Promise<CheatReply> {
	const mine = (work: (turn: Turn, me: Player) => void | Promise<void>) =>
		change(store, groupId, uid, now, async (turn, me) => {
			// Paid up to now, so a cheat never changes what was earned before it.
			await turn.advance(me);
			await work(turn, me);
		});
	const giveRolls = (turn: Turn, me: Player) => {
		const cards = { ...me.cards, rolls: me.cards.rolls + CHEAT_ROLLS };
		turn.writes.push(store.write(gachaPath(groupId, uid), cards));
	};
	switch (input.do) {
		case 'all':
			return mine((turn, me) => {
				me.farm = maxed(me.cards, me.farm);
				giveRolls(turn, me);
			});
		case 'level':
			return mine((_, me) => void (me.farm = { ...me.farm, level: input.level }));
		case 'bones':
			return mine((_, me) => void (me.farm = withBones(me.farm)));
		case 'items':
			return mine((_, me) => void (me.farm = withItems(me.farm)));
		case 'cards':
			return mine((_, me) => void (me.farm = withCards(me.cards, me.farm, allCards(), CHEAT_COPIES)));
		case 'boxes':
			return mine((_, me) => void (me.farm = withBoxes(me.farm)));
		case 'rolls':
			return mine(giveRolls);
		case 'limits':
			return mine(async (turn, me) => {
				me.farm = withoutLimits(me.farm);
				if ((await turn.group()).party) await turn.changeGroup((group) => ({ ...group, party: null }));
			});
		case 'time':
			return change(store, groupId, uid, now, (_, me) => {
				me.farm = rewind(me.farm, input.hours * HOUR_MS);
			});
		case 'neighbours':
			return mine(settleNeighbours);
		case 'robbed':
			return getRobbed(store, groupId, uid, now);
		case 'offered':
			return getOffer(store, groupId, uid, now);
		case 'reset':
		case 'restore':
			return replace(store, groupId, uid, now, input.do);
	}
}

/** Null for a request that is none of its business and goes on to the real farm. */
export async function farmCheat(
	store: DataStore,
	groupId: string,
	uid: string,
	action: string | undefined,
	request: Request,
	clock = new Date()
): Promise<CheatReply | null> {
	if (request.method !== 'POST' || !action) return null;
	if (action === 'cheat')
		return runCheat(store, groupId, uid, cheat.parse(await request.json()), clock.getTime());
	const wanted = new URL(request.url).searchParams.get('luck');
	if (!wanted || !LUCKY.includes(action)) return null;
	const draw = drawFor(luck.parse(wanted) as Luck, action)!;
	// The time that has passed keeps its own luck.
	await farmAction(store, groupId, uid, 'visit', {}, clock);
	return farmAction(store, groupId, uid, action, await request.json(), clock, draw);
}
