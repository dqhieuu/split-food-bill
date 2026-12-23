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
	it('has four hundred achievements with their own ids, names and rising levels', () => {
		expect(ACHIEVEMENTS).toHaveLength(400);
		expect(new Set(ACHIEVEMENTS.map(({ id }) => id)).size).toBe(400);
		expect(new Set(ACHIEVEMENTS.map(({ name }) => name)).size).toBe(400);
		for (const { id, levels, goal } of ACHIEVEMENTS) {
			expect(levels.length, id).toBeGreaterThan(2);
			expect(levels, id).toEqual([...new Set(levels)].sort((a, b) => a - b));
			expect(goal, id).toContain('{n}');
		}
		expect(new Set(ACHIEVEMENTS.map(({ group }) => group)).size).toBe(GROUPS.length);
	});
});

describe('badge levels', () => {
	it('leaves a clear gap between levels, apart from collections that are complete at the last one', () => {
		const complete = ['collection', 'dogs', 'foods', 'printings', 'hung'];
		for (const { id, levels } of ACHIEVEMENTS.filter((item) => !complete.includes(item.id)))
			for (let index = 1; index < levels.length; index++)
				expect(levels[index] / levels[index - 1], `${id} level ${index + 1}`).toBeGreaterThanOrEqual(1.4);
	});
	it('goes from locked through the tiers and keeps counting after the last one', () => {
		const at = (value: number) => badgeOf(achievement('meals'), value);
		expect([0, 1, 20, 100, 365, 1000].map((value) => at(value).tier?.name ?? null)).toEqual([
			null,
			'Đồng',
			'Bạc',
			'Vàng',
			'Bạch kim',
			'Kim cương'
		]);
		expect(counterOf(at(0))).toBeNull();
		expect(counterOf(at(1234))).toBe('1.234');
		expect(progressLabel(at(12))).toBe('12 / 20');
		expect(progressLabel(at(1234))).toBe('1.234');
		expect(goalOf(at(12))).toBe('Ăn 20 bữa cùng nhóm');
		expect(goalOf(at(1234))).toBe('Ăn 1.000 bữa cùng nhóm');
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
			variety: 4,
			'full-week': 0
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
	it('knows Vietnamese festivals, movable days, solar terms and the zodiac', () => {
		const eaten = (...dates: string[]) => stats(dates.map((date) => bill(date, { me: 1000 })));
		// Giỗ Tổ 2026 is 26 April, ông Táo is 10 February, and 16 February is the last day before Tết.
		expect(eaten('2026-04-26', '2026-02-10', '2026-02-16')).toMatchObject({
			'hung-vuong': 1,
			'ong-tao': 1,
			'giao-thua': 1,
			'thang-chap': 2
		});
		expect(eaten('2026-03-28', '2026-05-10', '2026-06-21', '2026-11-27')).toMatchObject({
			'gio-trai-dat': 1,
			'ngay-cua-me': 1,
			'ngay-cua-cha': 1,
			'black-friday': 1
		});
		expect(eaten('2026-09-02', '2026-12-12', '2026-03-09')).toMatchObject({
			'quoc-khanh': 1,
			'ngay-pho': 1,
			miku: 1
		});
		// Lập xuân 2026 falls on 4 February and Đông chí on 22 December; the day before still belongs to the last term.
		expect(eaten('2026-02-03')['lap-xuan']).toBeUndefined();
		expect(eaten('2026-02-04', '2026-12-22')).toMatchObject({ 'lap-xuan': 1, 'dong-chi': 1 });
		// 17 February 2026, the first day of Bính Ngọ, was a Nhâm Tuất day.
		expect(eaten('2026-02-17')).toMatchObject({ 'con-tuat': 1, 'thang-gieng': 1 });
	});
	it('does not hold festivals in a leap month', () => {
		// 2025 had two sixth months; 2028 repeats the fifth, whose Tết Đoan ngọ comes only once.
		const days = Array.from({ length: 70 }, (_, day) =>
			new Date(Date.UTC(2028, 4, 20 + day)).toISOString().slice(0, 10)
		);
		expect(stats(days.map((day) => bill(day, { me: 1000 })))['doan-ngo']).toBe(1);
	});
	it('recognises dishes, places and hobbies by whole phrases', () => {
		const named = (description: string) => stats([bill('2026-12-01', { me: 1000 }, { description })]);
		expect(named('Bún đậu mắm tôm Hà Nội')).toMatchObject({ 'bun-dau': 1, 'ha-noi': 1, bun: 1 });
		expect(named('Vé anime Conan')).toMatchObject({ anime: 1 });
		const party = named('Sinh nhật Hiếu');
		expect(party['sinh-nhat']).toBe(1);
		expect(party.izakaya).toBeUndefined();
		expect(named('Bánh cuốn')['goi-cuon']).toBeUndefined();
	});
	it.each([
		['Hát ở Music Box', ['karaoke'], ['bento']],
		['Vé Dune 3', ['movie'], ['mui-ne', 'trip']],
		['Thịt chó', [], ['pork']],
		['Thịt nướng', ['pork', 'grill'], []],
		['Chả cá', ['cha-ca', 'seafood'], ['pork']],
		['Bánh mì sốt vang', ['banh-mi', 'bo-kho'], ['noodles']],
		['Mì vằn thắn và bánh mì', ['noodles', 'banh-mi'], []],
		['Cơm nhà ấm cúng', ['com-nha'], ['di-chua']],
		['Đồ cúng rằm', ['di-chua'], []],
		['Bún bò không Huế', ['bun-bo'], ['hue']],
		['Trà đá, không bia', ['tra-da'], ['drinks', 'bia-hoi']],
		['Không bia lúc đầu, bia lúc sau', ['drinks'], []],
		['Xe đi ăn cá', ['ride'], ['seafood']],
		['Xanh đi hát', ['ride'], ['karaoke']],
		['Chuyến xe Grab', ['ride'], ['trip']],
		['Chuyến đi Đà Lạt', ['trip', 'da-lat'], []],
		['Bò bía', ['goi-cuon'], ['beef', 'bo-kho']],
		['Cơm văn phòng', ['com-nha'], ['tien-nha']],
		['Ốc Hải Phòng', ['hai-phong', 'mon-oc'], ['tien-nha']],
		['Tàu hũ', ['che'], ['may-bay', 'ride']],
		['Gà quê', ['poultry'], ['ve-que']],
		['Phần cá nhân', [], ['seafood']],
		['Cà phê trứng', ['ca-phe-trung', 'coffee'], ['breakfast']]
	])('understands "%s"', (description, counted, ignored) => {
		const result = stats([bill('2026-12-01', { me: 1000 }, { description })]);
		expect(counted.filter((id) => result[id] !== 1)).toEqual([]);
		expect(ignored.filter((id) => result[id])).toEqual([]);
	});
	it('copes with imported lines that have no description', () => {
		const imported = bill('2026-12-01', { me: 1000 }, { description: 'Phở bò' });
		delete (imported.lines[0] as Partial<Bill['lines'][number]>).description;
		expect(stats([imported])).toMatchObject({ pho: 1, beef: 1 });
	});
	it("still reads the member's own line after a fare", () => {
		const fare = bill('2026-12-01', { me: 1000 }, { description: 'Xe đi ăn cá' });
		fare.lines[0].description = 'Trà đá';
		expect(stats([fare])).toMatchObject({ ride: 1, 'tra-da': 1 });
		// Lines often repeat the name of the bill.
		fare.lines[0].description = 'Xe đi ăn cá';
		expect(stats([fare]).seafood).toBeUndefined();
	});
	it('reads the digits of a share', () => {
		const share = (amount: number) => stats([bill('2026-12-01', { me: amount, an: 1 })]);
		expect(share(168_000)).toMatchObject({ 'so-68': 1 });
		expect(share(33_333)).toMatchObject({ 'tam-hoa': 1, 'soi-guong': 1 });
		expect(share(123_000)).toMatchObject({ sanh: 1 });
		expect(share(50_000)).toMatchObject({ 'to-50': 1 });
		expect(share(50_000)['tam-hoa']).toBeUndefined();
		expect(share(0)).toMatchObject({ 'duoc-bao': 1 });
	});
	it('counts returns, full weekends and the same company', () => {
		const crew = { me: 1000, an: 1000, b: 1000 };
		const result = stats([
			bill('2026-11-01', crew),
			bill('2026-11-15', crew),
			bill('2026-11-21', { ...crew, c: 1000 }),
			bill('2026-11-22', crew),
			bill('2026-11-22', crew)
		]);
		expect(result).toMatchObject({
			'tro-ve': 1,
			'tron-cuoi-tuan': 1,
			'hai-bua': 1,
			'chien-huu': 4,
			'bo-ba': 4,
			'bo-tu': 1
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
