import { z } from 'zod';
import { addBox } from '../../../src/lib/domain/farm/boxes';
import { HOUR_MS } from '../../../src/lib/domain/farm/config';
import { PARTY, RECIPES, cook, recipeKeys } from '../../../src/lib/domain/farm/food';
import { spend } from '../../../src/lib/domain/farm/income';
import { fodderPoints } from '../../../src/lib/domain/farm/smash';
import { ERAS, TEMPLE_GOALS, WALLS, openWalls } from '../../../src/lib/domain/farm/style';
import type { BoxKind, RecipeId } from '../../../src/lib/domain/farm/types';
import { DomainError } from '../../../src/lib/domain/ledger';
import { action, cardCounts, checkKey, needLevel, weekOf, type Action, type Turn } from './store';

/** Points on the shared table that bring everyone who gave something a box. */
const FEAST_GOALS: { points: number; box: BoxKind }[] = [
	{ points: 15, box: 'plain' },
	{ points: 35, box: 'good' },
	{ points: 70, box: 'great' }
];

async function startParty(turn: Turn) {
	const { me, now } = turn;
	const week = weekOf(now);
	if ((await turn.group()).party?.week === week)
		throw new DomainError('Tuần này cả nhóm đã có tiệc sinh nhật rồi.', 409);
	const until = now + PARTY.hours * HOUR_MS;
	await turn.changeGroup((group) => ({ ...group, party: { until, week } }));
	await turn.feed({ type: 'feed-party', who: me.uid });
	// Boosts have no start of their own, so every farm is brought up to now first.
	for (const guest of await turn.load(await turn.others(me.uid))) {
		await turn.advance(guest);
		guest.farm = {
			...guest.farm,
			buffs: [...guest.farm.buffs, { kind: 'income', value: PARTY.value, until }]
		};
	}
}

const cookRecipe = action(z.object({ recipe: z.string().max(40) }).strict(), async (turn, { recipe }) => {
	const { me, now } = turn;
	if (!Object.hasOwn(RECIPES, recipe))
		throw new DomainError('Không nhận ra thực đơn này. Vui lòng tải lại trang.');
	const id = recipe as RecipeId;
	const keys = recipeKeys(me.cards, me.farm, id);
	if (!keys) throw new DomainError('Chưa đủ bản trùng của ba món này.', 409);
	if (id === 'birthday') await startParty(turn);
	me.give(
		keys.map((key) => ({ key, count: 1 })),
		'eaten'
	);
	me.farm = cook(me.farm, id, now);
	me.note({ tab: 'farm', type: 'cook', event: id });
});

const feast = action(z.object({ cards: cardCounts.min(1) }).strict(), async (turn, { cards }) => {
	const { me } = turn;
	if (cards.some(({ key }) => checkKey(key).card.kind !== 'food'))
		throw new DomainError('Bàn tiệc chung chỉ nhận thẻ đồ ăn.');
	me.give(cards, 'eaten');
	const added = fodderPoints(cards);
	me.note({ tab: 'farm', type: 'feast', value: added });
	const { feast } = await turn.group();
	const points = { ...feast.points, [me.uid]: (feast.points[me.uid] ?? 0) + added };
	const total = Object.values(points).reduce((sum, value) => sum + value, 0);
	const reached = FEAST_GOALS.filter((goal) => total >= goal.points);
	const paid = new Set(feast.paid);
	const waiting = Object.keys(points).filter((uid) =>
		reached.some((goal) => !paid.has(`${uid}:${goal.points}`))
	);
	for (const guest of await turn.load(waiting))
		for (const goal of reached) {
			const mark = `${guest.uid}:${goal.points}`;
			if (paid.has(mark)) continue;
			paid.add(mark);
			guest.farm = addBox(guest.farm, goal.box);
			guest.note({ tab: 'farm', type: 'feast-prize', event: goal.box });
		}
	await turn.changeGroup((group) => ({ ...group, feast: { ...feast, points, paid: [...paid] } }));
	return { points: added, total };
});

const temple = action(
	z.object({ bones: z.number().int().min(1).max(1_000_000_000) }).strict(),
	async (turn, { bones }) => {
		const { me } = turn;
		me.farm = spend(me.farm, 'temple', bones);
		me.note({ tab: 'farm', type: 'temple', bones: -bones });
		const before = (await turn.group()).temple;
		const total = before + bones;
		await turn.changeGroup((group) => ({ ...group, temple: total }));
		for (const goal of TEMPLE_GOALS)
			if (before < goal && total >= goal) await turn.feed({ type: 'feed-temple', value: goal });
		return { temple: total };
	}
);

/** `era` null follows the level again; a missing `wall` stays as it is. */
const era = action(
	z.object({ era: z.number().int().nullable(), wall: z.string().max(40).nullable().optional() }).strict(),
	async (turn, { era, wall }) => {
		const { me } = turn;
		if (era !== null && era !== me.farm.era) {
			const scene = ERAS.find(({ id }) => id === era);
			if (!scene) throw new DomainError('Không nhận ra cảnh này. Vui lòng tải lại trang.');
			needLevel(me.farm, 'era', 'Đổi cảnh trại');
			if (scene.from > me.farm.level) throw new DomainError('Trại chưa tới thời kỳ này.', 409);
		}
		if (wall && wall !== me.farm.wall) {
			if (!WALLS.some(({ id }) => id === wall))
				throw new DomainError('Không nhận ra cảnh này. Vui lòng tải lại trang.');
			if (!openWalls((await turn.group()).temple).some(({ id }) => id === wall))
				throw new DomainError('Đình làng cún chưa góp đủ để mở cảnh này.', 409);
		}
		me.farm = { ...me.farm, era, wall: wall === undefined ? me.farm.wall : wall };
		me.note({ tab: 'farm', type: 'era' });
	}
);

export const groupActions: Record<string, Action> = { cook: cookRecipe, feast, temple, era };
