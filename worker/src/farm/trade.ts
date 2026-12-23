import { z } from 'zod';
import { move, spare } from '../../../src/lib/domain/farm/cards';
import { FEE_DAYS, HOUR_MS, UNLOCK } from '../../../src/lib/domain/farm/config';
import { spend } from '../../../src/lib/domain/farm/income';
import { inDays } from '../../../src/lib/domain/farm/levels';
import type { CardKey, FarmState, Time, TradeOffer } from '../../../src/lib/domain/farm/types';
import { DomainError } from '../../../src/lib/domain/ledger';
import type { Member } from '../../../src/lib/domain/types';
import type { DataStore } from '../store';
import { memberId } from './raid';
import {
	Refusal,
	action,
	cardKey,
	checkKey,
	needLevel,
	today,
	type Action,
	type Player,
	type Turn
} from './store';

const OFFER_MS = 48 * HOUR_MS;
/** Offers a member may send a day. Each one writes in someone else's diary. */
const OFFERS_A_DAY = 10;
const tradesPath = (groupId: string) => `groups/${groupId}/farmTrades`;
const tradePath = (groupId: string, id: string) => `${tradesPath(groupId)}/${id}`;
const isOpen = (offer: TradeOffer, now: Time) => offer.state === 'open' && offer.expiresAt > now;

/** A date after today can only come from a clock that was ahead: that day is still the same one. */
const countOn = (counter: { date: string; count: number }, date: string) =>
	counter.date >= date ? counter.count : 0;
const countUp = (counter: { date: string; count: number }, date: string) => ({
	date: counter.date > date ? counter.date : date,
	count: countOn(counter, date) + 1
});
/** Trades a day: five from level 45. */
const mayTrade = (farm: FarmState, date: string) => countOn(farm.trades, date) < (farm.level >= 45 ? 5 : 3);

export async function readTrades(
	store: DataStore,
	groupId: string,
	uid: string,
	now: Time
): Promise<TradeOffer[]> {
	const [offers, members] = await Promise.all([
		store.list<TradeOffer>(tradesPath(groupId)),
		store.list<Member>(`groups/${groupId}/members`)
	]);
	const active = new Set(members.flatMap((member) => (member.active ? [member.id] : [])));
	return offers
		.filter(
			(offer) =>
				isOpen(offer, now) &&
				[offer.from, offer.to].includes(uid) &&
				active.has(offer.from) &&
				active.has(offer.to)
		)
		.sort((a, b) => b.createdAt - a.createdAt);
}

const offer = action(
	z.object({ to: memberId, give: cardKey, want: cardKey }).strict(),
	async (turn, { to, give, want }) => {
		const { me, store, groupId, tx, writes } = turn;
		needLevel(me.farm, 'trade', 'Trao đổi thẻ');
		if (to === me.uid) throw new DomainError('Không đổi thẻ với chính mình được.');
		const [mine, theirs] = [checkKey(give), checkKey(want)];
		if (give === want) throw new DomainError('Hai thẻ giống hệt nhau thì không cần đổi.');
		if (mine.card.rank !== theirs.card.rank || mine.finish !== theirs.finish)
			throw new DomainError('Chỉ đổi được hai thẻ cùng bậc và cùng kiểu in.');
		const friend = await turn.visitee(to);
		const { now } = turn;
		const date = today(now);
		if (!mayTrade(me.farm, date)) throw new DomainError('Hôm nay bạn đã hết lượt trao đổi.', 409);
		if (countOn(me.farm.offers, date) >= OFFERS_A_DAY)
			throw new DomainError('Hôm nay bạn gửi nhiều lời mời quá rồi. Mai gửi tiếp nhé.', 409);
		if (friend.farm.level < UNLOCK.trade) throw new DomainError('Trại bên kia chưa mở trao đổi thẻ.', 409);
		if (!spare(me.cards, me.farm, give)) throw new DomainError('Bạn không có bản trùng của thẻ này.', 409);
		if (!spare(friend.cards, friend.farm, want))
			throw new DomainError('Bên kia không còn bản trùng của thẻ này.', 409);

		const offers = await store.list<TradeOffer>(tradesPath(groupId), tx);
		// Nobody reads offers that are over, so the next one sweeps them up.
		for (const old of offers) if (!isOpen(old, now)) writes.push(store.delete(tradePath(groupId, old.id)));
		const same = (old: TradeOffer) =>
			old.from === me.uid && old.to === to && old.give === give && old.want === want;
		if (offers.some((old) => isOpen(old, now) && same(old)))
			throw new DomainError('Bạn đã gửi lời mời này rồi.', 409);

		const created: TradeOffer = {
			id: crypto.randomUUID(),
			from: me.uid,
			to,
			give,
			want,
			createdAt: now,
			expiresAt: now + OFFER_MS,
			state: 'open'
		};
		writes.push(store.write(tradePath(groupId, created.id), created));
		me.farm = { ...me.farm, offers: countUp(me.farm.offers, date) };
		me.note({ tab: 'farm', type: 'trade-offer', other: to, key: want, event: give });
		turn.release(friend);
		turn.tell(to, { tab: 'farm', type: 'trade-asked', who: me.uid, key: give, event: want });
		return { offer: created };
	}
);

/** Only the two people in an offer learn that it exists. */
async function findOffer({ store, tx, groupId, me, now }: Turn, id: string, role: 'from' | 'to') {
	const found = await store.get<TradeOffer>(tradePath(groupId, id), tx);
	if (!found || found[role] !== me.uid) throw new DomainError('Không tìm thấy lời mời này.', 404);
	if (!isOpen(found, now)) throw new DomainError('Lời mời này không còn hiệu lực.', 409);
	return found;
}
function close({ store, writes, groupId }: Turn, found: TradeOffer, state: TradeOffer['state']) {
	const closed = { ...found, state };
	writes.push(store.write(tradePath(groupId, found.id), closed));
	return { offer: closed };
}

const byId = z.object({ id: z.uuid() }).strict();

const accept = action(byId, async (turn, { id }) => {
	const { me } = turn;
	const found = await findOffer(turn, id, 'to');
	const { from, give, want } = found;
	needLevel(me.farm, 'trade', 'Trao đổi thẻ');
	const cancel = (message: string) => {
		close(turn, found, 'cancelled');
		turn.tell(me.uid, { tab: 'farm', type: 'trade-cancelled', other: from });
		turn.tell(from, { tab: 'farm', type: 'trade-cancelled', other: me.uid });
		return new Refusal(message);
	};
	if (!(await turn.active(from))) return cancel('Người mời đã rời nhóm nên lời mời bị hủy.');
	const friend = await turn.visitee(from);
	if (!spare(friend.cards, friend.farm, give))
		return cancel('Bên kia không còn bản trùng nên lời mời bị hủy.');
	if (!spare(me.cards, me.farm, want)) return cancel('Bạn không còn bản trùng nên lời mời bị hủy.');
	const date = today(turn.now);
	if (!mayTrade(me.farm, date)) throw new DomainError('Hôm nay bạn đã hết lượt trao đổi.', 409);
	if (!mayTrade(friend.farm, date)) throw new DomainError('Hôm nay bên kia đã hết lượt trao đổi.', 409);
	const fee = (player: Player) => inDays(player.farm.level, FEE_DAYS.trade);
	await turn.advance(friend);
	// Whatever the reason, their wallet is private.
	if (friend.farm.bones < fee(friend)) throw new DomainError('Bên kia chưa đổi được lúc này.', 409);

	const exchange = (player: Player, other: string, given: CardKey, got: CardKey) => {
		const price = fee(player);
		const farm = move(move(spend(player.farm, 'trade', price), given, 'given'), got, 'got');
		player.farm = { ...farm, trades: countUp(farm.trades, date) };
		player.note({ tab: 'farm', type: 'trade-done', other, key: got, event: given, bones: -price });
	};
	exchange(me, from, want, give);
	exchange(friend, me.uid, give, want);
	if ([give, want].some((key) => checkKey(key).card.kind === 'dog'))
		await turn.feed({ type: 'feed-trade', who: from, other: me.uid, key: want, event: give });
	return close(turn, found, 'done');
});

const decline = action(byId, async (turn, { id }) => {
	const found = await findOffer(turn, id, 'to');
	turn.tell(found.from, { tab: 'farm', type: 'trade-declined', other: turn.me.uid });
	return close(turn, found, 'declined');
});

const cancel = action(byId, async (turn, { id }) => {
	const found = await findOffer(turn, id, 'from');
	turn.me.note({ tab: 'farm', type: 'trade-cancelled', other: found.to });
	turn.tell(found.to, { tab: 'farm', type: 'trade-cancelled', other: turn.me.uid });
	return close(turn, found, 'cancelled');
});

export const tradeActions: Record<string, Action> = { offer, accept, decline, cancel };
