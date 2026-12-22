import { describe, expect, it } from 'vitest';
import { emptyGachaState, type GachaState, type HungCard } from '../../src/lib/domain/check-in';
import { CARDS, type GachaCard, type RankId } from '../../src/lib/domain/gacha';
import {
	SHOWCASE_SIZE,
	canHang,
	gachaProfile,
	hungCards,
	ownedDogs,
	placeSlot,
	toSlots,
	toggleSlot
} from '../../src/lib/domain/showcase';
import { HISTORY_SIZE, isPrized, prizedHistory, recordPulls } from '../../src/lib/domain/pull-history';
import { memberMeals } from '../../src/lib/domain/meals';
import type { Bill } from '../../src/lib/domain/types';

const dogs = CARDS.filter((card) => card.kind === 'dog');
const food = CARDS.find((card) => card.kind === 'food')!;
const hang = (index: number, finish: HungCard['finish'] = 'plain'): HungCard => ({
	cardId: dogs[index].id,
	finish
});
const owning = (...cards: HungCard[]): GachaState => ({
	...emptyGachaState(),
	cards: cards.reduce<GachaState['cards']>(
		(all, { cardId, finish }) => ({
			...all,
			[cardId]: { first: '2026-12-20', copies: { ...all[cardId]?.copies, [finish]: 1 } }
		}),
		{}
	)
});

describe('hanging dog cards', () => {
	it('offers every owned dog printing, rarest first, and never food', () => {
		const state = owning(hang(0), hang(0, 'prism'), hang(1), { cardId: food.id, finish: 'prism' });
		const offered = ownedDogs(state).map(({ card, finish }) => ({ cardId: card.id, finish }));
		expect(offered).toHaveLength(3);
		expect(offered[0]).toEqual(hang(0, 'prism'));
		expect(offered.map(({ cardId }) => cardId)).not.toContain(food.id);
	});

	it('allows only printings the member owns, once each, up to the number of hooks', () => {
		const five = [0, 1, 2, 3, 4].map((index) => hang(index));
		const state = owning(...five, { cardId: food.id, finish: 'plain' });
		expect(canHang(state, five.slice(0, SHOWCASE_SIZE))).toBe(true);
		expect(canHang(state, [])).toBe(true);
		expect(canHang(state, five)).toBe(false);
		expect(canHang(state, [hang(0), hang(0)])).toBe(false);
		expect(canHang(state, [hang(0, 'foil')])).toBe(false);
		expect(canHang(state, [hang(9)])).toBe(false);
		expect(canHang(state, [{ cardId: food.id, finish: 'plain' }])).toBe(false);
		expect(canHang(state, [{ cardId: 'constructor', finish: 'plain' }])).toBe(false);
	});

	it('puts the next card on the hook that was just emptied', () => {
		const full = toSlots([0, 1, 2, 3].map((index) => hang(index)));
		const emptied = toggleSlot(full, hang(1));
		expect(emptied).toEqual([hang(0), null, hang(2), hang(3)]);
		expect(toggleSlot(emptied, hang(4))).toEqual([hang(0), hang(4), hang(2), hang(3)]);
		expect(full[1]).toEqual(hang(1));
	});

	it('leaves full hooks alone', () => {
		const full = toSlots([0, 1, 2, 3].map((index) => hang(index)));
		expect(toggleSlot(full, hang(4))).toBe(full);
	});

	it('drops a card on a chosen hook, swapping two hung cards and replacing with a new one', () => {
		const slots = toSlots([hang(0), hang(1), hang(2)]);
		expect(placeSlot(slots, hang(0), 2)).toEqual([hang(2), hang(1), hang(0), null]);
		expect(placeSlot(slots, hang(0), 3)).toEqual([null, hang(1), hang(2), hang(0)]);
		expect(placeSlot(slots, hang(4), 1)).toEqual([hang(0), hang(4), hang(2), null]);
		expect(placeSlot(slots, hang(0), 0)).toBe(slots);
		expect(placeSlot(slots, hang(0), 9)).toBe(slots);
	});

	it('skips hung cards this build does not know', () => {
		expect(hungCards([{ cardId: 'gone', finish: 'plain' }, hang(0)]).map(({ card }) => card.id)).toEqual([
			dogs[0].id
		]);
	});

	it('shows others the hung cards and totals, not the rolls or the whole collection', () => {
		const state = {
			...owning(hang(0), hang(1)),
			rolls: 9,
			checkIns: ['2026-12-20', '2026-12-22', '2026-12-23'],
			showcase: [hang(1)]
		};
		expect(gachaProfile(state, '2026-12-23')).toEqual({
			showcase: [hang(1)],
			history: [],
			streak: 2,
			checkInDays: 3,
			owned: 2,
			total: CARDS.length
		});
		expect(gachaProfile(emptyGachaState(), '2026-12-23')).toMatchObject({ showcase: [], owned: 0 });
	});
});

describe('pull history', () => {
	const dogOf = (rank: RankId) => dogs.find((card) => card.rank === rank)!;
	const result = (card: GachaCard, finish: HungCard['finish'] = 'plain') => ({ card, finish, isNew: true });

	it('counts a dog as prized from Super Rare up, or in a sparkling printing of any rank', () => {
		expect(['C', 'U', 'R', 'SR', 'SSR', 'UR'].map((rank) => isPrized(result(dogOf(rank as RankId))))).toEqual(
			[false, false, false, true, true, true]
		);
		expect(isPrized(result(dogOf('C'), 'color'))).toBe(false);
		expect(isPrized(result(dogOf('C'), 'foil'))).toBe(true);
		expect(isPrized(result(dogOf('C'), 'prism'))).toBe(true);
	});

	it('never counts food, however rare', () => {
		const feast = CARDS.find((card) => card.kind === 'food' && card.rank === 'UR')!;
		expect(isPrized(result(feast, 'prism'))).toBe(false);
	});

	it('keeps the ten latest prized pulls, newest first', () => {
		const old = recordPulls(undefined, [result(dogOf('UR')), result(dogOf('C'))], '2026-12-20');
		expect(old).toEqual([{ cardId: dogOf('UR').id, finish: 'plain', date: '2026-12-20' }]);
		const next = recordPulls(old, [result(dogOf('SR')), result(dogOf('SSR'))], '2026-12-21');
		expect(next.map(({ cardId }) => cardId)).toEqual([dogOf('SSR').id, dogOf('SR').id, dogOf('UR').id]);
		const many = Array.from({ length: 10 }, () => result(dogOf('SR'), 'prism'));
		const full = recordPulls(next, many, '2026-12-22');
		expect(full).toHaveLength(HISTORY_SIZE);
		expect(full.every(({ date }) => date === '2026-12-22')).toBe(true);
	});
});

describe('prized dogs pulled before the server kept a history', () => {
	const rare = dogs.filter((card) => card.rank === 'SR');
	const own = (id: string, first: string, copies: GachaState['cards'][string]['copies']) => ({
		[id]: { first, copies }
	});

	it('fills in owned prized dogs by the day they were first opened, newest first', () => {
		const state: GachaState = {
			...emptyGachaState(),
			cards: {
				...own(rare[0].id, '2026-12-20', { plain: 3 }),
				...own(rare[1].id, '2026-12-22', { plain: 1 }),
				...own(dogs.find((card) => card.rank === 'C')!.id, '2026-12-23', { plain: 1 }),
				...own(food.id, '2026-12-23', { prism: 1 })
			}
		};
		const expected = [
			{ cardId: rare[1].id, finish: 'plain', date: '2026-12-22' },
			{ cardId: rare[0].id, finish: 'plain', date: '2026-12-20' }
		];
		expect(prizedHistory(state)).toEqual(expected);
		expect(gachaProfile(state, '2026-12-23').history).toEqual(expected);
	});

	it('puts recorded pulls first and does not repeat them', () => {
		const recorded = { cardId: rare[1].id, finish: 'plain' as const, date: '2026-12-24' };
		const state: GachaState = {
			...emptyGachaState(),
			cards: {
				...own(rare[0].id, '2026-12-20', { plain: 1 }),
				...own(rare[1].id, '2026-12-24', { plain: 1 })
			},
			history: [recorded]
		};
		expect(prizedHistory(state)).toEqual([
			recorded,
			{ cardId: rare[0].id, finish: 'plain', date: '2026-12-20' }
		]);
	});

	it('shows only recorded pulls once there are enough of them', () => {
		const history = Array.from({ length: HISTORY_SIZE }, () => ({
			cardId: rare[1].id,
			finish: 'plain' as const,
			date: '2026-12-24'
		}));
		const cards = own(rare[0].id, '2026-12-20', { plain: 1 });
		expect(prizedHistory({ ...emptyGachaState(), cards, history })).toEqual(history);
	});
});

describe('meal history', () => {
	const bill = (id: string, day: string, members: string[], extra: Partial<Bill> = {}): Bill => ({
		id,
		organizer: 'payer',
		description: `Bữa ${id}`,
		date: `${day}T05:00:00.000Z`,
		createdAt: `${day}T06:00:00.000Z`,
		lines: members.map((memberId) => ({ memberId, amount: 50_000, description: '', note: '' })),
		total: members.length * 50_000,
		discordNotification: false,
		...extra
	});

	it('lists the meals a member ate, newest meal day first, with their own share', () => {
		const bills = [
			bill('1', '2026-12-01', ['me', 'you']),
			bill('2', '2026-12-05', ['me']),
			bill('3', '2026-12-03', ['me', 'you'])
		];
		expect(memberMeals(bills, 'me').map((meal) => [meal.bill.id, meal.amount])).toEqual([
			['2', 50_000],
			['3', 50_000],
			['1', 50_000]
		]);
	});

	it('sorts by when the meal was, not when it was recorded', () => {
		const late = bill('late', '2026-12-01', ['me'], { createdAt: '2026-12-20T00:00:00.000Z' });
		expect(memberMeals([late, bill('new', '2026-12-10', ['me'])], 'me')[0].bill.id).toBe('new');
	});

	it('puts the bill recorded last first when two meals share a day', () => {
		const lunch = bill('lunch', '2026-12-10', ['me']);
		const dinner = bill('dinner', '2026-12-10', ['me'], { createdAt: '2026-12-10T14:00:00.000Z' });
		expect(memberMeals([lunch, dinner], 'me').map((meal) => meal.bill.id)).toEqual(['dinner', 'lunch']);
	});

	it('leaves out undone bills and bills the member only paid for', () => {
		const bills = [
			bill('undone', '2026-12-02', ['me'], { undoneAt: '2026-12-02T07:00:00.000Z' }),
			bill('paid', '2026-12-03', ['you'], { organizer: 'me' })
		];
		expect(memberMeals(bills, 'me')).toEqual([]);
	});

	it('adds up several lines of the same member in one bill', () => {
		expect(memberMeals([bill('1', '2026-12-01', ['me', 'me'])], 'me')[0].amount).toBe(100_000);
	});
});
