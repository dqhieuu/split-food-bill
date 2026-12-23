import { describe, expect, it } from 'vitest';
import { fireStep } from '../../src/lib/components/farm/fire';
import { emptyGachaState, type FinishId, type HungCard } from '../../src/lib/domain/check-in';
import { DAY_MS } from '../../src/lib/domain/farm/config';
import { newFarm } from '../../src/lib/domain/farm/layout';
import type { CardKey, CardMoves, FarmState } from '../../src/lib/domain/farm/types';
import { farmRoute } from '../../worker/src/farm';
import type { DataStore } from '../../worker/src/store';

const an = 'discord_100000000000000001';
const binh = 'discord_100000000000000002';
const chi = 'discord_100000000000000003';
const gone = 'discord_100000000000000004';
const now = Date.parse('2026-12-23T05:00:00Z');
const [dog, second, third, fourth] = [
	'cun-khoc-nhe:plain',
	'doge-sut-sui:plain',
	'cun-nup-cua:foil',
	'cun-bep-ma:plain'
] as CardKey[];

function group() {
	const documents = new Map<string, object>([['groups/lunch', { id: 'lunch', version: 7 }]]);
	for (const uid of [an, binh, chi, gone])
		documents.set(`groups/lunch/members/${uid}`, { id: uid, active: uid !== gone, role: 'member' });
	const asked: string[] = [];
	const refuse = () => {
		throw new Error('Reading must not write');
	};
	const store = {
		get: async (key: string) => {
			asked.push(key);
			return structuredClone(documents.get(key) ?? null);
		},
		getMany: async (keys: string[]) => {
			asked.push(`many ${keys.join(' ')}`);
			return new Map(keys.map((key) => [key, structuredClone(documents.get(key) ?? null)]));
		},
		list: async (path: string) => {
			asked.push(`list ${path}`);
			return [...documents.keys()]
				.filter((key) => key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/'))
				.map((key) => structuredClone(documents.get(key)));
		},
		write: refuse,
		delete: refuse,
		commit: refuse,
		transaction: refuse
	} as unknown as DataStore;

	return {
		documents,
		asked,
		/** A member with these copies rolled, all of them hung unless told otherwise, and these moves at the farm. */
		member(
			uid: string,
			rolled: Partial<Record<CardKey, number>>,
			moves: Partial<Record<CardKey, Partial<CardMoves>>>,
			{ hung = Object.keys(rolled) as CardKey[], farm = {} as Partial<FarmState> } = {}
		) {
			const gacha = emptyGachaState();
			for (const [key, count] of Object.entries(rolled)) {
				const [cardId, finish] = key.split(':') as [string, FinishId];
				gacha.cards[cardId] ??= { first: '2026-12-01', copies: {} };
				gacha.cards[cardId].copies[finish] = count;
			}
			gacha.showcase = hung.map((key) => {
				const [cardId, finish] = key.split(':');
				return { cardId, finish } as HungCard;
			});
			documents.set(`groups/lunch/gacha/${uid}`, gacha);
			documents.set(`groups/lunch/farm/${uid}`, { ...newFarm(uid, now), cards: moves, ...farm });
		},
		read: (uid = an, method = 'GET') =>
			farmRoute(
				store,
				'lunch',
				uid,
				'marks',
				new Request('https://farm.test', { method, ...(method === 'POST' && { body: '{}' }) }),
				new Date(now)
			)
	};
}

describe('marks on hung dogs', () => {
	it('tells how each lost dog was lost and nothing else', async () => {
		const g = group();
		g.member(
			binh,
			{ [dog]: 1, [second]: 1, [third]: 1, [fourth]: 2 },
			{
				[dog]: { stolen: 1 },
				[second]: { broken: 1 },
				[third]: { given: 1 },
				[fourth]: { stolen: 1 }
			},
			{ farm: { bones: 987_654, traps: ['banana'], thief: chi } as Partial<FarmState> }
		);
		expect(await g.read()).toEqual({
			marks: {
				[binh]: [
					{ key: dog, how: 'stolen' },
					{ key: second, how: 'broken' },
					{ key: third, how: 'gone' }
				]
			}
		});
	});

	it('shows the own losses too, but only of dogs that hang', async () => {
		const g = group();
		g.member(
			an,
			{ [dog]: 1, [second]: 1 },
			{ [dog]: { stolen: 1 }, [second]: { broken: 1 } },
			{ hung: [dog] }
		);
		expect(await g.read()).toEqual({ marks: { [an]: [{ key: dog, how: 'stolen' }] } });
	});

	it('takes the mark off once the dog is back', async () => {
		const g = group();
		g.member(binh, { [dog]: 1 }, { [dog]: { stolen: 1, got: 1 } });
		expect(await g.read()).toEqual({ marks: {} });
	});

	it('goes by the last loss when a dog was both stolen and broken', async () => {
		const g = group();
		const smashes = [{ at: now - DAY_MS, kind: 'smash' as const, key: dog, chance: 0.5, result: 'break' }];
		const letter = (at: number) => [{ key: dog, from: '', until: at + 7 * DAY_MS }];
		// Stolen, robbed back, then smashed to pieces.
		g.member(an, { [dog]: 1 }, { [dog]: { stolen: 1, got: 1, broken: 1 } }, { farm: { smashes } });
		// One copy broke, the other was stolen after that.
		g.member(
			binh,
			{ [dog]: 2 },
			{ [dog]: { stolen: 1, broken: 1 } },
			{ farm: { smashes, letters: letter(now - 1000) } }
		);
		g.member(
			chi,
			{ [dog]: 2 },
			{ [dog]: { stolen: 1, broken: 1 } },
			{ farm: { smashes, letters: letter(now - 2 * DAY_MS) } }
		);
		expect(await g.read()).toEqual({
			marks: {
				[an]: [{ key: dog, how: 'broken' }],
				[binh]: [{ key: dog, how: 'stolen' }],
				[chi]: [{ key: dog, how: 'broken' }]
			}
		});
	});

	it('leaves out members who left, and those without a farm or a board', async () => {
		const g = group();
		g.member(gone, { [dog]: 1 }, { [dog]: { stolen: 1 } });
		g.member(binh, { [dog]: 1 }, { [dog]: { stolen: 1 } });
		g.documents.delete(`groups/lunch/farm/${binh}`);
		g.member(chi, { [dog]: 1 }, { [dog]: { stolen: 1 } });
		g.documents.delete(`groups/lunch/gacha/${chi}`);
		expect(await g.read()).toEqual({ marks: {} });
	});

	it('answers active members only, and only to GET', async () => {
		const g = group();
		await expect(g.read(gone)).rejects.toMatchObject({ status: 403 });
		await expect(g.read('discord_100000000000000009')).rejects.toMatchObject({ status: 403 });
		await expect(g.read(an, 'POST')).rejects.toMatchObject({ status: 404 });
	});

	it('asks no more of the database than the street does', async () => {
		const g = group();
		g.member(binh, { [dog]: 1 }, { [dog]: { stolen: 1 } });
		g.member(chi, { [dog]: 1 }, {});
		await g.read();
		expect(g.asked).toEqual([
			'groups/lunch',
			`groups/lunch/members/${an}`,
			'list groups/lunch/members',
			'list groups/lunch/farm',
			`many groups/lunch/gacha/${binh}`
		]);
	});
});

describe('fire around a dog', () => {
	it('grows at every doubling of the plus level, without end', () => {
		expect([0, 1, 2, 3, 4, 7, 8, 15, 16, 31, 32].map(fireStep)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
		for (let step = 1; step <= 50; step++) {
			expect(fireStep(2 ** step)).toBe(step);
			expect(fireStep(2 ** step - 1)).toBe(step - 1);
		}
	});
});
