import { DomainError } from '../ledger';
import { held, heldKeys, parseKey, type Collection } from './cards';
import { UNLOCK, VALUABLE_PLUS } from './config';
import { dogIncome, settle } from './income';
import { slotsAt } from './levels';
import type { CardKey, FarmState, Time } from './types';

export const newFarm = (uid: string, now: Time): FarmState => ({
	uid,
	openedAt: now,
	seenAt: now,
	level: 1,
	bones: 0,
	work: 0,
	filled: 0,
	settledAt: now,
	autoFill: true,
	dogs: [],
	pinned: [],
	home: [],
	allowed: [],
	guards: [],
	sniffer: null,
	plus: {},
	cards: {},
	items: {},
	dust: 0,
	traps: [],
	boxes: {},
	boxesAt: now,
	eventsAt: now,
	buffs: [],
	luckUntil: 0,
	blessedUntil: 0,
	magnetUntil: 0,
	clockUntil: 0,
	maskUntil: 0,
	shieldUntil: 0,
	wardUntil: 0,
	fenceUntil: 0,
	glitterUntil: 0,
	mealUntil: 0,
	fortune: 0,
	bites: {},
	spice: null,
	drunkGate: false,
	recipes: [],
	pot: null,
	claimed: {},
	claims: { date: '', count: 0 },
	raids: { date: '', count: 0 },
	robbed: {},
	revenge: null,
	revengeBonus: 0,
	gps: null,
	letters: [],
	wishes: [],
	trades: { date: '', count: 0 },
	offers: { date: '', count: 0 },
	shop: { date: '', items: [], bought: [] },
	names: {},
	wear: {},
	era: null,
	wall: null,
	trophies: 0,
	best: 0,
	smashes: [],
	made: {},
	burnt: {},
	replies: []
});

/** Dogs this gate has room for. */
export const guardSlots = (level: number): number =>
	level >= UNLOCK.guard2 ? 2 : level >= UNLOCK.guard ? 1 : 0;
/** Dogs worth a question before they go where thieves can reach them. */
export const isValuable = (f: Pick<FarmState, 'plus'>, key: CardKey): boolean =>
	['SSR', 'UR'].includes(parseKey(key)?.card.rank ?? '') || (f.plus[key] ?? 0) >= VALUABLE_PLUS;

const isDog = (key: CardKey): boolean => parseKey(key)?.card.kind === 'dog';
/** A card from a newer build. Nothing about it may be lost while an older one answers. */
const isUnknown = (key: CardKey): boolean => !parseKey(key);

/** Dogs with nothing else to do, best first. On a tie the one already out stays. */
function freeDogs(c: Collection, f: FarmState): CardKey[] {
	const busy = new Set([...f.guards, ...f.home, ...f.pinned, f.sniffer]);
	const out = new Set(f.dogs);
	return heldKeys(c, f, 'dog')
		.filter((key) => !busy.has(key))
		.map((key) => ({ key, income: dogIncome(f, key), out: Number(out.has(key)) }))
		.sort((a, b) => b.income - a.income || b.out - a.out)
		.map(({ key }) => key);
}

/**
 * The team that earns most. Incomes only add up, so taking the best ones is always optimal. `asks` are valuable dogs
 * that would make the team but wait for a yes; until then the next best dogs take their places.
 */
export function bestLayout(c: Collection, f: FarmState): { dogs: CardKey[]; asks: CardKey[] } {
	const pinned = f.pinned.filter(isDog).slice(0, slotsAt(f.level));
	const room = slotsAt(f.level) - pinned.length;
	const agreed = new Set([...f.allowed, ...f.dogs]);
	const free = freeDogs(c, f);
	const waits = (key: CardKey) => !agreed.has(key) && isValuable(f, key);
	return {
		dogs: [...pinned, ...free.filter((key) => !waits(key)).slice(0, room)],
		asks: free.slice(0, room).filter(waits)
	};
}

/** Pinned dogs always count; more than fit in only when an arranged team is wrong. */
const teamByHand = (f: FarmState): CardKey[] => [...new Set([...f.pinned.filter(isDog), ...f.dogs])];

/**
 * Settles, drops cards that are gone from every list, then refills the team when that is automatic. A held card this
 * build does not know gets no place and no job, but keeps its plus level and what was decided about it.
 */
export function relayout(c: Collection, f: FarmState, now: Time): FarmState {
	const kept = (key: CardKey) => held(c, f, key) > 0;
	const here = (key: CardKey) => isDog(key) && kept(key);
	const guards = f.guards.filter(here);
	const sniffer = f.sniffer && here(f.sniffer) ? f.sniffer : null;
	const home = f.home.filter(kept);
	const busy = new Set([...guards, ...home, sniffer]);
	const next: FarmState = {
		...settle(f, now),
		guards,
		sniffer,
		home,
		pinned: f.pinned.filter((key) => kept(key) && !busy.has(key)),
		allowed: f.allowed.filter(kept),
		dogs: f.dogs.filter((key) => here(key) && !busy.has(key)),
		// Names and clothes stay: they come back with the dog. A plus level does not.
		plus: Object.fromEntries(Object.entries(f.plus).filter(([key]) => kept(key as CardKey)))
	};
	const dogs = next.autoFill ? bestLayout(c, next).dogs : teamByHand(next).slice(0, slotsAt(f.level));
	return { ...next, dogs };
}

type LayoutChange = Partial<
	Pick<FarmState, 'autoFill' | 'dogs' | 'pinned' | 'home' | 'allowed' | 'guards' | 'sniffer'>
>;

/**
 * What the member arranged by hand. A dog has one job, so a new one takes it off the old list. Sending `dogs` without
 * `autoFill` turns the automatic team off, or the choice would be undone at once. Cards this build does not know stay
 * where they were, whether they are sent along or not.
 */
export function setLayout(c: Collection, f: FarmState, change: LayoutChange, now: Time): FarmState {
	const { dogs = [], guards = [], sniffer = null } = change;
	const sent = (list: 'pinned' | 'home') =>
		(change[list] ?? []).filter((key) => !isUnknown(key) || !f[list].includes(key));
	const [pinned, home] = [sent('pinned'), sent('home')];
	const jobs = { out: [...new Set([...dogs, ...pinned])], home, guards, sniffer: sniffer ? [sniffer] : [] };
	const chosen = Object.values(jobs).flat();
	if (chosen.some((key) => !isDog(key) || !held(c, f, key)))
		throw new DomainError('Có con chó bạn không còn giữ. Vui lòng tải lại.', 409);
	if ([dogs, pinned, chosen].some((list) => new Set(list).size !== list.length))
		throw new DomainError('Mỗi con chó chỉ làm một việc.');
	if (jobs.out.length > slotsAt(f.level)) throw new DomainError('Trại không đủ chỗ.', 409);
	if (guards.length > guardSlots(f.level)) throw new DomainError('Cổng không đủ chỗ cho chó canh.', 409);
	if (sniffer && f.level < UNLOCK.sniffer)
		throw new DomainError(`Chó đánh hơi mở từ cấp ${UNLOCK.sniffer}.`, 409);

	const without = (list: CardKey[], ...others: (keyof typeof jobs)[]) =>
		list.filter((key) => !others.some((job) => jobs[job].includes(key)));
	const unknown = (list: CardKey[]) => list.filter(isUnknown);
	// The old team is paid up to now before the new one starts.
	const next: FarmState = {
		...settle(f, now),
		autoFill: change.autoFill ?? (change.dogs ? false : f.autoFill),
		dogs: change.dogs ?? without(f.dogs, 'home', 'guards', 'sniffer'),
		pinned: change.pinned
			? [...unknown(f.pinned), ...pinned]
			: without(f.pinned, 'home', 'guards', 'sniffer'),
		home: change.home ? [...unknown(f.home), ...home] : without(f.home, 'out', 'guards', 'sniffer'),
		guards: change.guards ?? without(f.guards, 'out', 'home', 'sniffer'),
		sniffer:
			change.sniffer !== undefined
				? sniffer
				: (without(f.sniffer ? [f.sniffer] : [], 'out', 'home', 'guards')[0] ?? null),
		// Letting a dog out by hand is the yes.
		allowed: [
			...new Set([
				...unknown(f.allowed),
				...(change.allowed ?? f.allowed),
				...jobs.out.filter((key) => isValuable(f, key))
			])
		]
	};
	if (!next.autoFill && teamByHand(next).filter((key) => held(c, f, key)).length > slotsAt(f.level))
		throw new DomainError('Trại không đủ chỗ.', 409);
	return relayout(c, next, now);
}

/** The one swap that helps most when the member arranges by hand; `out` is null while a place is free. */
export function suggestion(
	c: Collection,
	f: FarmState
): { out: CardKey | null; in: CardKey; gain: number } | null {
	if (f.autoFill) return null;
	const best = freeDogs(c, f).find((key) => !f.dogs.includes(key));
	if (!best) return null;
	if (f.dogs.length < slotsAt(f.level)) return { out: null, in: best, gain: dogIncome(f, best) };
	const loose = f.dogs.filter((key) => !f.pinned.includes(key));
	if (!loose.length) return null;
	const worst = loose.reduce((a, b) => (dogIncome(f, b) < dogIncome(f, a) ? b : a));
	const gain = dogIncome(f, best) - dogIncome(f, worst);
	return gain > 0 ? { out: worst, in: best, gain } : null;
}
