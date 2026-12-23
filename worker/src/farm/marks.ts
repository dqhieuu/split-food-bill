import type { GachaState } from '../../../src/lib/domain/check-in';
import { held, keyOf } from '../../../src/lib/domain/farm/cards';
import type { Loss, Marks } from '../../../src/lib/domain/farm/marks';
import type { CardKey } from '../../../src/lib/domain/farm/types';
import type { Member } from '../../../src/lib/domain/types';
import type { DataStore } from '../store';
import { WEEK_MS, complete, gachaPath, type SavedFarm } from './store';

function lossOf(farm: SavedFarm, key: CardKey): Loss {
	const { stolen = 0, broken = 0 } = farm.cards[key] ?? {};
	if (!stolen || !broken) return stolen ? 'stolen' : broken ? 'broken' : 'gone';
	// Both happened, and the counts do not say which came last. Letters stop one week after the theft.
	const brokeAt = Math.max(
		0,
		...farm.smashes.flatMap((s) => (s.key === key && s.result === 'break' ? s.at : []))
	);
	const stolenAt = Math.max(0, ...farm.letters.flatMap((l) => (l.key === key ? l.until - WEEK_MS : [])));
	return brokeAt > stolenAt ? 'broken' : 'stolen';
}

/** Dogs that still hang on a profile although their owner lost the last copy. */
export async function readMarks(store: DataStore, groupId: string): Promise<Marks> {
	const members = await store.list<Member>(`groups/${groupId}/members`);
	const active = new Set(members.flatMap((member) => (member.active ? [member.id] : [])));
	const farms = (await store.list<SavedFarm>(`groups/${groupId}/farm`)).map(complete);
	// Without any card moved at the farm, whatever was hung is still held.
	const changed = farms.filter((farm) => active.has(farm.uid) && Object.keys(farm.cards).length);
	const cards = await store.getMany<GachaState>(changed.map((farm) => gachaPath(groupId, farm.uid)));
	const marks: Marks = {};
	for (const farm of changed) {
		const collection = cards.get(gachaPath(groupId, farm.uid));
		if (!collection) continue;
		const lost = (collection.showcase ?? [])
			.map(({ cardId, finish }) => keyOf(cardId, finish))
			.filter((key) => !held(collection, farm, key));
		if (lost.length) marks[farm.uid] = lost.map((key) => ({ key, how: lossOf(farm, key) }));
	}
	return marks;
}
