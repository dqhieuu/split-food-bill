import { z } from 'zod';
import { TIERS as BADGE_TIERS, memberBadges } from '../../../src/lib/domain/achievements';
import { cardStats } from '../../../src/lib/domain/card-stats';
import { FINISH_IDS } from '../../../src/lib/domain/check-in';
import {
	addBox,
	openBox,
	startClock,
	startClover,
	startFortune,
	startMagnet
} from '../../../src/lib/domain/farm/boxes';
import { held, keyOf, move, spare } from '../../../src/lib/domain/farm/cards';
import { DAY_MS, FEE_DAYS, UNLOCK } from '../../../src/lib/domain/farm/config';
import { eat, needsCopy, startFeed } from '../../../src/lib/domain/farm/food';
import { collect, earn, sellPrice, spend } from '../../../src/lib/domain/farm/income';
import { ITEMS, addItem, merge, takeItem } from '../../../src/lib/domain/farm/items';
import { setLayout } from '../../../src/lib/domain/farm/layout';
import { inDays, trophyPrice, upgradePrice } from '../../../src/lib/domain/farm/levels';
import { boil, lowHeat, lowNeed, potOdds, startPot } from '../../../src/lib/domain/farm/pot';
import { claimBadges } from '../../../src/lib/domain/farm/rewards';
import { itemPrice } from '../../../src/lib/domain/farm/shop';
import { barFill, fodderPoints, smash, smashOdds } from '../../../src/lib/domain/farm/smash';
import {
	COLLARS,
	DYES,
	HATS,
	namePrice,
	stylePrice,
	type StyleItem
} from '../../../src/lib/domain/farm/style';
import { swapChance, swapProblem } from '../../../src/lib/domain/farm/swap';
import type {
	CardKey,
	ItemId,
	LowReply,
	Pot,
	PotCard,
	PotReply,
	SmashReply,
	SwapReply
} from '../../../src/lib/domain/farm/types';
import { CARDS } from '../../../src/lib/domain/gacha';
import { DomainError } from '../../../src/lib/domain/ledger';
import {
	action,
	cardCounts,
	cardKey,
	checkKey,
	itemId,
	joinCounts,
	needLevel,
	nothing,
	requestId,
	today,
	type Action,
	type Player,
	type SavedFarm,
	type Turn
} from './store';

const cardIds = new Set(CARDS.map(({ id }) => id));
const FEED_FROM_PLUS = 8;
const WISHES = 20;
/** Most lines one big sale may take in the diary. */
const SALE_LINES = 10;

function needDog({ cards, farm }: Player, key: CardKey) {
	if (checkKey(key).card.kind !== 'dog') throw new DomainError('Việc này chỉ dành cho chó.');
	if (!held(cards, farm, key)) throw new DomainError('Bạn không còn giữ con chó này.', 409);
}

/* The farm */

const dogList = z.array(cardKey).max(400).optional();
const visit = action(nothing, () => undefined);

const collectBones = action(nothing, ({ me, now }) => {
	const { farm, bones, lost } = collect(me.farm, now);
	me.farm = farm;
	if (bones) me.note({ tab: 'farm', type: 'collect', bones });
	return { bones, lost };
});

const upgrade = action(z.object({ level: z.number().int() }).strict(), ({ me }, { level }) => {
	const price = upgradePrice(me.farm.level);
	if (price === null) throw new DomainError('Trại đã lên cấp cao nhất.', 409);
	if (level !== me.farm.level + 1) throw new DomainError('Cấp trại đã đổi. Vui lòng tải lại.', 409);
	me.farm = { ...spend(me.farm, 'upgrade', price), level };
	me.about['spend-upgrade'] = { value: level };
	me.note({ tab: 'farm', type: 'upgrade', value: level, bones: -price });
});

const layout = action(
	z
		.object({
			autoFill: z.boolean().optional(),
			dogs: dogList,
			pinned: dogList,
			home: dogList,
			allowed: dogList,
			guards: dogList,
			sniffer: cardKey.nullable().optional()
		})
		.strict(),
	({ me, now }, change) => {
		me.farm = setLayout(me.cards, me.farm, change, now);
		me.note({ tab: 'farm', type: 'layout' });
	}
);

const sell = action(z.object({ cards: cardCounts.min(1) }).strict(), ({ me }, { cards }) => {
	const sold = joinCounts(cards).map(({ key, count }) => ({
		key,
		count,
		bones: sellPrice(me.farm, key) * count
	}));
	me.give(sold, 'sold');
	const bones = sold.reduce((sum, card) => sum + card.bones, 0);
	const paid = earn(me.farm, 'sell', bones);
	if (paid.got < bones) throw new DomainError('Ví không chứa hết chỗ xương này. Hãy bán ít hơn.', 409);
	me.farm = paid.farm;
	for (const card of sold.sort((a, b) => b.bones - a.bones).slice(0, SALE_LINES))
		me.note({ tab: 'farm', type: 'sell', key: card.key, value: card.count, bones: card.bones });
	return { bones };
});

const claim = action(nothing, ({ me, history, now }) => {
	const badges = memberBadges(history!, me.uid, cardStats(me.cards));
	const { farm, claimed } = claimBadges(me.farm, badges, today(now));
	me.farm = farm;
	for (const { id, level, bones } of claimed) {
		const { levels } = badges.find(({ achievement }) => achievement.id === id)!.achievement;
		me.note({ tab: 'farm', type: 'badge', value: BADGE_TIERS.length - levels.length + level, bones });
	}
	return { claimed };
});

/* The bag */

/** Puts the name back where a mask had left it out. Older letters may come from another thief. */
export const revealThief = (farm: SavedFarm, thief: string): SavedFarm => ({
	...farm,
	thief: undefined,
	revenge: farm.revenge && { ...farm.revenge, on: thief },
	letters: farm.letters.map((letter) =>
		!letter.from && letter.until === farm.revenge?.until ? { ...letter, from: thief } : letter
	)
});

const setTrap = (farm: SavedFarm, item: ItemId): SavedFarm => {
	if (farm.traps.length >= (farm.level >= UNLOCK.trap2 ? 2 : 1))
		throw new DomainError('Cổng hết chỗ đặt bẫy.', 409);
	return { ...farm, traps: [...farm.traps, item] };
};

function apply({ me, now }: Turn, item: ItemId, key?: CardKey): SavedFarm {
	const { farm } = me;
	const points = ITEMS[item].points ?? 0;
	const tomorrow = now + DAY_MS;
	switch (item) {
		case 'banana':
		case 'sign':
		case 'lock':
			return setTrap(farm, item);
		case 'fence':
			return { ...farm, fenceUntil: tomorrow };
		case 'stone-dog':
			return { ...farm, wardUntil: Math.max(farm.wardUntil, tomorrow) };
		case 'mask':
			return { ...farm, maskUntil: tomorrow };
		case 'whistle':
		case 'drum':
			if (!farm.revenge) throw new DomainError('Bạn chưa có món nợ nào để đòi.', 409);
			if (farm.revengeBonus >= points)
				throw new DomainError('Lần trả thù kế tiếp đã có món bằng hoặc tốt hơn.', 409);
			return { ...farm, revengeBonus: points };
		case 'flyer':
			if (!farm.thief) throw new DomainError('Không có kẻ trộm giấu tên nào để tìm.', 409);
			me.note({ tab: 'raid', type: 'flyer', who: farm.thief, key: farm.revenge?.key });
			return revealThief(farm, farm.thief);
		case 'gps':
			if (!key) throw new DomainError('Vui lòng chọn một con chó để đeo vòng.');
			needDog(me, key);
			if (farm.revenge?.key === key)
				throw new DomainError('Con này vừa bị trộm, giờ đeo vòng thì muộn rồi.', 409);
			return { ...farm, gps: key };
		case 'feed':
			return startFeed(farm, now);
		case 'clover':
			return startClover(farm, now);
		case 'clock':
			return startClock(farm, now);
		case 'magnet':
			return startMagnet(farm, now);
		case 'fortune':
			return startFortune(farm);
		case 'shovel':
			return addBox(farm, 'plain');
		case 'dust':
		case 'big-dust':
		case 'core':
			return { ...farm, dust: farm.dust + points };
		case 'ball':
		case 'confetti':
		case 'paint':
			return farm;
		case 'keep-charm':
		case 'life-charm':
			throw new DomainError('Bùa chỉ dùng lúc đập, hãy chọn nó trong lò.');
		default:
			throw new DomainError('Món này chỉ mang theo khi đi trộm.');
	}
}

const use = action(z.object({ item: itemId, key: cardKey.optional() }).strict(), (turn, { item, key }) => {
	const { me } = turn;
	if (ITEMS[item].use === 'trap') needLevel(me.farm, 'trap1', 'Đồ giữ chó');
	me.farm = takeItem(me.farm, item);
	me.farm = apply(turn, item, key);
	me.note({ tab: 'farm', type: 'use', item, ...(item === 'gps' && { key }) });
	return { item };
});

const box = action(z.object({ requestId }).strict(), ({ me, now, random }) => {
	const { farm, item, kind, kept } = openBox(me.farm, now, random);
	me.farm = farm;
	me.note({ tab: 'farm', type: kept ? 'box' : 'box-lost', item, event: kind });
	return { item, kind, kept };
});

const mergeItems = action(
	z.object({ items: z.array(itemId).length(3), requestId }).strict(),
	({ me, random }, { items }) => {
		needLevel(me.farm, 'merge', 'Ghép vật phẩm');
		for (const item of items) me.farm = takeItem(me.farm, item);
		const item = merge(items, random);
		const { farm, kept } = addItem(me.farm, item);
		if (!kept) me.note({ tab: 'farm', type: 'box-lost', item });
		else me.note({ tab: 'farm', type: 'merge', item });
		me.farm = farm;
		return { item, kept };
	}
);

const buy = action(
	z.object({ slot: z.number().int().min(0).max(9), date: z.string().max(10) }).strict(),
	({ me, now }, { slot, date }) => {
		needLevel(me.farm, 'shop', 'Tiệm tạp hóa');
		const { shop, level } = me.farm;
		const item = shop.items[slot];
		if (date !== shop.date || date !== today(now) || !item)
			throw new DomainError('Tiệm đã đổi hàng. Vui lòng tải lại.', 409);
		if (shop.bought[slot]) throw new DomainError('Bạn đã mua món này rồi.', 409);
		const price = itemPrice(level, item);
		const { farm, kept } = addItem(spend(me.farm, 'shop', price), item);
		if (!kept) throw new DomainError('Túi đã đầy món này.', 409);
		me.farm = {
			...farm,
			shop: { ...shop, bought: shop.bought.map((done, index) => done || index === slot) }
		};
		me.note({ tab: 'farm', type: 'buy', item, bones: -price });
		return { item };
	}
);

const eatDish = action(z.object({ key: cardKey }).strict(), ({ me, now }, { key }) => {
	if (needsCopy(me.farm, key) && !spare(me.cards, me.farm, key))
		throw new DomainError('Chỉ dọn được món có bản trùng.', 409);
	me.farm = eat(me.farm, key, now);
	me.note({ tab: 'farm', type: 'eat', key });
});

/* The furnace */

const needForge = ({ farm }: Player) => needLevel(farm, 'forge', 'Lò đập phôi');
const keyOfCard = ({ cardId, finish }: PotCard) => keyOf(cardId, finish);
const isUltra = (card: PotCard) => checkKey(keyOfCard(card)).card.rank === 'UR';

const smashDog = action(
	z
		.object({
			key: cardKey,
			fodder: cardCounts,
			dust: z.number().int().min(0).max(1_000_000),
			keepCharm: z.boolean(),
			lifeCharm: z.boolean(),
			requestId
		})
		.strict(),
	async (turn, { key, fodder, dust, keepCharm, lifeCharm }): Promise<SmashReply> => {
		const { me, random } = turn;
		needForge(me);
		needDog(me, key);
		if (me.farm.guards.includes(key) || me.farm.sniffer === key)
			throw new DomainError('Con này đang làm việc. Cho nó về chuồng rồi hãy đập.', 409);
		if (fodder.some((card) => checkKey(card.key).card.kind !== 'dog'))
			throw new DomainError('Phôi phải là thẻ chó.');
		if (dust > me.farm.dust) throw new DomainError('Bạn không đủ vụn phôi.', 409);
		const points = fodderPoints(fodder) + dust;
		if (!points) throw new DomainError('Vui lòng bỏ phôi vào.');
		me.give(fodder, 'smashed');

		const { spice } = me.farm;
		const fee = inDays(me.farm.level, FEE_DAYS.smash);
		me.farm = { ...spend(me.farm, 'smash', fee), dust: me.farm.dust - dust };
		// The best dish already blocks both, so a charm would be wasted.
		if (keepCharm && !spice?.safe) me.farm = takeItem(me.farm, 'keep-charm');
		if (lifeCharm && !spice?.safe) me.farm = takeItem(me.farm, 'life-charm');
		const options = {
			fill: barFill(key, points),
			power: spice?.power,
			keepCharm: keepCharm || !!spice?.safe,
			lifeCharm: lifeCharm || !!spice?.safe
		};
		const from = me.farm.plus[key] ?? 0;
		const odds = smashOdds(from + 1, options);
		const { outcome, to } = smash(from, options, random());

		const { [key]: _, ...plus } = me.farm.plus;
		me.farm = {
			...me.farm,
			plus: to ? { ...plus, [key]: to } : plus,
			best: Math.max(me.farm.best, to),
			spice: spice && spice.left > 1 ? { ...spice, left: spice.left - 1 } : null
		};
		me.record({ kind: 'smash', key, chance: odds.up, result: outcome });
		me.note({
			tab: 'forge',
			type: `smash-${outcome}`,
			key,
			value: from + 1,
			chance: odds.up,
			bones: -fee
		});
		if (outcome === 'up' && to >= FEED_FROM_PLUS)
			await turn.feed({ type: 'feed-plus', who: me.uid, key, value: to });
		if (outcome === 'break') {
			me.farm = move(me.farm, key, 'broken');
			if (me.farm.gps === key) me.farm = { ...me.farm, gps: null };
			if (['SSR', 'UR'].includes(checkKey(key).card.rank))
				await turn.feed({ type: 'feed-broken', who: me.uid, key, value: from });
		}
		return { outcome, from, to, odds };
	}
);

async function boilPot(turn: Turn, pot: Pot, keep: number[]): Promise<PotReply> {
	const { me, random } = turn;
	const reply = boil(pot, keep, random);
	me.farm = { ...me.farm, pot: reply.pot };
	for (const card of reply.taken) me.farm = move(me.farm, keyOfCard(card), 'got');
	const { results, taken } = reply;
	if (results.length) {
		const burnt = results.filter(({ after }) => after.burnt).length;
		const risen = results.length - burnt;
		const chance =
			results.reduce((sum, { before }) => sum + 1 - potOdds(before, pot.size).burn, 0) / results.length;
		me.record({ kind: 'pot', chance, result: `${risen}/${results.length}` });
		me.note({ tab: 'forge', type: 'pot-boil', value: risen, chance });
		if (burnt) me.note({ tab: 'forge', type: 'pot-burn', value: burnt });
		for (const { before, after } of results)
			if (!after.burnt && isUltra(after) && !isUltra(before))
				await turn.feed({ type: 'feed-ur', who: me.uid, key: keyOfCard(after) });
	}
	if (taken.length) me.note({ tab: 'forge', type: 'pot-take', value: taken.length });
	return reply;
}
function needPot({ farm }: Player): Pot {
	if (!farm.pot) throw new DomainError('Nồi đang trống. Vui lòng tải lại.', 409);
	return farm.pot;
}

const pot = action(
	z
		.object({
			cards: z
				.array(
					z
						.object({ cardId: z.string().max(100), finish: z.enum(FINISH_IDS) })
						.strict()
						.transform((card) => {
							checkKey(keyOfCard(card));
							return card;
						})
				)
				.min(1)
				.max(2000),
			requestId
		})
		.strict(),
	(turn, { cards }) => {
		const { me } = turn;
		needForge(me);
		if (me.farm.pot) throw new DomainError('Nồi đang đun dở. Vớt ra rồi hãy nấu nồi mới.', 409);
		me.give(
			cards.map((card) => ({ key: keyOfCard(card), count: 1 })),
			'smashed'
		);
		me.note({ tab: 'forge', type: 'pot-start', value: cards.length });
		return boilPot(
			turn,
			startPot(cards),
			cards.map((_, index) => index)
		);
	}
);
const boilAgain = action(
	z.object({ keep: z.array(z.number().int().min(0)).max(2000), requestId }).strict(),
	(turn, { keep }) => boilPot(turn, needPot(turn.me), keep)
);
const takeOut = action(z.object({ requestId }).strict(), (turn) => boilPot(turn, needPot(turn.me), []));

type PackedPot = {
	size: number;
	round: number;
	/** The different printings, so a card is one number: -1 for burnt. */
	cards: PotCard[];
	from: number[];
	to: number[];
	taken: number[];
};
/** A pot may hold 2000 cards and the last ten replies stay in the farm, so they are kept short. */
export function packPot({ pot, results, taken }: PotReply): PackedPot {
	const places = new Map<string, number>();
	const cards: PotCard[] = [];
	const place = (card: PotCard) => {
		const key = keyOfCard(card);
		if (!places.has(key)) places.set(key, cards.push({ cardId: card.cardId, finish: card.finish }) - 1);
		return places.get(key)!;
	};
	return {
		size: pot?.size ?? 0,
		round: pot?.round ?? 0,
		from: results.map(({ before }) => place(before)),
		to: results.map(({ after }) => (after.burnt ? -1 : place(after))),
		taken: taken.map(place),
		cards
	};
}
export function unpackPot({ size, round, cards, from, to, taken }: PackedPot): PotReply {
	const results = from.map((before, index) => ({
		before: cards[before],
		after: to[index] < 0 ? { ...cards[before], burnt: true } : cards[to[index]]
	}));
	const left = results.flatMap(({ after }) => (after.burnt ? [] : [after]));
	return {
		pot: size ? { size, round, cards: left } : null,
		results,
		taken: taken.map((index) => cards[index])
	};
}

const low = action(
	z
		.object({
			key: cardKey,
			count: z.number().int().min(1).max(2000),
			goal: z.enum(['rank', 'finish']),
			requestId
		})
		.strict(),
	async (turn, { key, count, goal }): Promise<LowReply> => {
		const { me, random } = turn;
		needForge(me);
		me.give([{ key, count }], 'smashed');
		const { card, finish } = checkKey(key);
		const from = { cardId: card.id, finish };
		const reply = lowHeat(from, count, goal, random);
		for (const made of reply.made) {
			me.farm = move(me.farm, keyOfCard(made), 'got');
			if (goal === 'rank' && isUltra(made))
				await turn.feed({ type: 'feed-ur', who: me.uid, key: keyOfCard(made) });
		}
		const chance = (count / lowNeed(from, goal)) % 1;
		me.record({ kind: 'low', key, chance, result: String(reply.made.length) });
		me.note({ tab: 'forge', type: 'low', key, value: reply.made.length, chance });
		return reply;
	}
);

const swap = action(
	z.object({ key: cardKey, fodder: cardCounts, requestId }).strict(),
	async (turn, { key, fodder }): Promise<SwapReply> => {
		const { me, random } = turn;
		needForge(me);
		const problem = swapProblem(fodder, key);
		if (problem) throw new DomainError(problem);
		me.give(fodder, 'smashed');
		const chance = swapChance(fodderPoints(fodder), key);
		const won = random() < chance;
		if (won) {
			me.farm = move(me.farm, key, 'got');
			if (checkKey(key).card.rank === 'UR') await turn.feed({ type: 'feed-ur', who: me.uid, key });
		}
		me.record({ kind: 'swap', key, chance, result: won ? 'won' : 'lost' });
		me.note({ tab: 'forge', type: won ? 'swap-won' : 'swap-lost', key, chance });
		return { won, chance, key };
	}
);

/* Showing off */

const wishes = action(
	z.object({ cards: z.array(z.string().max(100)).max(WISHES) }).strict(),
	({ me }, { cards }) => {
		if (cards.some((id) => !cardIds.has(id)))
			throw new DomainError('Không nhận ra thẻ này. Vui lòng tải lại trang.');
		me.farm = { ...me.farm, wishes: [...new Set(cards)] };
	}
);

/** An empty name takes the old one away for free. */
const name = action(
	z
		.object({
			key: cardKey,
			name: z
				.string()
				.trim()
				.max(24)
				.regex(/^\P{C}*$/u)
		})
		.strict(),
	({ me }, { key, name }) => {
		needLevel(me.farm, 'dress', 'Đặt tên cho chó');
		needDog(me, key);
		const { [key]: old, ...names } = me.farm.names;
		if ((old ?? '') === name) return;
		if (!name) {
			me.farm = { ...me.farm, names };
			return;
		}
		const price = namePrice(me.farm.level);
		me.farm = { ...spend(me.farm, 'dress', price), names: { ...names, [key]: name } };
		me.note({ tab: 'farm', type: 'name', key, bones: -price });
	}
);

const styleId = z.string().max(40).nullable().optional();
/** `null` takes a thing off for free, a missing one leaves it alone. */
const wear = action(
	z.object({ key: cardKey, hat: styleId, collar: styleId, dye: styleId }).strict(),
	({ me }, { key, ...change }) => {
		needLevel(me.farm, 'dress', 'Mặc đồ cho chó');
		needDog(me, key);
		if (change.dye) needLevel(me.farm, 'dye', 'Tiệm nhuộm lông');
		const shelves: Record<keyof typeof change, StyleItem[]> = { hat: HATS, collar: COLLARS, dye: DYES };
		const worn = { ...me.farm.wear[key] };
		const paid = { dress: 0, dye: 0 };
		for (const part of ['hat', 'collar', 'dye'] as const) {
			const id = change[part];
			if (id === undefined || id === (worn[part] ?? null)) continue;
			delete worn[part];
			if (id === null) continue;
			const thing = shelves[part].find((style) => style.id === id);
			if (!thing) throw new DomainError('Tiệm không có món này. Vui lòng tải lại trang.');
			worn[part] = id;
			paid[part === 'dye' ? 'dye' : 'dress'] += stylePrice(me.farm.level, thing);
		}
		const { [key]: _, ...others } = me.farm.wear;
		me.farm = { ...me.farm, wear: Object.keys(worn).length ? { ...others, [key]: worn } : others };
		for (const sink of ['dress', 'dye'] as const) {
			if (!paid[sink]) continue;
			me.farm = spend(me.farm, sink, paid[sink]);
			me.note({ tab: 'farm', type: sink, key, bones: -paid[sink] });
		}
	}
);

const trophy = action(nothing, ({ me }) => {
	needLevel(me.farm, 'trophy', 'Sao');
	const price = trophyPrice(me.farm.trophies);
	const trophies = me.farm.trophies + 1;
	me.farm = { ...spend(me.farm, 'trophy', price), trophies };
	me.note({ tab: 'farm', type: 'trophy', value: trophies, bones: -price });
});

export const playActions: Record<string, Action> = {
	visit,
	collect: collectBones,
	upgrade,
	layout,
	sell,
	claim,
	use,
	box,
	merge: mergeItems,
	buy,
	eat: eatDish,
	smash: smashDog,
	pot,
	boil: boilAgain,
	take: takeOut,
	low,
	swap,
	wishes,
	name,
	wear,
	trophy
};
