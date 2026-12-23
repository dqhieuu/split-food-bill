import { z } from 'zod';
import type { GachaState } from '../../../src/lib/domain/check-in';
import { emptyGachaState } from '../../../src/lib/domain/check-in';
import { heldKeys, move, spare } from '../../../src/lib/domain/farm/cards';
import { combine } from '../../../src/lib/domain/farm/chance';
import { CLOSED_AFTER, DAY_MS, FEE_DAYS, HOUR_MS } from '../../../src/lib/domain/farm/config';
import { raidEvent } from '../../../src/lib/domain/farm/events';
import { smells } from '../../../src/lib/domain/farm/food';
import { earn, spend } from '../../../src/lib/domain/farm/income';
import { ITEMS, TOOL_LIMIT, addItem, takeItem } from '../../../src/lib/domain/farm/items';
import { inDays } from '../../../src/lib/domain/farm/levels';
import { canRob, gateOf, guardPoints, playRaid, raidChance } from '../../../src/lib/domain/farm/raid';
import type { CardKey, Neighbour, RaidReply } from '../../../src/lib/domain/farm/types';
import { DomainError } from '../../../src/lib/domain/ledger';
import type { Member } from '../../../src/lib/domain/types';
import type { DataStore } from '../store';
import { MASKED } from './play';
import {
	WEEK_MS,
	action,
	cardKey,
	complete,
	gachaPath,
	itemId,
	requestId,
	today,
	type Action,
	type Player,
	type SavedFarm
} from './store';

const SHIELD_MS = 48 * HOUR_MS;
export const memberId = z.string().regex(/^[\w-]{1,100}$/);

/**
 * Hands the very copy that was out over, with its plus level. A spare that stays behind starts at +0. A thief who
 * already has a better one simply gets a spare.
 */
function handOver(owner: Player, thief: Player, key: CardKey) {
	const { [key]: plus = 0, ...left } = owner.farm.plus;
	owner.farm = { ...move(owner.farm, key, 'stolen'), plus: left };
	const best = Math.max(plus, thief.farm.plus[key] ?? 0);
	thief.farm = {
		...move(thief.farm, key, 'got'),
		plus: best ? { ...thief.farm.plus, [key]: best } : thief.farm.plus
	};
}

const fineAt = (level: number) => inDays(level, FEE_DAYS.raid);
/**
 * What the owner gets from a thief without a name. Half of the fine would tell the thief's level, so it is what the
 * owner's own level would bring, cut to whole tenths when the thief paid less. The rest is burnt.
 */
function hiddenShare(fine: number, ownerLevel: number): number {
	const own = Math.floor(fineAt(ownerLevel) / 2);
	return Math.floor((own * Math.min(10, Math.floor((10 * fine) / 2 / own))) / 10);
}

const raid = action(
	z
		.object({
			uid: memberId,
			key: cardKey,
			tools: z.array(itemId).max(TOOL_LIMIT),
			revenge: z.boolean(),
			/** The chance on the page, worked out from what anyone can see. */
			chance: z.number().min(0).max(1).optional(),
			requestId
		})
		.strict(),
	async (turn, { uid, key, tools, revenge, chance: promised = 0 }): Promise<RaidReply> => {
		const { me: thief, random } = turn;
		if (uid === thief.uid) throw new DomainError('Đây là trại của chính bạn.');
		if (tools.some((tool) => ITEMS[tool].use !== 'tool'))
			throw new DomainError('Món này không mang đi trộm được.');
		// Taken now, played later: a thief without the tools must not learn anything about the gate.
		const packed = tools.reduce<SavedFarm>((farm, tool) => takeItem(farm, tool), thief.farm);
		if (tools.includes('mask') && thief.farm.maskUntil > turn.now) throw new DomainError(MASKED, 409);
		const owner = await turn.visitee(uid);
		const { now } = turn;
		const refused = canRob(thief.farm, owner.farm, now, revenge);
		if (refused) throw new DomainError(refused, 409);
		if (revenge && thief.farm.revenge?.key !== key)
			throw new DomainError('Trả thù chỉ nhắm đúng con vừa mất.', 409);
		if (!owner.farm.dogs.includes(key))
			throw new DomainError('Con này không còn ngoài sân. Bạn vẫn còn lượt trộm.', 409);

		const plus = owner.farm.plus[key] ?? 0;
		const collar = thief.farm.gps === key ? ITEMS.gps.points! : 0;
		const trip = {
			tools,
			revenge: revenge ? combine(thief.farm.revengeBonus, collar) : 0,
			key,
			plus,
			thiefLevel: thief.farm.level,
			ownerLevel: owner.farm.level
		};
		// Only what the street shows is compared, so a refusal says nothing about traps or dishes at the gate.
		const open = raidChance({ guard: guardPoints(owner.farm), traps: [], fence: false, ...trip });
		if (open < promised - 1e-9)
			throw new DomainError('Nhà này vừa khó trộm hơn lúc bạn xem. Vui lòng xem lại tỉ lệ.', 409);
		await turn.advance(owner);
		const played = playRaid({ ...gateOf(owner.farm, now), ...trip }, random);
		const { won, event, before, chance, cancelled, safe } = played;
		const seen = { key, value: plus, chance, ...(event && { event }) };
		if (cancelled) {
			thief.note({ tab: 'raid', type: 'raid-cancelled', other: uid, ...seen });
			return { won, key, before, chance, event, bitten: false, fine: 0, cancelled };
		}

		thief.farm = tools.includes('mask') ? { ...packed, maskUntil: now + DAY_MS } : packed;
		const masked = thief.farm.maskUntil > now;
		const known = !masked || played.unmasked || smells(owner.farm, now);
		const who = known ? { who: thief.uid } : {};
		const used = tools.length ? { tools } : {};
		/** Exact odds and tools would tell who hides behind the mask. */
		const guessed = { ...who, ...seen, chance: Math.round(chance * 100) / 100, ...(known && used) };

		const date = today(now);
		const { raids, robbed } = thief.farm;
		thief.farm = {
			...thief.farm,
			raids: { date, count: raids.date === date ? raids.count + 1 : 1 },
			// Paying a debt back does not close the house for the week.
			robbed: revenge ? robbed : { ...robbed, [uid]: now },
			...(revenge && { revengeBonus: 0 })
		};
		if (played.gift) {
			const { farm, kept } = addItem(thief.farm, played.gift);
			thief.farm = farm;
			if (kept) thief.note({ tab: 'raid', type: 'raid-gift', item: played.gift });
		}
		const { guards } = owner.farm;
		// Traps and the drunk gate work on one thief only.
		owner.farm = { ...owner.farm, traps: [], drunkGate: false };

		let fine = 0;
		if (won) {
			handOver(owner, thief, key);
			if (revenge)
				thief.farm = {
					...thief.farm,
					revenge: null,
					letters: thief.farm.letters.filter((letter) => letter.key !== key)
				};
			const tracked = owner.farm.gps === key;
			const named = known || tracked;
			const until = now + WEEK_MS;
			owner.farm = {
				...owner.farm,
				shieldUntil: now + SHIELD_MS,
				revenge: { on: named ? thief.uid : '', key, until },
				thief: named ? undefined : thief.uid,
				letters: [...owner.farm.letters, { key, from: named ? thief.uid : '', until }]
			};
			thief.note({ tab: 'raid', type: revenge ? 'raid-revenge' : 'raid-won', other: uid, ...seen, ...used });
			owner.note({ tab: 'raid', type: 'robbed', ...guessed });
			if (tracked) owner.note({ tab: 'raid', type: 'gps', who: thief.uid, key });
			await turn.feed({
				type: revenge ? 'feed-revenge' : 'feed-robbed',
				...who,
				other: uid,
				key,
				value: plus
			});
			owner.arrange();
		} else {
			fine = safe ? 0 : Math.min(thief.farm.bones, fineAt(thief.farm.level));
			const share = known ? Math.floor(fine / 2) : hiddenShare(fine, owner.farm.level);
			thief.farm = spend(thief.farm, 'raid', fine);
			const paid = earn(owner.farm, 'bite', share);
			owner.farm = paid.farm;
			owner.about['earn-bite'] = who;
			thief.note({
				tab: 'raid',
				type: safe ? 'raid-escaped' : 'raid-lost',
				other: uid,
				...seen,
				...used,
				...(fine && { bones: -fine })
			});
			owner.note({ tab: 'raid', type: 'guarded', ...guessed, ...(!safe && { bones: paid.got }) });
			if (!safe) owner.note({ tab: 'raid', type: 'bite', ...who, ...(guards.length && { key: guards[0] }) });
		}
		if (masked && known) owner.note({ tab: 'raid', type: 'unmasked', who: thief.uid });
		const met = raidEvent(event);
		if (met?.review) owner.note({ tab: 'raid', type: 'review', ...who });
		if (met?.group) await turn.feed({ type: 'feed-event', ...who, event: met.id });
		return { won, key, before, chance, event, bitten: !won && !safe, fine, cancelled };
	}
);

export const raidActions: Record<string, Action> = { raid };

/** Everybody else's farm as anyone in the group may see it. Built field by field, so nothing private slips in. */
export async function readNeighbours(
	store: DataStore,
	groupId: string,
	uid: string,
	now: number
): Promise<Neighbour[]> {
	const members = await store.list<Member>(`groups/${groupId}/members`);
	const active = new Set(members.flatMap((member) => (member.active ? [member.id] : [])));
	const farms = (await store.list<SavedFarm>(`groups/${groupId}/farm`)).map(complete);
	const others = farms.filter((farm) => farm.uid !== uid && active.has(farm.uid));
	const cards = await store.getMany<GachaState>(others.map((farm) => gachaPath(groupId, farm.uid)));
	const robbed = farms.find((farm) => farm.uid === uid)?.robbed ?? {};
	return others.map((farm) => {
		const collection = cards.get(gachaPath(groupId, farm.uid)) ?? emptyGachaState();
		const again = (robbed[farm.uid] ?? 0) + WEEK_MS;
		return {
			uid: farm.uid,
			level: farm.level,
			dogs: farm.dogs.map((key) => ({
				key,
				plus: farm.plus[key] ?? 0,
				...(farm.names[key] && { name: farm.names[key] }),
				...(farm.wear[key] && { wear: farm.wear[key] })
			})),
			guards: farm.guards,
			era: farm.era,
			wall: farm.wall,
			// A farm behind a stone dog must not look open.
			shieldUntil: Math.max(farm.shieldUntil, farm.wardUntil),
			closed: now - farm.seenAt > CLOSED_AFTER,
			best: farm.best,
			trophies: farm.trophies,
			wishes: farm.wishes,
			spares: heldKeys(collection, farm).filter((key) => spare(collection, farm, key) > 0),
			robAgainAt: again > now ? again : 0
		};
	});
}
