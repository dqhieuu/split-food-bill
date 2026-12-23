import { createSubscriber } from 'svelte/reactivity';
import type {
	BoxKind,
	CardCount,
	CardKey,
	DayTotal,
	FarmGroup,
	FarmReply,
	FarmState,
	ItemId,
	LogEntry,
	LowReply,
	Neighbour,
	PotCard,
	PotReply,
	RaidReply,
	RecipeId,
	SmashReply,
	SwapReply,
	Time,
	TradeOffer
} from '$lib/domain/farm/types';
import { LUCKY, type Cheat } from '$lib/domain/farm/cheat';
import { HOUR_MS } from '$lib/domain/farm/config';
import { ApiError } from './api-error';
import { requestJson } from './api';
import { farmCheat } from './farm-cheat.svelte';
import { preferences } from './preferences.svelte';

type Nothing = Record<string, never>;
/** What each action sends and what comes back in `result`. */
export type FarmActions = {
	visit: [Nothing, unknown];
	collect: [Nothing, { bones: number; lost: number }];
	upgrade: [{ level: number }, unknown];
	layout: [
		Partial<Pick<FarmState, 'autoFill' | 'dogs' | 'pinned' | 'home' | 'allowed' | 'guards' | 'sniffer'>>,
		unknown
	];
	sell: [{ cards: CardCount[] }, { bones: number }];
	claim: [Nothing, { claimed: { id: string; level: number; bones: number; box: BoxKind }[] }];
	use: [{ item: ItemId; key?: CardKey }, unknown];
	/** `price` is what the button said, here and below; the server refuses to take more. */
	buy: [{ slot: number; date: string; price: number }, unknown];
	eat: [{ key: CardKey }, unknown];
	cook: [{ recipe: RecipeId }, unknown];
	feast: [{ cards: CardCount[] }, unknown];
	offer: [{ to: string; give: CardKey; want: CardKey }, unknown];
	accept: [{ id: string; price: number }, unknown];
	decline: [{ id: string }, unknown];
	cancel: [{ id: string }, unknown];
	wishes: [{ cards: string[] }, unknown];
	name: [{ key: CardKey; name: string; price: number }, unknown];
	/** `null` takes a thing off, a missing one leaves it alone. */
	wear: [
		{ key: CardKey; hat?: string | null; collar?: string | null; dye?: string | null; price?: number },
		unknown
	];
	era: [{ era: number | null; wall?: string | null }, unknown];
	temple: [{ bones: number }, unknown];
	trophy: [{ price: number }, unknown];
	/** Only a local Worker knows it. */
	cheat: [Cheat, unknown];
};
/** Actions with luck in them. They carry a request id, so a retry after a lost reply gets the first answer. */
export type FarmPlays = {
	smash: [
		{
			key: CardKey;
			/** The plus level and the spice power the odds on the page were worked out with. */
			from: number;
			power: number;
			fodder: CardCount[];
			dust: number;
			price: number;
			keepCharm: boolean;
			lifeCharm: boolean;
		},
		SmashReply
	];
	pot: [{ cards: PotCard[] }, PotReply];
	/** `at` and `round` say which pot the places in `keep` belong to. */
	boil: [{ keep: number[]; at?: number; round: number }, PotReply];
	take: [Nothing, PotReply];
	low: [{ cards: CardCount[]; goal: 'rank' | 'finish' }, LowReply];
	swap: [{ key: CardKey; fodder: CardCount[] }, SwapReply];
	box: [Nothing, { item: ItemId; kind: BoxKind; kept: number }];
	merge: [{ items: ItemId[] }, { item: ItemId; kept: number }];
	/** `chance` is the one on the page; the server asks again when the house got harder since. */
	raid: [{ uid: string; key: CardKey; tools: ItemId[]; revenge: boolean; chance: number }, RaidReply];
};

export type FarmStore = {
	/** Null before the first answer and for a member who has not opened a farm yet; `ready` tells the two apart. */
	readonly farm: FarmState | null;
	/** True once the server has answered. */
	readonly ready: boolean;
	/** This device has shown a farm in this group before, so the page can keep room for one. */
	readonly known: boolean;
	/** Why the farm could not be opened; empty once `ready`. */
	readonly error: string;
	/** True while an action is on its way: disable what would start another one. */
	readonly busy: boolean;
	/** The action on its way, or ''. */
	readonly doing: string;
	/** The server's clock right now. Not reactive: for handlers. */
	now: () => Time;
	/** The server's clock, moving once a second: for templates and `$derived`. */
	readonly clock: Time;
	/** What happened while the member was away, oldest first, until `clearNews`. */
	readonly news: LogEntry[];
	/** When the member was last here before this visit; 0 when that is not known. */
	readonly lastSeen: Time;
	clearNews: () => void;
	/** Asks for the farm again, and passes the time there when it is open. Safe to call at any moment. */
	load: () => Promise<void>;
	/** Does something certain. Rejects with an `Error` whose message can be shown as it is. */
	post: <A extends keyof FarmActions>(
		action: A,
		...body: FarmActions[A][0] extends Nothing ? [] : [FarmActions[A][0]]
	) => Promise<FarmActions[A][1]>;
	/** Does something with luck. The same action and body after a lost reply returns the first answer. */
	play: <A extends keyof FarmPlays>(
		action: A,
		...body: FarmPlays[A][0] extends Nothing ? [] : [FarmPlays[A][0]]
	) => Promise<FarmPlays[A][1]>;
	/** Null until `loadNeighbours`. The same goes for the three below. */
	readonly neighbours: Neighbour[] | null;
	readonly trades: TradeOffer[] | null;
	/** The member's own diary, newest first. */
	readonly log: LogEntry[] | null;
	/** Totals of the lines too old for `log`; empty until it is loaded. */
	readonly logDays: DayTotal[];
	readonly group: FarmGroup | null;
	loadNeighbours: () => Promise<void>;
	loadTrades: () => Promise<void>;
	loadLog: () => Promise<void>;
	loadGroup: () => Promise<void>;
};

/** One pot at a time: once one of these is answered, the member has moved on from a lost reply of the others. */
const POT = ['pot', 'boil', 'take'];
const LOST = 'Mất kết nối với trại. Vui lòng thử lại.';
/** Only our own server's words are in Vietnamese; the browser's are not. */
const inWords = (cause: unknown) => (cause instanceof ApiError ? cause : new Error(LOST, { cause }));

/** A thin view of the member's farm on the server, which decides every result, price and date. */
export function createFarmStore(groupId: string): FarmStore {
	const path = `/api/groups/${groupId}/farm`;
	const memory = `farm-open:${groupId}`;
	let known = false;
	try {
		known = localStorage.getItem(memory) === '1';
	} catch {
		// Blocked storage only costs a guess.
	}
	let farm = $state.raw<FarmState | null>(null);
	let ready = $state(false);
	let error = $state('');
	let doing = $state('');
	let lastSeen = $state(0);
	let news = $state.raw<LogEntry[]>([]);
	let neighbours = $state.raw<Neighbour[] | null>(null);
	let trades = $state.raw<TradeOffer[] | null>(null);
	let log = $state.raw<LogEntry[] | null>(null);
	let logDays = $state.raw<DayTotal[]>([]);
	let group = $state.raw<FarmGroup | null>(null);

	/** Server time minus this device's. */
	let offset = 0;
	/** Server time of the newest reply shown; an older one that arrives late is dropped. */
	let latest = 0;
	/** Last visit before one whose reply was lost. The server has told its news already, so the diary fills in. */
	let missed = 0;
	let loading: Promise<void> | null = null;
	let running = 0;
	/** Kept until the reply arrives, so trying again after a lost connection never plays twice. */
	const pending = new Map<string, { id: string; body: string; answer?: Promise<unknown> }>();

	const now = () => Date.now() + offset;
	const tick = createSubscriber((update) => {
		const timer = setInterval(update, 1000);
		return () => clearInterval(timer);
	});

	function accept(reply: Partial<FarmReply>) {
		if (reply.now) {
			if (reply.now < latest) return;
			latest = reply.now;
			offset = reply.now - Date.now();
		}
		farm = reply.farm ?? null;
		ready = true;
		error = '';
		if (!!farm !== known) {
			known = !!farm;
			try {
				localStorage.setItem(memory, known ? '1' : '0');
			} catch {
				// Forgotten with the page.
			}
		}
		if (reply.news?.length) {
			const known = new Set(news.map(({ id }) => id));
			news = [...news, ...reply.news.filter(({ id }) => !known.has(id))];
		}
	}
	const luck = (action: string) =>
		preferences.testView && farmCheat.luck && LUCKY.includes(action) ? `?luck=${farmCheat.luck}` : '';
	const send = (action: string, body: object) =>
		requestJson(`${path}/${action}${luck(action)}`, {
			method: 'POST',
			body: JSON.stringify(body)
		}) as Promise<FarmReply>;

	async function open() {
		try {
			const reply = (await requestJson(path)) as FarmReply;
			const seenAt = reply.farm?.seenAt ?? 0;
			if (!lastSeen || reply.now - seenAt > HOUR_MS) lastSeen = seenAt;
			accept({ ...reply, news: [] });
			// Reading changes nothing, so events and an automatic team need a visit.
			if (!farm) return;
			missed ||= seenAt;
			accept(await send('visit', {}));
			const since = missed;
			missed = 0;
			if (since < seenAt) {
				const { entries } = (await requestJson(`${path}/log`)) as { entries: LogEntry[] };
				const told = new Set(news.map(({ id }) => id));
				const untold = entries.filter(({ id, at, tab }) => at > since && tab !== 'bones' && !told.has(id));
				news = [...untold.reverse(), ...news];
			}
		} catch (cause) {
			if (ready) return;
			error =
				cause instanceof ApiError && cause.status === 404
					? 'Máy chủ chưa dựng xong khu trại. Vui lòng thử lại sau ít phút.'
					: inWords(cause).message;
		}
	}
	const load = () => (loading ??= open().finally(() => (loading = null)));

	async function act(action: string, body: object): Promise<unknown> {
		running++;
		doing = action;
		try {
			const reply = await send(action, body);
			accept(reply);
			return reply.result;
		} catch (cause) {
			// What the page shows is out of date, or it is not known whether the action went through.
			void load();
			throw inWords(cause);
		} finally {
			if (!--running) doing = '';
		}
	}
	function play(action: string, body: object = {}): Promise<unknown> {
		const text = JSON.stringify(body);
		const known = pending.get(action);
		const request: NonNullable<typeof known> =
			known?.body === text ? known : { id: crypto.randomUUID(), body: text };
		if (request.answer) return request.answer;
		pending.set(action, request);
		const settle = () => {
			if (pending.get(action) === request) pending.delete(action);
		};
		request.answer = act(action, { ...body, requestId: request.id }).then(
			(result) => {
				settle();
				if (POT.includes(action)) for (const other of POT) pending.delete(other);
				return result;
			},
			(cause) => {
				request.answer = undefined;
				// The server said no, so nothing was played; only a lost reply keeps the request id.
				if (cause instanceof ApiError && cause.status < 500) settle();
				throw cause;
			}
		);
		return request.answer;
	}

	let asked = 0;
	const answered = new Map<string, number>();
	/** An answer that arrives after the one to a later question is dropped. */
	async function read<T>(name: string, show: (reply: T) => void): Promise<void> {
		const turn = ++asked;
		try {
			const reply = (await requestJson(`${path}/${name}`)) as T;
			if (turn < (answered.get(name) ?? 0)) return;
			answered.set(name, turn);
			show(reply);
		} catch (cause) {
			throw inWords(cause);
		}
	}

	void load();
	return {
		get farm() {
			return farm;
		},
		get ready() {
			return ready;
		},
		get known() {
			return known;
		},
		get error() {
			return error;
		},
		get busy() {
			return !!doing;
		},
		get doing() {
			return doing;
		},
		now,
		get clock() {
			tick();
			return now();
		},
		get news() {
			return news;
		},
		get lastSeen() {
			return lastSeen;
		},
		clearNews() {
			news = [];
		},
		load,
		post: ((action: string, body: object = {}) => act(action, body)) as FarmStore['post'],
		play: play as FarmStore['play'],
		get neighbours() {
			return neighbours;
		},
		get trades() {
			return trades;
		},
		get log() {
			return log;
		},
		get logDays() {
			return logDays;
		},
		get group() {
			return group;
		},
		loadNeighbours: () =>
			read<{ neighbours: Neighbour[] }>('neighbours', (it) => (neighbours = it.neighbours)),
		loadTrades: () => read<{ offers: TradeOffer[] }>('trades', (it) => (trades = it.offers)),
		loadLog: () =>
			read<{ entries: LogEntry[]; days?: DayTotal[] }>('log', (it) => {
				log = it.entries;
				logDays = it.days ?? [];
			}),
		loadGroup: () => read<{ group: FarmGroup }>('group', (it) => (group = it.group))
	};
}
