import { z } from 'zod';
import { emptyGachaState, type GachaState } from '../../../src/lib/domain/check-in';
import { held, heldDogs, move, parseKey, spare } from '../../../src/lib/domain/farm/cards';
import { pickOne, type Random } from '../../../src/lib/domain/farm/chance';
import { DAY_MS, UNLOCK } from '../../../src/lib/domain/farm/config';
import { LETTERS, passEvents } from '../../../src/lib/domain/farm/events';
import { settle } from '../../../src/lib/domain/farm/income';
import { ITEMS } from '../../../src/lib/domain/farm/items';
import { newFarm, relayout } from '../../../src/lib/domain/farm/layout';
import type { LogType } from '../../../src/lib/domain/farm/log';
import { stock } from '../../../src/lib/domain/farm/shop';
import type {
	CardCount,
	CardKey,
	CardMoves,
	DayTotal,
	FarmGroup,
	FarmState,
	ItemId,
	LogEntry,
	SmashRecord,
	Time
} from '../../../src/lib/domain/farm/types';
import { DomainError, localDate } from '../../../src/lib/domain/ledger';
import type { AppState, Member } from '../../../src/lib/domain/types';
import type { DataStore, Write } from '../store';

/** `thief` is who hides behind a mask in `revenge` and `letters`. The member never gets it before the name is out. */
export type SavedFarm = FarmState & { thief?: string };
/** `days` is what is left of the lines that were dropped, newest first. */
export type Diary = { entries: LogEntry[]; days: DayTotal[] };

export const farmPath = (groupId: string, uid: string) => `groups/${groupId}/farm/${uid}`;
export const logPath = (groupId: string, uid: string) => `groups/${groupId}/farmLog/${uid}`;
export const groupPath = (groupId: string) => `groups/${groupId}/farmGroup/all`;
export const memberPath = (groupId: string, uid: string) => `groups/${groupId}/members/${uid}`;
export const gachaPath = (groupId: string, uid: string) => `groups/${groupId}/gacha/${uid}`;

/**
 * Lines each kind of entry may always keep. Whatever the others leave free goes to the newest lines, so a flood of one
 * kind never pushes out another. Robberies have a share of their own, and so do offers, which others can send.
 */
const SHARES = { robbed: 20, trade: 20, raid: 35, forge: 35, farm: 40, bones: 50 };
const LOG_SIZE = 200;
const DAYS = 60;
const FEED_SIZE = 300;
const REPLIES = 10;
const SMASHES = 20;
/** Days a house stays closed to the same thief, a debt can be paid back, and a lost dog writes home. */
export const WEEK_MS = 7 * DAY_MS;

/** Monday of the local week, as a date. */
export function weekOf(now: Time): string {
	const day = Date.parse(`${localDate(new Date(now))}T00:00:00Z`);
	return new Date(day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10);
}
export const today = (now: Time): string => localDate(new Date(now));

/** The shared document as of now: last week's feast is over. */
export const currentGroup = (saved: FarmGroup | null, now: Time): FarmGroup => {
	const group = saved ?? { temple: 0, feast: { week: '', points: {}, paid: [] }, party: null, feed: [] };
	const week = weekOf(now);
	return group.feast.week === week ? group : { ...group, feast: { week, points: {}, paid: [] } };
};

/** A farm saved before a field existed gets its default. */
export const complete = (farm: SavedFarm): SavedFarm => ({ ...newFarm(farm.uid, farm.openedAt), ...farm });
/** What the member may see of their own farm. */
export function visible({ thief: _, ...farm }: SavedFarm): FarmState {
	return { ...farm, replies: [] };
}
/** Bones have a tab of their own, so the news leaves them out. */
export const newsFrom = (entries: LogEntry[], after: Time): LogEntry[] =>
	entries.filter(({ at, tab }) => at > after && tab !== 'bones').sort((a, b) => a.at - b.at);

/** Joins repeated cards, so nobody spends one copy twice by naming it twice. */
export function joinCounts(cards: CardCount[]): CardCount[] {
	const counts = new Map<CardKey, number>();
	for (const { key, count } of cards) counts.set(key, (counts.get(key) ?? 0) + count);
	return [...counts].map(([key, count]) => ({ key, count }));
}
export function checkKey(key: string) {
	const printing = parseKey(key);
	if (!printing) throw new DomainError('Không nhận ra thẻ này. Vui lòng tải lại trang.');
	return printing;
}
export function needLevel(farm: FarmState, feature: keyof typeof UNLOCK, name: string) {
	if (farm.level < UNLOCK[feature]) throw new DomainError(`${name} mở từ cấp ${UNLOCK[feature]}.`, 409);
}

/** What the page said a thing costs. A page that says nothing takes the price as it is. */
export const shownPrice = z.number().int().min(0).optional();
/** A farm that grew on another device pays more, and nobody pays more than the button said. */
export function checkPrice(price: number, shown: number | undefined) {
	if (shown !== undefined && price > shown)
		throw new DomainError('Giá đã đổi theo cấp trại. Vui lòng xem lại rồi bấm lại nhé.', 409);
}

/** What an action accepts and does. `run` returns the `result` of the reply. */
export type Action = { schema: z.ZodType; run: (turn: Turn, input: never) => unknown };
export const action = <S extends z.ZodType>(
	schema: S,
	run: (turn: Turn, input: z.output<S>) => unknown
): Action => ({ schema, run });
/** An action that is refused but still changes something, such as an offer that can no longer be kept. */
export class Refusal {
	constructor(readonly message: string) {}
}

// A card or item from an old tab gets a sentence of its own instead of "invalid input".
export const cardKey = z
	.string()
	.max(100)
	.transform((key) => {
		checkKey(key);
		return key as CardKey;
	});
export const itemId = z
	.string()
	.max(40)
	.transform((item) => {
		if (!Object.hasOwn(ITEMS, item))
			throw new DomainError('Không nhận ra món đồ này. Vui lòng tải lại trang.');
		return item as ItemId;
	});
export const cardCounts = z
	.array(z.object({ key: cardKey, count: z.number().int().min(1).max(100_000) }).strict())
	.max(2000);
export const nothing = z.object({}).strict();
export const requestId = z.uuid();

type Note = Omit<LogEntry, 'id' | 'at' | 'type'> & { type: LogType; at?: Time };
const toEntry = (note: Note, now: Time): LogEntry => ({ id: crypto.randomUUID(), at: now, ...note });

/** One member inside a transaction. `farm` is replaced, never changed in place. */
export class Player {
	readonly fresh: LogEntry[] = [];
	/** Extra words for lines in the bones tab, by type. */
	readonly about: Partial<Record<LogType, Partial<Pick<LogEntry, 'who' | 'value'>>>> = {};
	/** The farm when the bones tab was last written. */
	private booked: FarmState;
	constructor(
		readonly uid: string,
		public farm: SavedFarm,
		readonly cards: GachaState,
		private readonly turn: { readonly now: Time }
	) {
		this.booked = farm;
	}
	private get now() {
		return this.turn.now;
	}
	note(note: Note) {
		this.fresh.push(toEntry(note, this.now));
	}
	/** One line for every source and sink that moved, so the bones tab always explains the wallet. */
	book() {
		const { made, burnt } = this.farm;
		let balance = this.booked.bones;
		const line = (type: LogType, bones: number) => {
			if (!bones) return;
			balance += bones;
			this.note({ tab: 'bones', type, bones, balance, ...this.about[type] });
		};
		for (const [id, total] of Object.entries(made))
			line(`earn-${id}` as LogType, total - (this.booked.made[id as keyof typeof made] ?? 0));
		for (const [id, total] of Object.entries(burnt))
			line(`spend-${id}` as LogType, (this.booked.burnt[id as keyof typeof burnt] ?? 0) - total);
		this.booked = this.farm;
	}
	/** For changes that have written their own lines. */
	skipBooked() {
		this.booked = this.farm;
	}
	/** Takes spare copies out of the collection. */
	give(cards: CardCount[], how: keyof CardMoves) {
		for (const { key, count } of joinCounts(cards)) {
			if (spare(this.cards, this.farm, key) < count)
				throw new DomainError(`Không đủ bản trùng của ${checkKey(key).card.name}. Vui lòng tải lại.`, 409);
			this.farm = move(this.farm, key, how, count);
		}
	}
	/** Refills the team after cards or levels changed, and tells what the automatic team did. */
	arrange() {
		const before = this.farm.dogs;
		this.farm = relayout(this.cards, this.farm, this.now);
		const { dogs, autoFill } = this.farm;
		if (!autoFill) return;
		for (const key of dogs) if (!before.includes(key)) this.note({ tab: 'farm', type: 'auto-in', key });
		for (const key of before)
			if (!dogs.includes(key) && held(this.cards, this.farm, key))
				this.note({ tab: 'farm', type: 'auto-out', key });
	}
	/** New goods every day; a farm that just reached the level gets its first ones at once. */
	restock(random: Random) {
		const date = today(this.now);
		if (this.farm.level < UNLOCK.shop || this.farm.shop.date >= date) return;
		const items = stock(this.farm.level, random);
		this.farm = { ...this.farm, shop: { date, items, bought: items.map(() => false) } };
	}
	record(entry: Omit<SmashRecord, 'at'>) {
		this.farm = { ...this.farm, smashes: [{ at: this.now, ...entry }, ...this.farm.smashes] };
	}
}

/** One transaction. Built anew on every attempt, so nothing survives a retry. */
export class Turn {
	/** The member who asked, loaded first. */
	me!: Player;
	/** Read once before the transaction, for `claim` only. */
	history?: Pick<AppState, 'bills' | 'ledger'>;
	private readonly players = new Map<string, Player>();
	private readonly told = new Map<string, LogEntry[]>();
	private shared: FarmGroup | null = null;
	private sharedChanged = false;

	constructor(
		readonly store: DataStore,
		readonly tx: string,
		readonly writes: Write[],
		readonly groupId: string,
		/** Never earlier than anything already done at the farms involved, whatever this machine's clock says. */
		public now: Time,
		readonly random: Random
	) {}

	/** Members who have opened a farm. The others are left out. */
	async load(uids: string[]): Promise<Player[]> {
		const missing = uids.filter((uid) => !this.players.has(uid));
		const docs = await this.store.getMany<SavedFarm | GachaState>(
			missing.flatMap((uid) => [farmPath(this.groupId, uid), gachaPath(this.groupId, uid)]),
			this.tx
		);
		for (const uid of missing) {
			const farm = docs.get(farmPath(this.groupId, uid)) as SavedFarm | null;
			if (!farm) continue;
			// One later, or the owner's next visit would take what happens now for something already seen.
			if (this.me) this.now = Math.max(this.now, farm.seenAt + 1, farm.settledAt);
			this.add(uid, complete(farm), docs.get(gachaPath(this.groupId, uid)) as GachaState | null);
		}
		return uids.flatMap((uid) => this.players.get(uid) ?? []);
	}
	add(uid: string, farm: SavedFarm, cards: GachaState | null): Player {
		const player = new Player(uid, farm, cards ?? emptyGachaState(), this);
		this.players.set(uid, player);
		return player;
	}

	/** Forgets a farm that was only looked at, so it is not written back. */
	release({ uid }: Player) {
		this.players.delete(uid);
	}

	async active(uid: string): Promise<boolean> {
		return !!(await this.store.get<Member>(memberPath(this.groupId, uid), this.tx))?.active;
	}
	/** Everybody active except one, in a fixed order. */
	async others(uid: string): Promise<string[]> {
		const members = await this.store.list<Member>(`groups/${this.groupId}/members`, this.tx);
		return members.flatMap(({ id, active }) => (active && id !== uid ? [id] : [])).sort();
	}
	/** Another member's farm, for a raid or a trade. */
	async visitee(uid: string): Promise<Player> {
		const member = await this.store.get<Member>(memberPath(this.groupId, uid), this.tx);
		if (!member) throw new DomainError('Không tìm thấy thành viên.', 404);
		if (!member.active) throw new DomainError('Thành viên này đã rời nhóm, trại đã đóng cửa.', 409);
		const [player] = await this.load([uid]);
		if (!player) throw new DomainError('Thành viên này chưa mở trại.', 409);
		return player;
	}

	/** The shared document, read only by those who need it: everybody writes to the same one. */
	async group(): Promise<FarmGroup> {
		this.shared ??= currentGroup(await this.store.get<FarmGroup>(groupPath(this.groupId), this.tx), this.now);
		return this.shared;
	}
	async changeGroup(change: (group: FarmGroup) => FarmGroup) {
		this.shared = change(await this.group());
		this.sharedChanged = true;
	}
	feed(note: Omit<Note, 'tab'>) {
		return this.changeGroup((group) => ({
			...group,
			feed: [toEntry({ tab: 'feed', ...note }, this.now), ...group.feed]
		}));
	}
	/** A line in the diary of someone whose farm does not change. */
	tell(uid: string, note: Note) {
		this.told.set(uid, [...(this.told.get(uid) ?? []), toEntry(note, this.now)]);
	}

	/**
	 * Lets the time pass at one farm: events first, because they still need the boosts of their own moment, then the
	 * bones up to now.
	 */
	async advance(player: Player) {
		const { farm, events } = passEvents(
			player.farm,
			this.now,
			this.random,
			heldDogs(player.cards, player.farm)
		);
		for (const { event, at, bones, balance, item } of events) {
			let other: string | undefined;
			if (event.blame) {
				const others = await this.others(player.uid);
				if (others.length) other = pickOne(others, this.random());
			}
			const told = { event: event.id, ...(other && { other }) };
			player.note({
				at,
				tab: 'farm',
				type: 'event',
				...told,
				...(item && { item }),
				...(bones && { bones })
			});
			if (bones)
				player.note({ at, tab: 'bones', type: bones > 0 ? 'earn-event' : 'spend-event', bones, balance });
			if (event.group) await this.feed({ at, type: 'feed-event', who: player.uid, ...told });
		}
		player.farm = settle(farm, this.now);
		player.skipBooked();
	}

	/** Every request starts here, so whatever it does counts from now on only. */
	async open(player: Player) {
		const since = player.farm.seenAt;
		await this.advance(player);
		this.readLetters(player, since);
		if (player.farm.revenge && player.farm.revenge.until <= this.now)
			player.farm = { ...player.farm, revenge: null, thief: undefined };
		player.arrange();
		player.restock(this.random);
		player.farm = { ...player.farm, seenAt: this.now };
	}
	/** A stolen dog writes about every second day, but never twice at once. */
	private readLetters(player: Player, since: Time) {
		for (const { key, until } of player.farm.letters) {
			const time = Math.min(this.now, until) - Math.max(since, until - WEEK_MS);
			if (time <= 0 || this.random() >= 1 - 0.5 ** (time / DAY_MS)) continue;
			const value = LETTERS.indexOf(pickOne(LETTERS, this.random()));
			player.note({ tab: 'farm', type: 'letter', key, value });
		}
		player.farm = { ...player.farm, letters: player.farm.letters.filter(({ until }) => until > this.now) };
	}

	/** Writes everything that changed. `mine` is the member's diary as already read. */
	async save(mine: Diary) {
		for (const [uid, player] of this.players) {
			player.book();
			this.writes.push(this.store.write(farmPath(this.groupId, uid), trimFarm(player.farm, this.now)));
			if (player.fresh.length) this.told.set(uid, [...(this.told.get(uid) ?? []), ...player.fresh]);
		}
		await this.saveDiaries(mine);
		if (this.sharedChanged) {
			const group = await this.group();
			const feed = group.feed.toSorted((a, b) => b.at - a.at).slice(0, FEED_SIZE);
			this.writes.push(this.store.write(groupPath(this.groupId), { ...group, feed }));
		}
	}
	/** Only the lines sent with `tell`, unless `save` added the others. */
	async saveDiaries(mine: Diary) {
		for (const [uid, entries] of this.told) {
			const old = uid === this.me.uid ? mine : await readDiary(this.store, this.groupId, uid, this.tx);
			const all = [...entries.toReversed(), ...old.entries].sort((a, b) => b.at - a.at);
			this.writes.push(this.store.write(logPath(this.groupId, uid), trimDiary(all, old.days)));
		}
	}
}

export async function readDiary(
	store: DataStore,
	groupId: string,
	uid: string,
	transaction?: string
): Promise<Diary> {
	const saved = await store.get<Partial<Diary>>(logPath(groupId, uid), transaction);
	return { entries: saved?.entries ?? [], days: saved?.days ?? [] };
}
const kindOf = ({ type, tab }: LogEntry) =>
	(type === 'robbed' ? type : type.startsWith('trade-') ? 'trade' : tab) as keyof typeof SHARES;
/** `entries` are newest first. */
function trimDiary(entries: LogEntry[], days: DayTotal[]): Diary {
	if (entries.length <= LOG_SIZE) return { entries, days };
	const left = { ...SHARES };
	const kept = new Set(entries.filter((entry) => left[kindOf(entry)]-- > 0));
	for (const entry of entries) {
		if (kept.size >= LOG_SIZE) break;
		kept.add(entry);
	}
	const totals = new Map(days.map((day) => [day.date, { ...day }]));
	for (const entry of entries) {
		if (kept.has(entry)) continue;
		const date = today(entry.at);
		const day = totals.get(date) ?? { date, lines: 0, made: 0, burnt: 0 };
		// Other tabs repeat the bones of the bones tab.
		const bones = entry.tab === 'bones' ? (entry.bones ?? 0) : 0;
		day.lines++;
		day.made += Math.max(0, bones);
		day.burnt += Math.max(0, -bones);
		totals.set(date, day);
	}
	return {
		entries: entries.filter((entry) => kept.has(entry)),
		days: [...totals.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, DAYS)
	};
}

const trimFarm = (farm: SavedFarm, now: Time): SavedFarm => ({
	...farm,
	smashes: farm.smashes.slice(0, SMASHES),
	replies: farm.replies.slice(0, REPLIES),
	robbed: Object.fromEntries(Object.entries(farm.robbed).filter(([, at]) => at > now - WEEK_MS))
});
