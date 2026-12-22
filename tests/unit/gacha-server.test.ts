import { describe, expect, it } from 'vitest';
import { gachaCheckIn, gachaPull, gachaRoute, readGacha } from '../../worker/src/gacha';
import type { DataStore, Write } from '../../worker/src/store';
import { FIRST_CHECK_IN_BONUS, STREAK_REWARDS } from '../../src/lib/domain/check-in';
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
