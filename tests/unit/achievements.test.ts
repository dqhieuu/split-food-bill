import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, GROUPS } from '../../src/lib/domain/achievement-list';
import {
	badgeOf,
	counterOf,
	goalOf,
	memberBadges,
	pinnedBadges,
	progressLabel
} from '../../src/lib/domain/achievements';
import { cardStats, newLevels } from '../../src/lib/domain/card-stats';
import { emptyGachaState } from '../../src/lib/domain/check-in';
import { memberStats } from '../../src/lib/domain/member-stats';
import type { Bill, LedgerEntry } from '../../src/lib/domain/types';

const achievement = (id: string) => ACHIEVEMENTS.find((item) => item.id === id)!;
let serial = 0;
function bill(date: string, shares: Record<string, number>, more: Partial<Bill> = {}): Bill {
	const lines = Object.entries(shares).map(([memberId, amount]) => ({
		memberId,
		amount,
		description: '',
		note: ''
	}));
	return {
		id: `bill-${serial++}`,
		organizer: 'an',
		creator: 'an',
		description: 'Ăn trưa',
		date: `${date}T05:00:00.000Z`,
		lines,
		total: lines.reduce((sum, { amount }) => sum + amount, 0),
		discordNotification: false,
		...more
	};
}
const entry = (more: Partial<LedgerEntry>): LedgerEntry => ({
	id: `entry-${serial++}`,
	from: 'me',
	to: 'an',
	type: 'payment',
	amount: 50_000,
	date: '2026-12-01T05:00:00.000Z',
	description: '',
	note: '',
	creator: 'me',
	source: 'qr',
	reference: 'qr',
	...more
});
const stats = (bills: Bill[], ledger: LedgerEntry[] = []) => memberStats({ bills, ledger }, 'me');

describe('achievement catalogue', () => {
	it('has a hundred achievements with their own ids, names and rising levels', () => {
		expect(ACHIEVEMENTS).toHaveLength(100);
		expect(new Set(ACHIEVEMENTS.map(({ id }) => id)).size).toBe(100);
		expect(new Set(ACHIEVEMENTS.map(({ name }) => name)).size).toBe(100);
		for (const { id, levels, goal } of ACHIEVEMENTS) {
			expect(levels.length, id).toBeGreaterThan(2);
			expect(levels, id).toEqual([...new Set(levels)].sort((a, b) => a - b));
			expect(goal, id).toContain('{n}');
		}
		expect(new Set(ACHIEVEMENTS.map(({ group }) => group)).size).toBe(GROUPS.length);
	});
});

describe('badge levels', () => {
	it('goes from locked through the tiers and keeps counting after the last one', () => {
		const at = (value: number) => badgeOf(achievement('meals'), value);
		expect([0, 1, 10, 30, 75, 150].map((value) => at(value).tier?.name ?? null)).toEqual([
			null,
			'Đồng',
			'Bạc',
			'Vàng',
			'Bạch kim',
			'Kim cương'
		]);
		expect(counterOf(at(0))).toBeNull();
		expect(counterOf(at(1234))).toBe('1.234');
		expect(progressLabel(at(12))).toBe('12 / 30');
		expect(progressLabel(at(1234))).toBe('1.234');
		expect(goalOf(at(12))).toBe('Ăn 30 bữa cùng nhóm');
		expect(goalOf(at(1234))).toBe('Ăn 150 bữa cùng nhóm');
	});
	it('ends on Kim cương even with fewer levels, and shows no count when it is not endless', () => {
		expect([1, 2, 3, 4].map((value) => badgeOf(achievement('printings'), value).tier?.name)).toEqual([
			undefined,
			'Vàng',
			'Bạch kim',
			'Kim cương'
		]);
		expect(counterOf(badgeOf(achievement('printings'), 4))).toBeNull();
	});
});

describe('what counts', () => {
	it('counts meals the member ate, on Vietnamese days, and never undone ones', () => {
		const result = stats([
			bill('2026-12-01', { me: 40_000, an: 40_000 }),
			bill('2026-12-02', { me: 300_000, an: 1, b: 1, c: 1, d: 1 }, { description: 'Lẩu với bún bò' }),
			// 23:30 UTC on the 2nd is already the 3rd in Vietnam.
			bill('2026-12-02', { me: 12_345 }, { date: '2026-12-02T23:30:00.000Z' }),
			bill('2026-12-04', { an: 90_000 }),
			bill('2026-12-05', { me: 90_000 }, { undoneAt: '2026-12-05T06:00:00.000Z' })
		]);
		expect(result).toMatchObject({
			meals: 3,
			'meal-days': 3,
			'day-streak': 3,
			duo: 1,
			crowd: 1,
			'big-table': 5,
			friends: 4,
			'best-friend': 2,
			tuesday: 1,
			thursday: 1,
			payday: 3,
			spent: 352_345,
			cheap: 2,
			pricey: 1,
			round: 1,
			odd: 1,
			hotpot: 1,
			bun: 1,
			beef: 1,
			variety: 3
		});
		expect(result.saturday).toBeUndefined();
	});
	it('matches whole words, so "phố" is not "phở" and "cá" is not "các"', () => {
		const result = stats([bill('2026-12-01', { me: 1000 }, { description: 'Đi phố với các bạn' })]);
		expect(result.pho).toBeUndefined();
		expect(result.seafood).toBeUndefined();
	});
	it('joins weeks across the new year and knows lunar and solar special days', () => {
		const days = ['2026-12-28', '2027-01-04', '2027-01-11'];
		expect(stats(days.map((day) => bill(day, { me: 1000 })))['week-streak']).toBe(3);
		// Tết Đinh Mùi is 6 February 2027 and Trung thu 2026 is 25 September.
		const special = ['2027-02-06', '2026-09-25', '2026-10-31', '2026-12-24', '2026-11-13', '2026-09-09'];
		expect(stats(special.map((day) => bill(day, { me: 1000 })))).toMatchObject({
			tet: 1,
			'new-moon': 1,
			'mid-autumn': 1,
			'full-moon': 1,
			halloween: 1,
			noel: 1,
			'friday-13': 1,
			'double-day': 1,
			holidays: 4
		});
	});
	it('credits the payer and the recorder of a bill separately', () => {
		const mine = { organizer: 'me', creator: 'an' };
		const recorded = { creator: 'me', image: 'photo', alreadyPaid: true };
		expect(
			stats([
				bill('2026-12-01', { an: 100, b: 100, me: 100 }, mine),
				bill('2026-12-02', { an: 100 }, mine),
				bill('2026-12-03', { an: 100 }, recorded)
			])
		).toMatchObject({
			host: 2,
			'host-amount': 400,
			'host-guests': 3,
			'host-people': 2,
			'host-crowd': 3,
			'host-month': 2,
			recorder: 1,
			photographer: 1,
			helper: 1,
			'on-the-spot': 1,
			meals: 1
		});
	});
	it('counts real payments only: not bookkeeping, and not one that was undone', () => {
		const undone = entry({ amount: 900_000 });
		expect(
			stats(
				[],
				[
					entry({}),
					entry({ to: 'b', source: 'manual', amount: 70_000 }),
					entry({ from: 'b', to: 'me', amount: 20_000 }),
					entry({ source: 'bill' }),
					entry({ source: 'settlement', reference: 'batch' }),
					entry({ source: 'settlement', reference: 'batch', type: 'debt' }),
					undone,
					entry({ id: `${undone.id}-undo`, source: 'reversal', amount: -900_000 })
				]
			)
		).toMatchObject({
			payments: 2,
			'paid-amount': 120_000,
			'paid-max': 70_000,
			qr: 1,
			'paid-people': 2,
			'pay-spree': 2,
			received: 1,
			'received-amount': 20_000,
			settlement: 1
		});
	});
	it('counts check-in runs of the gacha', () => {
		const checkIns = Array.from({ length: 9 }, (_, day) => `2026-12-0${day + 1}`).concat('2026-12-20');
		expect(cardStats({ ...emptyGachaState(), checkIns })).toMatchObject({
			checkIns: 10,
			bestStreak: 9,
			fullWeeks: 1,
			comebacks: 1
		});
	});
});

describe('badges on a profile', () => {
	const bills = Array.from({ length: 12 }, (_, day) =>
		bill(`2026-11-${String(day + 10)}`, { me: 100_000, an: 100_000 }, { description: 'Phở' })
	);
	const badges = memberBadges({ bills, ledger: [] }, 'me', null);
	const ids = (list: ReturnType<typeof pinnedBadges>) => list.map((badge) => badge.achievement.id);

	it('counts the other badges without counting itself', () => {
		const earned = badges.filter(
			({ level, achievement: { id } }) => level && id !== 'hunter' && id !== 'diamonds'
		);
		expect(badges.find(({ achievement: { id } }) => id === 'hunter')?.value).toBe(earned.length);
	});
	it('picks varied good badges until the member chooses, then shows exactly those still earned', () => {
		const automatic = pinnedBadges(badges, []);
		expect(automatic).toHaveLength(5);
		expect(automatic.every(({ level }) => level)).toBe(true);
		expect(new Set(automatic.slice(0, 3).map((badge) => badge.achievement.group)).size).toBe(3);
		expect(ids(pinnedBadges(badges, ['pho', 'tet', 'gone', 'meals']))).toEqual(['pho', 'meals']);
	});
	it('announces only levels above the ones already known', () => {
		expect(newLevels({ meals: 2, pho: 3 }, { meals: 3, pho: 3, bun: 1 })).toEqual({ meals: 3, bun: 1 });
		expect(newLevels(undefined, { meals: 1 })).toEqual({ meals: 1 });
	});
});
