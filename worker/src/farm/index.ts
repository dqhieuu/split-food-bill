import { newFarm } from '../../../src/lib/domain/farm/layout';
import { secure, type Random } from '../../../src/lib/domain/farm/chance';
import type {
	FarmGroup,
	FarmReply,
	LogEntry,
	Neighbour,
	PotReply,
	Time,
	TradeOffer
} from '../../../src/lib/domain/farm/types';
import type { Marks } from '../../../src/lib/domain/farm/marks';
import { DomainError } from '../../../src/lib/domain/ledger';
import type { Bill, LedgerEntry } from '../../../src/lib/domain/types';
import { requireGroup } from '../groups';
import type { DataStore, Write } from '../store';
import { groupActions } from './group';
import { readMarks } from './marks';
import { packPot, playActions, unpackPot } from './play';
import { raidActions, readNeighbours } from './raid';
import {
	Refusal,
	Turn,
	complete,
	currentGroup,
	farmPath,
	gachaPath,
	groupPath,
	newsFrom,
	readDiary,
	visible,
	type Action,
	type Diary,
	type SavedFarm
} from './store';
import { readTrades, tradeActions } from './trade';

const ACTIONS: Record<string, Action> = { ...playActions, ...raidActions, ...tradeActions, ...groupActions };
type SavedReply = { action: string; result: unknown };
type NoFarm = { farm: null };

/** Reading changes nothing: time passes at a farm only when somebody does something there. */
export async function readFarm(
	store: DataStore,
	groupId: string,
	uid: string,
	now = new Date()
): Promise<FarmReply | NoFarm> {
	await requireGroup(store, groupId, uid);
	const saved = await store.get<SavedFarm>(farmPath(groupId, uid));
	if (!saved) return { farm: null };
	const farm = complete(saved);
	const { entries } = await readDiary(store, groupId, uid);
	return {
		farm: visible(farm),
		now: Math.max(now.getTime(), farm.seenAt),
		news: newsFrom(entries, farm.seenAt)
	};
}

const BUSY = ['40001', '40P01'];
const PATIENCE_MS = 2500;
/**
 * The store tries a crossing transaction five times at once. When many members write the shared document in the same
 * moment that is not enough, so this waits longer each time, never the same for everyone.
 */
async function patiently<T>(attempt: () => Promise<T>): Promise<T> {
	const until = Date.now() + PATIENCE_MS;
	for (let pause = 40; ; pause = Math.min(pause * 2, 400)) {
		try {
			return await attempt();
		} catch (error) {
			if (!BUSY.includes((error as { code?: string }).code ?? '')) throw error;
			const wait = pause * (0.5 + Math.random());
			if (Date.now() + wait > until) throw new DomainError('Đang đông quá, thử lại nhé.', 503);
			await new Promise((resolve) => setTimeout(resolve, wait));
		}
	}
}

/**
 * Every POST. The clock and the random source are parameters for tests only. A request id that was already answered
 * gives the same result again and changes nothing.
 */
export async function farmAction(
	store: DataStore,
	groupId: string,
	uid: string,
	name: string,
	body: unknown,
	now = new Date(),
	random: Random = secure
): Promise<FarmReply> {
	const { schema, run } = ACTIONS[name];
	const input = schema.parse(body);
	const requestId = (input as { requestId?: string }).requestId;
	// Achievements need every bill of the group. Reading them inside would make the farm collide with new bills.
	const history = name === 'claim' ? await readHistory(store, groupId, uid) : undefined;

	const attempt = async (tx: string, writes: Write[]) => {
		await requireGroup(store, groupId, uid, false, tx);
		const turn = new Turn(store, tx, writes, groupId, now.getTime(), random);
		turn.history = history;
		const [known] = await turn.load([uid]);
		const before = await readDiary(store, groupId, uid, tx);
		if (known)
			turn.now = Math.max(turn.now, known.farm.seenAt, known.farm.settledAt, before.entries[0]?.at ?? 0);
		const saved = known?.farm.replies.find(({ id }) => id === requestId);
		if (saved) {
			const { action, result } = saved.reply as SavedReply;
			if (action !== name) throw new DomainError('Mã yêu cầu này đã dùng rồi.', 409);
			return { farm: visible(known.farm), now: turn.now, news: [], result: unpack(name, result) };
		}
		if (!known && name !== 'visit') throw new DomainError('Bạn chưa mở trại chó.', 409);
		const me = known ?? turn.add(uid, newFarm(uid, turn.now), await store.get(gachaPath(groupId, uid), tx));
		if (!known) me.note({ tab: 'farm', type: 'open' });

		turn.me = me;
		const since = me.farm.seenAt;
		await turn.open(me);
		const news = newsFrom([...me.fresh, ...before.entries.filter(({ at }) => at > since)], known ? since : 0);

		const result = await run(turn, input as never);
		if (result instanceof Refusal) {
			await turn.saveDiaries(before);
			return result;
		}
		me.arrange();
		me.restock(random);
		// Another farm may have moved the clock on.
		me.farm = { ...me.farm, seenAt: turn.now };
		if (requestId) {
			const answer: SavedReply = { action: name, result: pack(name, result) };
			me.farm = { ...me.farm, replies: [{ id: requestId, reply: answer }, ...me.farm.replies] };
		}
		await turn.save(before);
		return { farm: visible(me.farm), now: turn.now, news, ...(result !== undefined && { result }) };
	};
	const reply = await patiently(() => store.transaction(attempt));
	// Thrown only now, because an error inside would undo what the refusal did change.
	if (reply instanceof Refusal) throw new DomainError(reply.message, 409);
	return reply;
}

const POTS = ['pot', 'boil', 'take'];
const pack = (name: string, result: unknown) => (POTS.includes(name) ? packPot(result as PotReply) : result);
const unpack = (name: string, saved: unknown) =>
	POTS.includes(name) ? unpackPot(saved as ReturnType<typeof packPot>) : saved;

async function readHistory(store: DataStore, groupId: string, uid: string) {
	await requireGroup(store, groupId, uid);
	const [bills, ledger] = await Promise.all([
		store.list<Bill>(`groups/${groupId}/bills`),
		store.list<LedgerEntry>(`groups/${groupId}/ledger`)
	]);
	return { bills, ledger };
}

type FarmRead =
	| FarmReply
	| NoFarm
	| { neighbours: Neighbour[]; now: Time }
	| Diary
	| { group: FarmGroup; now: Time }
	| { offers: TradeOffer[] }
	| { marks: Marks };

export async function farmRoute(
	store: DataStore,
	groupId: string,
	uid: string,
	action: string | undefined,
	request: Request,
	clock = new Date()
): Promise<FarmRead> {
	if (request.method === 'POST' && action && Object.hasOwn(ACTIONS, action))
		return farmAction(store, groupId, uid, action, await request.json(), clock);
	if (request.method !== 'GET') throw new DomainError('Không tìm thấy API.', 404);
	if (!action) return readFarm(store, groupId, uid, clock);
	await requireGroup(store, groupId, uid);
	const now = clock.getTime();
	switch (action) {
		case 'neighbours':
			return { neighbours: await readNeighbours(store, groupId, uid, now), now };
		case 'log':
			return readDiary(store, groupId, uid);
		case 'group':
			return { group: currentGroup(await store.get<FarmGroup>(groupPath(groupId)), now), now };
		case 'trades':
			return { offers: await readTrades(store, groupId, uid, now) };
		case 'marks':
			return { marks: await readMarks(store, groupId) };
	}
	throw new DomainError('Không tìm thấy API.', 404);
}
