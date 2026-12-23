import type { FinishId } from '../check-in';
import type { RankId } from '../gacha';

/** One printing of one card, such as `cun-samurai:foil`. */
export type CardKey = `${string}:${FinishId}`;
export type CardCount = { key: CardKey; count: number };
/** Milliseconds since 1970, always from the server's clock. */
export type Time = number;

/** What happened to copies outside the gacha. The gacha's own record is never changed by the farm. */
export type CardMoves = Partial<
	Record<'got' | 'given' | 'sold' | 'smashed' | 'eaten' | 'broken' | 'stolen', number>
>;

export const COMMON_ITEMS = ['banana', 'sign', 'sausage', 'ball', 'confetti', 'dust', 'shovel'] as const;
export const ODD_ITEMS = ['lock', 'sack', 'whistle', 'flyer', 'feed', 'paint', 'big-dust', 'clover'] as const;
export const RARE_ITEMS = [
	'fence',
	'cutter',
	'mask',
	'exciter',
	'gps',
	'keep-charm',
	'clock',
	'core',
	'magnet'
] as const;
export const EPIC_ITEMS = ['stone-dog', 'lofi', 'drum', 'life-charm', 'fortune'] as const;
export type ItemId =
	| (typeof COMMON_ITEMS)[number]
	| (typeof ODD_ITEMS)[number]
	| (typeof RARE_ITEMS)[number]
	| (typeof EPIC_ITEMS)[number];
export type ItemTier = 'common' | 'odd' | 'rare' | 'epic';
/** Which tiers a box may hold: everything, no common ones, or only rare and epic ones. */
export type BoxKind = 'plain' | 'good' | 'great';

export const RECIPE_IDS = ['puppy', 'breakfast', 'bread', 'feast', 'hotdog', 'birthday'] as const;
export type RecipeId = (typeof RECIPE_IDS)[number];

export type BoneSource = 'farm' | 'sell' | 'badge' | 'event' | 'bite';
export type BoneSink =
	| 'upgrade'
	| 'shop'
	| 'trade'
	| 'smash'
	| 'raid'
	| 'dress'
	| 'dye'
	| 'temple'
	| 'trophy'
	| 'event'
	| 'overflow';

export type Buff = {
	/** Of one kind only the strongest counts. `guard` is points off a thief's chance, `income` a share such as 0.25. */
	kind: 'income' | 'guard';
	value: number;
	until: Time;
};

export type FarmState = {
	uid: string;
	openedAt: Time;
	/** Last time the member did anything here; three days later the farm closes to thieves. */
	seenAt: Time;
	level: number;
	/** Whole bones, never fractions. */
	bones: number;
	/** Bones a day times milliseconds, summed since the last collection: always a whole number. */
	work: number;
	/** Milliseconds of storage already used since the last collection. */
	filled: number;
	settledAt: Time;
	autoFill: boolean;
	/** Dogs out on the farm. They earn and they can be stolen. */
	dogs: CardKey[];
	pinned: CardKey[];
	/** Kept indoors by hand. */
	home: CardKey[];
	/** Valuable dogs the member already agreed to let out. */
	allowed: CardKey[];
	guards: CardKey[];
	sniffer: CardKey | null;
	plus: Partial<Record<CardKey, number>>;
	cards: Partial<Record<CardKey, CardMoves>>;
	items: Partial<Record<ItemId, number>>;
	dust: number;
	/** Set at the gate and used up by the next thief. */
	traps: ItemId[];
	/** Unopened boxes by kind, besides the ones that fill with time. */
	boxes: Partial<Record<BoxKind, number>>;
	boxesAt: Time;
	eventsAt: Time;
	buffs: Buff[];
	luckUntil: Time;
	/** Extra luck from an event, on top of the clover. */
	blessedUntil: Time;
	magnetUntil: Time;
	clockUntil: Time;
	maskUntil: Time;
	/** Nobody can steal here before this time. */
	shieldUntil: Time;
	/** A stone dog or a feast at the gate: like the shield, but the drum does not get past it. */
	wardUntil: Time;
	fenceUntil: Time;
	/** The whole pack sparkles, only for show. */
	glitterUntil: Time;
	/** Next meal of the day may be eaten after this. */
	mealUntil: Time;
	/** Boxes still turned into good ones by the little god of fortune. */
	fortune: number;
	/** Bites left of a dish that lasts more than once. */
	bites: Partial<Record<string, number>>;
	/** The dish, or three-smash recipe, that waits for the next smash. */
	spice: { power: number; left: number; safe: boolean } | null;
	/** The next thief fails for certain. */
	drunkGate: boolean;
	recipes: RecipeId[];
	pot: Pot | null;
	claimed: Record<string, number>;
	claims: { date: string; count: number };
	raids: { date: string; count: number };
	/** Whom this member robbed, and when. */
	robbed: Record<string, Time>;
	revenge: { on: string; key: CardKey; until: Time } | null;
	revengeBonus: number;
	gps: CardKey | null;
	letters: { key: CardKey; from: string; until: Time }[];
	wishes: string[];
	trades: { date: string; count: number };
	offers: { date: string; count: number };
	shop: { date: string; items: ItemId[]; bought: boolean[] };
	names: Partial<Record<CardKey, string>>;
	wear: Partial<Record<CardKey, { hat?: string; collar?: string; dye?: string }>>;
	era: number | null;
	wall: string | null;
	trophies: number;
	best: number;
	smashes: SmashRecord[];
	made: Partial<Record<BoneSource, number>>;
	burnt: Partial<Record<BoneSink, number>>;
	/** Answers to the latest requests, so a retry after a lost reply never plays twice. */
	replies: { id: string; reply: unknown }[];
};

export type PotCard = { cardId: string; finish: FinishId; burnt?: boolean };
/** `at` is when it was lit: it tells one pot from the next. Pots from before it existed have none. */
export type Pot = { at?: Time; size: number; round: number; cards: PotCard[] };

export type SmashOutcome = 'up' | 'keep' | 'drop' | 'break';
export type SmashRecord = {
	at: Time;
	kind: 'smash' | 'pot' | 'low' | 'swap';
	key?: CardKey;
	chance: number;
	result: string;
};
export type SmashOdds = Record<SmashOutcome, number>;
export type PotOdds = { rank: number; finish: number; both: number; stay: number; burn: number };

/** What others may see. Traps, bones, items and dogs indoors stay private. */
export type Neighbour = {
	uid: string;
	level: number;
	dogs: {
		key: CardKey;
		plus: number;
		name?: string;
		wear?: { hat?: string; collar?: string; dye?: string };
	}[];
	guards: CardKey[];
	era: number | null;
	wall: string | null;
	shieldUntil: Time;
	closed: boolean;
	best: number;
	trophies: number;
	wishes: string[];
	/** Dogs and dishes held more than once, for trading. */
	spares: CardKey[];
	/** When this visitor may rob here again, 0 when free. */
	robAgainAt: Time;
};

export type RaidReply = {
	won: boolean;
	key: CardKey;
	/** Chance before and after the event, both with every trap counted. */
	before: number;
	chance: number;
	/** Id of the event, if one happened. */
	event: string | null;
	/** Failed without a way out. An empty wallet is bitten too, for a fine of 0. */
	bitten: boolean;
	fine: number;
	cancelled: boolean;
};
export type SmashReply = { outcome: SmashOutcome; from: number; to: number; odds: SmashOdds };
export type PotReply = { pot: Pot | null; results: { before: PotCard; after: PotCard }[]; taken: PotCard[] };
export type SwapReply = { won: boolean; chance: number; key: CardKey };
export type LowReply = { made: PotCard[]; used: number };

export type LogTab = 'farm' | 'raid' | 'forge' | 'bones' | 'feed';
export type LogEntry = {
	id: string;
	at: Time;
	tab: LogTab;
	/** Which sentence to show; the words live in `farm/log.ts`. */
	type: string;
	/** Member ids and card keys the sentence needs. Never names or amounts of real money. */
	who?: string;
	other?: string;
	key?: CardKey;
	event?: string;
	item?: ItemId;
	tools?: ItemId[];
	value?: number;
	chance?: number;
	bones?: number;
	balance?: number;
};

/** What is left of diary lines that were dropped: totals by local date. */
export type DayTotal = { date: string; lines: number; made: number; burnt: number };

export type TradeOffer = {
	id: string;
	from: string;
	to: string;
	give: CardKey;
	want: CardKey;
	createdAt: Time;
	expiresAt: Time;
	state: 'open' | 'done' | 'declined' | 'cancelled';
};

/** Shared by the whole group, in one document. */
export type FarmGroup = {
	temple: number;
	feast: { week: string; points: Record<string, number>; paid: string[] };
	party: { until: Time; week: string } | null;
	feed: LogEntry[];
};

export type FarmReply = {
	farm: FarmState;
	now: Time;
	/** What happened since the last visit, oldest first. */
	news: LogEntry[];
	result?: unknown;
};

export type RankPower = Record<RankId, number>;
