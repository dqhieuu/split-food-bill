import { describe, expect, it } from 'vitest';
import {
	gachaCheckIn,
	gachaHang,
	gachaPinBadges,
	gachaPull,
	gachaRoute,
	gachaSeeBadges,
	readGacha,
	readGachaProfile
} from '../../worker/src/gacha';
import type { DataStore, Write } from '../../worker/src/store';
import { FIRST_CHECK_IN_BONUS, STREAK_REWARDS, emptyGachaState } from '../../src/lib/domain/check-in';
import { CARDS } from '../../src/lib/domain/gacha';
import { idleThrottle, stepThrottle, TWISTS } from '../../src/lib/domain/throttle';

const uid = 'discord_100000000000000001';
const other = 'discord_100000000000000002';
const path = `groups/lunch/gacha/${uid}`;
const first = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';
/** 23:30 on 28 December in Vietnam, still the 28th in UTC; half an hour later it is the 29th only in Vietnam. */
const lateEvening = new Date('2026-12-28T16:30:00Z');
const afterMidnight = new Date('2026-12-28T17:00:00Z');

function fixture() {
	const documents = new Map<string, object>([
		['groups/lunch', { id: 'lunch', version: 7 }],
		[`groups/lunch/members/${uid}`, { id: uid, active: true, role: 'member' }],
		[`groups/lunch/members/${other}`, { id: other, active: false, role: 'member' }]
	]);
	const written: string[] = [];
	let queue: Promise<unknown> = Promise.resolve();
	const store = {
		get: async (key: string) => structuredClone(documents.get(key) ?? null),
		write: (key: string, value: object) => ({ path: key, value }),
		// One at a time, as serializable transactions behave after their retries.
		transaction: (operation: (tx: string, writes: Write[]) => Promise<unknown>) => {
			const run = queue.then(async () => {
				const writes: Write[] = [];
				const result = await operation('tx', writes);
				for (const write of writes)
					if ('value' in write) {
						documents.set(write.path, structuredClone(write.value));
						written.push(write.path);
					}
				return result;
			});
			queue = run.catch(() => {});
			return run;
		}
	} as unknown as DataStore;
	return { store, documents, written };
}

describe('gacha on the server', () => {
	it('pays a day once, however many tabs ask at the same time', async () => {
		const { store, written } = fixture();
		const replies = await Promise.all([1, 2, 3].map(() => gachaCheckIn(store, 'lunch', uid, lateEvening)));
		const reward = STREAK_REWARDS[0] + FIRST_CHECK_IN_BONUS;
		expect(replies.map((reply) => reply.reward)).toEqual([reward, 0, 0]);
		expect(replies.map((reply) => reply.state.rolls)).toEqual([reward, reward, reward]);
		expect(written).toEqual([path]);
	});

	it('takes the date from the server clock in Vietnam', async () => {
		const { store } = fixture();
		await gachaCheckIn(store, 'lunch', uid, lateEvening);
		const next = await gachaCheckIn(store, 'lunch', uid, afterMidnight);
		expect(next.state.checkIns).toEqual(['2026-12-28', '2026-12-29']);
		expect(next.reward).toBe(STREAK_REWARDS[1]);
	});

	it('spends rolls once per request id and returns the same cards to a retry', async () => {
		const { store } = fixture();
		await gachaCheckIn(store, 'lunch', uid, lateEvening);
		const [one, retry] = await Promise.all(
			[1, 2].map(() => gachaPull(store, 'lunch', uid, { count: 10, requestId: first }, lateEvening))
		);
		expect(one.pulled).toHaveLength(10);
		expect(retry).toEqual(one);
		expect(one.state).toMatchObject({ rolls: 1, totalRolls: 10 });
		expect(one.state).not.toHaveProperty('lastPull');
		const next = await gachaPull(store, 'lunch', uid, { count: 1, requestId: second }, lateEvening);
		expect(next.state).toMatchObject({ rolls: 0, totalRolls: 11 });
	});

	it('remembers prized dogs across pulls and shows them on the profile', async () => {
		const { store } = fixture();
		await gachaCheckIn(store, 'lunch', uid, lateEvening);
		// The rolls pick the rank, then the card, then the printing: the first Ultra Rare, in the rarest printing.
		const prized = CARDS.find((card) => card.rank === 'UR')!;
		expect(prized.kind).toBe('dog');
		const rolls = [0.999999, 0, 0.999999];
		const reply = await gachaPull(store, 'lunch', uid, { count: 1, requestId: first }, lateEvening, () =>
			rolls.shift()!
		);
		const expected = [{ cardId: prized.id, finish: 'prism', date: '2026-12-28' }];
		expect(reply.state.history).toEqual(expected);
		// Rolls 0, 0, 0 give the first plain Common, which is not worth remembering.
		await gachaPull(store, 'lunch', uid, { count: 1, requestId: second }, afterMidnight, () => 0);
		expect((await readGachaProfile(store, 'lunch', uid, uid, afterMidnight)).history).toEqual(expected);
	});

	it('refuses to spend rolls that are not there and writes nothing', async () => {
		const { store, written } = fixture();
		await expect(gachaPull(store, 'lunch', uid, { count: 1, requestId: first })).rejects.toMatchObject({
			status: 409
		});
		expect(written).toEqual([]);
	});

	it.each([
		{ count: 2, requestId: first },
		{ count: -10, requestId: first },
		{ count: 1, requestId: 'x' },
		{ count: 1, requestId: first, rolls: 99 },
		{ count: 1, requestId: first, date: '2030-01-01' }
	])('rejects a request that tries to say more than it may: %o', async (input) => {
		const { store } = fixture();
		await gachaCheckIn(store, 'lunch', uid, lateEvening);
		await expect(gachaPull(store, 'lunch', uid, input)).rejects.toThrow();
	});

	it('is closed to inactive members and strangers', async () => {
		const { store } = fixture();
		for (const id of [other, 'discord_100000000000000009']) {
			await expect(readGacha(store, 'lunch', id)).rejects.toMatchObject({ status: 403 });
			await expect(gachaCheckIn(store, 'lunch', id)).rejects.toMatchObject({ status: 403 });
		}
	});

	it('writes only its own document and leaves the group version alone', async () => {
		const { store, documents, written } = fixture();
		await gachaCheckIn(store, 'lunch', uid, lateEvening);
		await gachaPull(store, 'lunch', uid, { count: 1, requestId: first }, lateEvening);
		expect(new Set(written)).toEqual(new Set([path]));
		expect(documents.get('groups/lunch')).toEqual({ id: 'lunch', version: 7 });
	});

	describe('hanging cards on a profile', () => {
		const dogs = CARDS.filter((card) => card.kind === 'dog');
		const mine = { cardId: dogs[0].id, finish: 'foil' as const };
		function owner() {
			const setup = fixture();
			setup.documents.set(path, {
				...emptyGachaState(),
				rolls: 3,
				cards: { [mine.cardId]: { first: '2026-12-20', copies: { foil: 1 } } },
				lastPull: { id: first, pulled: [] }
			});
			return setup;
		}

		it('saves owned cards, keeps them through later pulls, and shows them to the group', async () => {
			const { store, documents, written } = owner();
			const reply = await gachaHang(store, 'lunch', uid, { cards: [mine] }, lateEvening);
			expect(reply.state).toMatchObject({ rolls: 3, showcase: [mine] });
			expect(reply.state).not.toHaveProperty('lastPull');
			expect(documents.get(path)).toHaveProperty('lastPull');
			await gachaCheckIn(store, 'lunch', uid, lateEvening);
			await gachaPull(store, 'lunch', uid, { count: 1, requestId: second }, lateEvening);
			expect(new Set(written)).toEqual(new Set([path]));

			documents.set(`groups/lunch/members/${other}`, { id: other, active: true, role: 'member' });
			const profile = await readGachaProfile(store, 'lunch', other, uid, lateEvening);
			expect(profile).toMatchObject({ showcase: [mine], streak: 1, checkInDays: 1 });
			expect(profile).not.toHaveProperty('rolls');
			expect(profile).not.toHaveProperty('cards');
		});

		it('takes every card down', async () => {
			const { store } = owner();
			await gachaHang(store, 'lunch', uid, { cards: [mine] });
			expect((await gachaHang(store, 'lunch', uid, { cards: [] })).state.showcase).toEqual([]);
		});

		it.each([
			{ cards: [{ ...mine, finish: 'prism' }] },
			{ cards: [{ cardId: dogs[1].id, finish: 'plain' }] },
			{ cards: [mine, mine] },
			{ cards: [{ ...mine, finish: 'gold' }] },
			{ cards: [mine], uid: other },
			{}
		])('refuses cards the member does not own and malformed requests: %o', async (input) => {
			const { store, written } = owner();
			await expect(gachaHang(store, 'lunch', uid, input)).rejects.toThrow();
			expect(written).toEqual([]);
		});

		it('hides profiles from people outside the group and unknown members from everyone', async () => {
			const { store } = owner();
			await expect(readGachaProfile(store, 'lunch', other, uid)).rejects.toMatchObject({ status: 403 });
			await expect(gachaHang(store, 'lunch', other, { cards: [] })).rejects.toMatchObject({ status: 403 });
			await expect(readGachaProfile(store, 'lunch', uid, 'discord_9')).rejects.toMatchObject({ status: 404 });
		});

		it('serves a member who never opened the gacha as an empty board', async () => {
			const { store } = fixture();
			expect(await readGachaProfile(store, 'lunch', uid, other)).toMatchObject({ showcase: [], owned: 0 });
		});

		it('routes profile reads and saves', async () => {
			const { store } = owner();
			const post = new Request('http://localhost/', {
				method: 'POST',
				body: JSON.stringify({ cards: [mine] })
			});
			await gachaRoute(store, 'lunch', uid, 'showcase', post);
			const get = new Request('http://localhost/');
			expect(await gachaRoute(store, 'lunch', uid, uid, get)).toMatchObject({ showcase: [mine] });
		});
	});

	it('answers unknown actions and methods with 404', async () => {
		const { store } = fixture();
		const get = new Request('http://localhost/');
		await expect(gachaRoute(store, 'lunch', uid, 'check-in', get)).rejects.toMatchObject({ status: 404 });
		await expect(gachaRoute(store, 'lunch', uid, 'rolls', get)).rejects.toMatchObject({ status: 404 });
	});
});

describe('throttle', () => {
	const run = (held: boolean, ms: number, from = idleThrottle) => {
		let state = from;
		for (let t = 0; t < ms; t += 20) state = stepThrottle(state, held, 20);
		return state;
	};

	it('needs several twists: one long hold never reaches full power', () => {
		expect(run(true, 10_000).power).toBeLessThan(0.6);
		expect(stepThrottle(run(true, 10_000), false, 20).launched).toBe(false);
	});

	it('launches on the release after the last twist fills up', () => {
		let state = idleThrottle;
		for (let twist = 1; twist < TWISTS; twist++) state = run(false, 200, run(true, 1500, state));
		state = run(true, 1500, state);
		expect(state).toMatchObject({ power: 1, launched: false });
		expect(stepThrottle(state, false, 20).launched).toBe(true);
	});

	it('cools down to idle when left alone', () => {
		expect(run(false, 10_000, run(true, 1000))).toEqual(idleThrottle);
	});
});

describe('badges on the server', () => {
	it('pins badges without touching rolls, cards or the board', async () => {
		const { store, documents, written } = fixture();
		await gachaCheckIn(store, 'lunch', uid, lateEvening);
		const before = documents.get(path);
		const reply = await gachaPinBadges(store, 'lunch', uid, { badges: ['meals', 'pho'] }, lateEvening);
		expect(reply.state.badges).toEqual(['meals', 'pho']);
		expect(documents.get(path)).toEqual({ ...before, badges: ['meals', 'pho'] });
		await gachaPull(store, 'lunch', uid, { count: 1, requestId: first }, lateEvening);
		expect(documents.get(path)).toMatchObject({ badges: ['meals', 'pho'], totalRolls: 1 });
		expect(new Set(written)).toEqual(new Set([path]));
	});

	it.each([
		{ badges: ['meals', 'meals'] },
		{ badges: ['a', 'b', 'c', 'd', 'e', 'f'] },
		{ badges: ['../meals'] },
		{ badges: ['meals'], uid: other },
		{}
	])('refuses malformed pins: %o', async (input) => {
		const { store, written } = fixture();
		await expect(gachaPinBadges(store, 'lunch', uid, input)).rejects.toThrow();
		expect(written).toEqual([]);
	});

	it('announces each level once, however many tabs ask at the same time', async () => {
		const { store, documents, written } = fixture();
		const ask = (levels: Record<string, number>) => gachaSeeBadges(store, 'lunch', uid, { levels });
		const replies = await Promise.all([ask({ meals: 2, pho: 1 }), ask({ meals: 2, pho: 1 })]);
		expect(replies.map(({ fresh }) => fresh)).toEqual([{ meals: 2, pho: 1 }, {}]);
		expect((await ask({ meals: 3, pho: 1 })).fresh).toEqual({ meals: 3 });
		// A level lost to an undone bill and earned again is not news.
		expect((await ask({ meals: 1 })).fresh).toEqual({});
		expect(documents.get(path)).toMatchObject({ badgesSeen: { meals: 3, pho: 1 } });
		expect(written).toHaveLength(2);
	});

	it('refuses impossible levels and people outside the group', async () => {
		const { store, written } = fixture();
		await expect(gachaSeeBadges(store, 'lunch', uid, { levels: { meals: 6 } })).rejects.toThrow();
		await expect(gachaSeeBadges(store, 'lunch', other, { levels: { meals: 1 } })).rejects.toMatchObject({
			status: 403
		});
		await expect(gachaPinBadges(store, 'lunch', other, { badges: [] })).rejects.toMatchObject({
			status: 403
		});
		expect(written).toEqual([]);
	});

	it('shows the group pins and totals, never the collection or what was announced', async () => {
		const { store, documents } = fixture();
		documents.set(path, {
			...emptyGachaState(),
			checkIns: ['2026-12-20', '2026-12-21', '2026-12-25'],
			totalRolls: 3,
			cards: { [CARDS[0].id]: { first: '2026-12-20', copies: { plain: 2, foil: 1 } } },
			badges: ['rolls'],
			badgesSeen: { rolls: 1 }
		});
		const profile = await readGachaProfile(store, 'lunch', uid, uid, lateEvening);
		expect(profile).toMatchObject({
			badges: ['rolls'],
			cardStats: { rolls: 3, cards: 1, duplicate: 3, foil: 1, printings: 2, bestStreak: 2, comebacks: 1 }
		});
		expect(profile).not.toHaveProperty('cards');
		expect(profile).not.toHaveProperty('badgesSeen');
	});
});

describe('check-ins from before the Christmas rolls were live', () => {
	const eve = new Date('2026-12-24T01:00:00Z');
	const christmasDay = new Date('2026-12-25T01:00:00Z');
	/** Checked in from the 22nd to the 24th on the old Worker: 11 + 1 + 2 rolls, three of them spent. */
	const early = () => ({
		...emptyGachaState(),
		checkIns: ['2026-12-22', '2026-12-23', '2026-12-24'],
		rolls: 11,
		totalRolls: 3
	});

	it('pays the missing 50 and 10 more for the trouble, once, on the next visit', async () => {
		const { store, documents } = fixture();
		documents.set(path, early());
		const seen = await readGacha(store, 'lunch', uid, eve);
		expect(seen.state.rolls).toBe(71);
		expect(seen.state.makeup).toEqual(['2026-12-24']);
		// Reading writes nothing and asking again adds nothing.
		expect((await readGacha(store, 'lunch', uid, eve)).state.rolls).toBe(71);
		expect(documents.get(path)).toEqual(early());

		const { state } = await gachaPull(store, 'lunch', uid, { count: 10, requestId: first }, eve);
		expect([state.rolls, state.totalRolls]).toEqual([61, 13]);
		expect((await readGacha(store, 'lunch', uid, eve)).state.rolls).toBe(61);
		const again = await gachaPull(store, 'lunch', uid, { count: 10, requestId: second }, eve);
		expect(again.state.rolls).toBe(51);
		expect((await gachaCheckIn(store, 'lunch', uid, eve)).reward).toBe(0);
	});

	it('goes on as usual the next day, and is still there after the event', async () => {
		const { store, documents } = fixture();
		documents.set(path, early());
		const next = await gachaCheckIn(store, 'lunch', uid, christmasDay);
		expect(next.reward).toBe(STREAK_REWARDS[3] + 50);
		expect(next.state.rolls).toBe(71 + STREAK_REWARDS[3] + 50);
		documents.set(path, early());
		const late = await readGacha(store, 'lunch', uid, new Date('2026-12-30T01:00:00Z'));
		expect(late.state.rolls).toBe(71);
	});

	it('owes nothing to whoever got the 50, came on another day or never came', async () => {
		const { store, documents } = fixture();
		expect((await readGacha(store, 'lunch', uid, eve)).state).toEqual(emptyGachaState());
		for (const time of [eve, christmasDay, new Date('2026-12-26T01:00:00Z')])
			await gachaCheckIn(store, 'lunch', uid, time);
		await gachaPull(store, 'lunch', uid, { count: 10, requestId: first }, christmasDay);
		const saved = documents.get(path) as ReturnType<typeof early>;
		expect(saved.rolls + saved.totalRolls).toBe(FIRST_CHECK_IN_BONUS + 1 + 1 + 2 + 2 * 50);
		expect((await readGacha(store, 'lunch', uid, christmasDay)).state).not.toHaveProperty('makeup');

		// A broken streak counts from one again.
		const before = {
			...early(),
			checkIns: ['2026-12-20', '2026-12-22', '2026-12-23'],
			rolls: 12,
			totalRolls: 0
		};
		documents.set(path, before);
		expect((await readGacha(store, 'lunch', uid, eve)).state).toEqual(before);
	});

	it('survives another change saved first, such as a card hung on the profile', async () => {
		const { store, documents } = fixture();
		documents.set(path, early());
		const pinned = await gachaPinBadges(store, 'lunch', uid, { badges: [] }, eve);
		expect(pinned.state.rolls).toBe(71);
		expect((await gachaHang(store, 'lunch', uid, { cards: [] }, eve)).state.rolls).toBe(71);
		expect((await readGacha(store, 'lunch', uid, eve)).state.rolls).toBe(71);
	});
});
