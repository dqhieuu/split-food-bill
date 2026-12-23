import { describe, expect, it } from 'vitest';
import { CARDS } from '../../src/lib/domain/gacha';
import { emptyGachaState } from '../../src/lib/domain/check-in';
import { heldDogs, keyOf } from '../../src/lib/domain/farm/cards';
import { h } from '../../src/lib/domain/farm/chance';
import { DAY_MS, HOUR_MS } from '../../src/lib/domain/farm/config';
import {
	FARM_EVENTS,
	LETTERS,
	RAID_EVENTS,
	drawFarmEvent,
	drawRaidEvent,
	passEvents
} from '../../src/lib/domain/farm/events';
import {
	FOODS,
	RECIPES,
	cook,
	eat,
	needsCopy,
	recipeKeys,
	smells,
	startFeed
} from '../../src/lib/domain/farm/food';
import { farmRate } from '../../src/lib/domain/farm/income';
import { newFarm } from '../../src/lib/domain/farm/layout';
import { LOG_TYPES, sentence, weekly } from '../../src/lib/domain/farm/log';
import { RECIPE_IDS, type CardKey, type FarmState, type LogEntry } from '../../src/lib/domain/farm/types';

const NOW = Date.parse('2026-12-23T05:00:00Z');
const HUSKY: CardKey = 'husky-luom:plain';
const SAMURAI: CardKey = 'cun-samurai:foil';
const farm = (change: Partial<FarmState> = {}): FarmState => ({ ...newFarm('an', NOW), ...change });
const food = (cardId: string): CardKey => keyOf(cardId, 'plain');
const total = (weights: number[]) => weights.reduce((a, b) => a + b, 0);
/** Deterministic uniform numbers (mulberry32). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

describe('event lists', () => {
	it('has 50 of each with the weights of the design and no two alike', () => {
		const all = [...FARM_EVENTS, ...RAID_EVENTS];
		expect([FARM_EVENTS.length, RAID_EVENTS.length]).toEqual([50, 50]);
		expect(total(FARM_EVENTS.map(({ weight }) => weight))).toBe(111);
		expect(total(RAID_EVENTS.map(({ weight }) => weight))).toBe(102);
		expect(new Set(all.map(({ id }) => id)).size).toBe(100);
		expect(new Set(all.map(({ title }) => title)).size).toBe(100);
		expect(LETTERS).toHaveLength(10);
	});

	it('says in its note exactly what each event does', () => {
		for (const event of FARM_EVENTS) {
			const hours = /^([+-]\d+) giờ(?: (\d+) phút)? thu nhập/.exec(event.note);
			expect(event.hours ?? 0).toBeCloseTo(hours ? +hours[1] + +(hours[2] ?? 0) / 60 : 0, 12);
			expect(event.note.includes('thùng')).toBe(!!event.box);
			expect(/Vỏ chuối|món đồ/.test(event.note)).toBe(!!event.item);
			expect(event.note.includes('Cần nuôi')).toBe(!!event.needs);
			if (event.needs) expect(CARDS.some(({ id }) => id === event.needs)).toBe(true);
			const acts = event.hours || event.item || event.box || event.luck || event.group || event.glitter;
			expect(event.note === 'Không có gì').toBe(!acts);
		}
		for (const event of RAID_EVENTS) {
			expect(event.points ?? 0).toBe(+(/^[+-]\d+(?=%)/.exec(event.note)?.[0] ?? 0));
			expect(event.note.startsWith('Lộ tên')).toBe(!!event.unmask);
		}
	});

	it('costs or gives almost nothing on average: 2 events a day, under 1.5% of a day', () => {
		const hours = total(FARM_EVENTS.map(({ weight, hours = 0 }) => weight * hours)) / 111;
		expect(Math.abs((2 * hours) / 24)).toBeLessThan(0.015);
		expect(Math.min(...FARM_EVENTS.map(({ hours = 0 }) => hours))).toBe(-2);
	});

	it('moves the chance of an ordinary raid by less than 1.5 points on average', () => {
		for (const start of [1, h(-11), h(-11) * h(-15) * h(10), h(-20) * h(-15) * h(-20)]) {
			const chance = (odds: number) => odds / (1 + odds);
			const after = total(
				RAID_EVENTS.map(
					({ weight, points = 0, chicken }) => weight * (chicken ? 0 : chance(start * h(points)))
				)
			);
			expect(Math.abs(after / 102 - chance(start))).toBeLessThan(0.015);
		}
	});
});

describe('drawing events', () => {
	it('leaves out what needs a dog that is not there and shares its weight', () => {
		const draws = (dogs: string[]) => {
			const random = seeded(4);
			return new Set(Array.from({ length: 6000 }, () => drawFarmEvent(dogs, random).id));
		};
		expect(draws([]).size).toBe(48);
		expect(draws(['cun-samurai', 'cun-giam-doc']).size).toBe(50);
		expect(drawFarmEvent([], () => 1 - 2 ** -53)).toBe(FARM_EVENTS.at(-1));
	});

	it('counts a dog without a job when it is told which dogs are held', () => {
		const owned = emptyGachaState();
		owned.cards['cun-samurai'] = { first: '2026-12-01', copies: { plain: 1, foil: 2 } };
		owned.cards['hat-kho'] = { first: '2026-12-01', copies: { plain: 1 } };
		const start = farm({ eventsAt: NOW, dogs: [HUSKY] });
		expect(heldDogs(owned, start)).toEqual(['cun-samurai']);
		const seen = (...dogs: string[][]) => {
			const random = seeded(5);
			return Array.from({ length: 3000 }, () => passEvents(start, NOW + DAY_MS, random, ...dogs).events)
				.flat()
				.some(({ event }) => event.needs);
		};
		expect([seen(), seen(heldDogs(owned, start))]).toEqual([false, true]);
	});

	it('meets something on half of all raids', () => {
		const random = seeded(8);
		const met = Array.from({ length: 20_000 }, () => drawRaidEvent(random)).filter(Boolean).length;
		expect(Math.abs(met / 20_000 - 0.5)).toBeLessThan(0.015);
	});

	it('rolls once every six hours, at most four times however long the absence', () => {
		const always = () => {
			let next = 0;
			return () => (next++ % 2 ? 0.01 : 0);
		};
		const start = farm({ eventsAt: NOW, dogs: [HUSKY] });
		const after = (hours: number) => passEvents(start, NOW + hours * HOUR_MS, always());
		expect(after(5.9)).toEqual({ farm: start, events: [] });
		expect(after(6).events.map(({ at }) => at)).toEqual([NOW + 6 * HOUR_MS]);
		expect(after(13).farm.eventsAt).toBe(NOW + 12 * HOUR_MS);
		const month = after(30 * 24 + 1);
		expect(month.events.map(({ at }) => (at - NOW) / HOUR_MS)).toEqual([702, 708, 714, 720]);
		expect(passEvents(month.farm, NOW + 721 * HOUR_MS, always()).events).toEqual([]);
	});

	it('pays in whole bones, never below zero, and writes the ledger', () => {
		const random = seeded(21);
		let state = farm({
			eventsAt: NOW,
			dogs: [HUSKY, SAMURAI],
			bones: 30_000,
			made: { sell: 30_000 },
			level: 40
		});
		const seen = new Set<string>();
		for (let day = 1; day <= 400; day++) {
			const before = state;
			const passed = passEvents(state, NOW + day * DAY_MS, random);
			state = passed.farm;
			for (const { event, bones, item } of passed.events) {
				seen.add(event.id);
				if (event.hours && event.hours > 0) expect(bones).toBeGreaterThan(0);
				if (!event.hours) expect(bones).toBe(0);
				if (item) expect(event.item).toBeDefined();
			}
			expect(Number.isInteger(state.bones) && state.bones >= 0).toBe(true);
			expect(state.bones - before.bones).toBe(total(passed.events.map(({ bones }) => bones)));
			expect(state.cards).toEqual({});
			expect(state.plus).toEqual({});
		}
		expect(total(Object.values(state.made)) - total(Object.values(state.burnt))).toBe(state.bones);
		expect(seen.size).toBeGreaterThan(45);
		const poor = passEvents(farm({ eventsAt: NOW, dogs: [HUSKY] }), NOW + 6 * HOUR_MS, () => 0.05);
		expect(poor.events.map(({ event, bones }) => [event.hours, bones])).toEqual([[-1, 0]]);
	});

	it('lets the pack sparkle for a day from the visit that shows it', () => {
		const sparkle = FARM_EVENTS.findIndex(({ id }) => id === 'ticking-box');
		const before = total(
			FARM_EVENTS.slice(0, sparkle).flatMap(({ needs, weight }) => (needs ? [] : [weight]))
		);
		const rolls = [0, (before + 1) / 107];
		const now = NOW + 11 * HOUR_MS;
		const { farm: after, events } = passEvents(farm({ eventsAt: NOW }), now, () => rolls.shift() ?? 0.99);
		expect(events.map(({ event }) => event.id)).toEqual(['ticking-box']);
		expect(after.glitterUntil).toBe(now + DAY_MS);
	});

	it('uses the income the farm really has', () => {
		const start = farm({ eventsAt: NOW, dogs: [HUSKY, SAMURAI] });
		const treasure = (4 + 4 + 1.5) / 109;
		const rolls = [0, treasure];
		const { events } = passEvents(start, NOW + 6 * HOUR_MS, () => rolls.shift() ?? 0.99);
		expect(events[0].event.title).toBe('Kho báu bà ngoại');
		expect(events[0].bones).toBe(Math.round((farmRate(start, NOW + 6 * HOUR_MS) * 3) / 24));
	});
});

describe('dishes', () => {
	const foods = CARDS.filter(({ kind }) => kind === 'food');

	it('gives all 30 dishes one use, stronger with rank', () => {
		expect(Object.keys(FOODS).sort()).toEqual(foods.map(({ id }) => id).sort());
		const count = (use: string) => Object.values(FOODS).filter((dish) => dish.use === use).length;
		expect(['meal', 'spice', 'guard', 'drink'].map(count)).toEqual([11, 8, 5, 6]);
	});

	it('does something for every one of them and uses up one copy', () => {
		for (const { id } of foods) {
			const before = farm();
			const after = eat(before, food(id), NOW);
			expect(after.cards[food(id)]).toEqual({ eaten: 1 });
			const changed = after.buffs.length || after.spice || after.drunkGate;
			expect(changed, id).toBeTruthy();
			expect(before).toEqual(farm());
		}
		expect(() => eat(farm(), HUSKY, NOW)).toThrow();
		expect(() => eat(farm(), 'ghost:plain', NOW)).toThrow();
	});

	it('lets better printings be eaten more than once from one copy', () => {
		let state = farm();
		const prism: CardKey = 'xuong-ong:prism';
		for (let bite = 0; bite < 6; bite++) {
			expect(needsCopy(state, prism)).toBe(bite % 5 === 0);
			state = eat(state, prism, NOW + bite * DAY_MS);
		}
		expect(state.cards[prism]).toEqual({ eaten: 2 });
	});

	it('serves one farm meal a day and one spice at a time', () => {
		const fed = eat(farm(), food('burger-cun'), NOW);
		expect(fed.buffs).toEqual([{ kind: 'income', value: 0.25, until: NOW + DAY_MS }]);
		// Local midnight, 17:00 UTC, not a day after the last meal.
		const midnight = Date.parse('2026-12-23T17:00:00Z');
		expect([fed.mealUntil, fed.bites]).toEqual([midnight, {}]);
		expect(() => eat(fed, food('xuong-ong'), midnight - 1)).toThrow(/Hôm nay/);
		expect(() => eat(fed, food('xuong-ong'), midnight)).not.toThrow();
		expect(() => eat(fed, food('xuong-ong'), NOW + DAY_MS)).not.toThrow();
		const spiced = eat(farm(), food('hot-dog'), NOW);
		expect(spiced.spice).toEqual({ power: 1.2, left: 1, safe: false });
		expect(() => eat(spiced, food('corn-dog'), NOW)).toThrow();
		expect(eat(farm(), food('thien-cau-an-trang'), NOW).spice).toEqual({ power: 3, left: 1, safe: true });
	});

	it('does not pay the new buff for time that has already passed', () => {
		const start = farm({ dogs: [HUSKY], settledAt: NOW, work: 0, filled: 0 });
		const plain = eat(start, food('hot-dog'), NOW).work;
		const fed = eat(start, food('bit-tet-chu-t'), NOW + 6 * HOUR_MS);
		expect(plain).toBe(0);
		expect(fed.work).toBe(farmRate(start, NOW) * 6 * HOUR_MS);
	});

	it('keeps a dish that would change nothing', () => {
		const wasted = expect.objectContaining({ status: 409 });
		const bread = cook(farm(), 'bread', NOW);
		expect(() => eat(bread, food('thap-hot-dog'), NOW + HOUR_MS)).toThrow(wasted);
		expect(() => eat(bread, food('rua-man'), NOW + DAY_MS)).toThrow(wasted);
		// It would still guard after the stronger one ends, so it may be eaten.
		expect(eat(bread, food('thap-hot-dog'), NOW + 2 * DAY_MS + 1).buffs).toHaveLength(2);
		expect(eat(eat(farm(), food('thap-hot-dog'), NOW), food('rua-man'), NOW).buffs).toHaveLength(2);
		expect(smells(eat(bread, food('mam-tom'), NOW), NOW)).toBe(true);
		expect(() => cook(bread, 'bread', NOW)).toThrow(wasted);

		const puppy = cook(farm(), 'puppy', NOW);
		expect(() => eat(puppy, food('burger-cun'), NOW + DAY_MS)).toThrow(wasted);
		expect(eat(puppy, food('onigiri-shiba'), NOW).buffs).toHaveLength(2);
		expect(() => startFeed(puppy, NOW)).toThrow(wasted);
		expect(startFeed(farm(), NOW).buffs).toEqual([{ kind: 'income', value: 0.25, until: NOW + DAY_MS / 2 }]);
		// The party is for the others too.
		expect(() => cook(puppy, 'birthday', NOW)).not.toThrow();
		expect(() => cook(farm({ wardUntil: NOW + 3 * DAY_MS }), 'feast', NOW)).toThrow(wasted);
	});

	it('keeps a second helping while the same thing still works', () => {
		const wasted = expect.objectContaining({ status: 409 });
		const soon = NOW + HOUR_MS;
		for (const dish of ['o-banh-mi-doge', 'thap-hot-dog', 'doi-cay', 'mam-tom']) {
			const served = eat(farm(), food(dish), NOW);
			expect(() => eat(served, food(dish), soon), dish).toThrow(wasted);
			expect(() => eat(served, food(dish), NOW + DAY_MS), dish).not.toThrow();
		}
		for (const id of ['puppy', 'bread', 'feast'] as const)
			expect(() => cook(cook(farm(), id, NOW), id, soon), id).toThrow(wasted);
		expect(() => startFeed(startFeed(farm(), NOW), soon)).toThrow(wasted);
		expect(() => startFeed(startFeed(farm(), NOW), NOW + DAY_MS / 2)).not.toThrow();
	});

	it('leaves the smell of shrimp paste for a day', () => {
		const smelly = eat(farm(), food('mam-tom'), NOW);
		expect([smells(smelly, NOW), smells(smelly, NOW + DAY_MS)]).toEqual([true, false]);
		expect(smells(eat(farm(), food('doi-cay'), NOW), NOW)).toBe(false);
	});

	it('cooks every recipe from three real dishes and remembers it', () => {
		for (const id of RECIPE_IDS) {
			const { dishes } = RECIPES[id];
			expect(dishes.every((dish) => dish in FOODS) && new Set(dishes).size).toBe(3);
			const cooked = cook(farm(), id, NOW);
			expect(cooked.recipes).toEqual([id]);
			expect(cook({ ...cooked, spice: null }, id, NOW + 4 * DAY_MS).recipes).toEqual([id]);
		}
		expect(cook(farm(), 'feast', NOW)).toMatchObject({ wardUntil: NOW + 2 * DAY_MS, shieldUntil: 0 });
		expect(cook(farm(), 'hotdog', NOW).boxes.great).toBe(1);
		expect(cook(farm(), 'breakfast', NOW).spice).toEqual({ power: 1.5, left: 3, safe: false });
	});

	it('picks the cheapest spare printing for a recipe, and never a last copy', () => {
		const owned = emptyGachaState();
		const copies = (cardId: string, counts: object) =>
			(owned.cards[cardId] = { first: '2026-12-01', copies: counts });
		copies('hat-kho', { plain: 1, color: 2, foil: 3 });
		copies('pate-lon', { plain: 2 });
		expect(recipeKeys(owned, farm(), 'puppy')).toBeNull();
		copies('com-tron', { plain: 2 });
		expect(recipeKeys(owned, farm(), 'puppy')).toEqual(['hat-kho:color', 'pate-lon:plain', 'com-tron:plain']);
	});
});

describe('the diary', () => {
	const names: Record<string, string> = { an: 'An', binh: 'Bình', chi: 'Chi' };
	const name = (uid: string) => names[uid] ?? 'Người lạ';
	const entry = (type: string, more: Partial<LogEntry> = {}): LogEntry => ({
		id: 'x',
		at: NOW,
		tab: 'farm',
		type,
		...more
	});
	const full: Partial<LogEntry> = {
		who: 'an',
		other: 'binh',
		key: HUSKY,
		event: 'mine',
		item: 'banana',
		value: 3,
		chance: 0.2125,
		bones: 1000,
		balance: 5000
	};

	it('has a sentence for every type, with all fields or none', () => {
		expect(new Set(LOG_TYPES).size).toBe(LOG_TYPES.length);
		for (const type of LOG_TYPES)
			for (const text of [sentence(entry(type, full), name), sentence(entry(type), name)]) {
				expect(text, type).toMatch(/^[\p{Lu}+"].*[.!?"]$/su);
				expect(text, type).not.toMatch(/undefined|null|NaN|\{|\}| {2}|\.\.(?!\.)|tiền thật/);
			}
	});

	it('covers every way bones come and go, and every event', () => {
		const sources = ['farm', 'sell', 'badge', 'event', 'bite'];
		const sinks = 'upgrade shop trade smash raid dress dye temple trophy event overflow'.split(' ');
		for (const type of [...sources.map((id) => `earn-${id}`), ...sinks.map((id) => `spend-${id}`)])
			expect(LOG_TYPES).toContain(type);
		for (const { id, title, text } of FARM_EVENTS) {
			expect(sentence(entry('event', { event: id }), name)).toContain(title);
			expect(sentence(entry('event', { event: id }), name)).toContain(text);
		}
		for (const { id, title } of RAID_EVENTS)
			expect(sentence(entry('robbed', { ...full, event: id }), name)).toContain(title);
	});

	it('reads like the diary in the design', () => {
		const caught = entry('guarded', { ...full, event: 'mine', chance: 0.21 });
		expect(sentence(caught, name)).toBe(
			'An trèo vào nhà, nhắm Husky lườm +3. Dẫm phải mìn (-10%). Tỉ lệ còn 21%. Trượt.'
		);
		const me = (uid: string) => (uid === 'an' ? 'bạn' : 'Bình');
		expect(sentence(entry('feed-robbed', { who: 'an', other: 'binh', key: HUSKY }), me)).toMatch(/^Bạn trộm/);
		expect(sentence(entry('feed-robbed', { who: 'binh', other: 'an', key: HUSKY }), me)).toMatch(
			/của bạn\.$/
		);
		const { who: _, ...masked } = caught;
		expect(sentence(masked, name)).toMatch(/^Kẻ lạ mặt trèo vào nhà/);
		expect(sentence(entry('smash-break', { key: HUSKY, value: 7, chance: 0.3674 }), name)).toBe(
			'Đập Husky lườm lên +7, tỉ lệ 36,7%. Vỡ.'
		);
		expect(sentence(entry('letter', { key: HUSKY, value: 1 }), name)).toContain(LETTERS[1]);
	});

	it('never writes 100% for what failed or 0% for what happened', () => {
		const odds = (type: string, chance: number) => sentence(entry(type, { key: HUSKY, chance }), name);
		expect(odds('swap-lost', 0.9996)).toContain('tỉ lệ 99,9%.');
		expect(odds('swap-won', 0.000004)).toContain('tỉ lệ dưới 0,01%.');
		expect(odds('smash-up', 1)).toContain('tỉ lệ 100%.');
		expect(odds('raid-escaped', 0)).toContain('Tỉ lệ 0%.');
		expect(sentence(entry('pot-boil', { value: 0 }), name)).toBe('Đun một lượt: không thẻ nào lên đời.');
	});

	it('says the chance of a pot and of low heat', () => {
		expect(sentence(entry('pot-boil', { value: 12, chance: 0.3048 }), name)).toBe(
			'Đun một lượt, mỗi thẻ có tỉ lệ 30,5%: 12 thẻ lên đời.'
		);
		const low = (more: Partial<LogEntry>) => sentence(entry('low', more), name);
		expect(low({ key: HUSKY, value: 1, chance: 0.4 })).toBe(
			'Nấu lửa nhỏ Husky lườm, tỉ lệ thêm một thẻ là 40%. Ra 1 thẻ xịn hơn.'
		);
		expect(low({ event: 'C:foil', value: 0, chance: 0.4 })).toBe(
			'Nấu lửa nhỏ một mẻ Common lấp lánh, tỉ lệ thêm một thẻ là 40%. Chưa ra thẻ nào.'
		);
		expect(low({ event: 'ghost' })).toBe('Nấu lửa nhỏ một mẻ thẻ trộn. Chưa ra thẻ nào.');
	});

	it('survives cards, events and types this build does not know', () => {
		const odd = { ...full, key: 'ghost:plain' as CardKey, event: 'ghost', item: 'ghost' as never };
		for (const type of [...LOG_TYPES, 'from-the-future'])
			expect(sentence(entry(type, odd), name)).not.toMatch(/undefined|ghost/);
	});

	it('sums up the week that ended last Monday', () => {
		// 2026-12-23 is a Wednesday; the week runs from Monday 14 to Sunday 20.
		const day = (date: number, type: string, more: Partial<LogEntry>) =>
			entry(type, { tab: 'feed', at: Date.parse(`2026-12-${date}T05:00:00Z`), ...more });
		const feed = [
			day(22, 'feed-robbed', { who: 'chi', other: 'an', key: HUSKY }),
			day(20, 'feed-robbed', { who: 'an', other: 'binh', key: HUSKY, value: 2 }),
			day(19, 'feed-robbed', { other: 'binh', key: HUSKY }),
			day(18, 'feed-plus', { who: 'an', key: HUSKY, value: 9 }),
			day(17, 'feed-plus', { who: 'chi', key: SAMURAI, value: 11 }),
			day(16, 'feed-broken', { who: 'binh', key: 'quoc-vuong-cun:plain', value: 4 }),
			day(13, 'feed-plus', { who: 'binh', key: SAMURAI, value: 30 })
		];
		expect(weekly(feed, NOW)).toEqual({
			thief: 'an',
			victim: 'binh',
			top: feed[4],
			saddest: feed[5],
			unlucky: 'binh'
		});
		expect(weekly([], NOW)).toEqual({});
		// Taking a dog back hurts its last owner as much, but it is no theft.
		const back = day(15, 'feed-revenge', { who: 'chi', other: 'an', key: 'quoc-vuong-cun:prism', value: 9 });
		expect(weekly([back], NOW)).toEqual({ victim: 'an', saddest: back, unlucky: 'an' });
	});
});
