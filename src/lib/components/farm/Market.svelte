<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { onMount, tick } from 'svelte';
	import { ArrowRightLeft, Heart, RefreshCw } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import { FINISH_IDS } from '$lib/domain/check-in';
	import { held, heldKeys, keyOf, parseKey, spare } from '$lib/domain/farm/cards';
	import { FEE_DAYS, MAX_WISHES, OFFERS_A_DAY, UNLOCK, tradesPerDay } from '$lib/domain/farm/config';
	import { inDays } from '$lib/domain/farm/levels';
	import type { CardKey, Neighbour, TradeOffer } from '$lib/domain/farm/types';
	import { CARDS, RANKS, type RankId } from '$lib/domain/gacha';
	import { localDate } from '$lib/domain/ledger';
	import type { Member } from '$lib/domain/types';
	import Avatar from '../Avatar.svelte';
	import GachaCard from '../gacha/GachaCard.svelte';
	import Bones from './Bones.svelte';
	import { byWorth, cardOf, finishName, fullName } from './FodderPicker.svelte';
	import { said } from './OddsBar.svelte';
	import { timeLeft } from './words';

	let {
		store,
		gacha,
		members,
		actor
	}: { store: FarmStore; gacha: GachaStore; members: Member[]; actor: string } = $props();

	const memberOf = (uid: string) => members.find(({ id }) => id === uid);
	const nameOf = (uid: string) => memberOf(uid)?.name ?? 'Người đã rời nhóm';
	const farm = $derived(store.farm);
	const fee = $derived(farm ? inDays(farm.level, FEE_DAYS.trade) : 0);
	const today = $derived(localDate(new Date(store.clock)));
	const used = $derived(farm?.trades.date === today ? farm.trades.count : 0);
	const allowed = $derived(farm ? tradesPerDay(farm.level) : 0);
	const tired = $derived(used >= allowed);
	const pushy = $derived(farm?.offers?.date === today && farm.offers.count >= OFFERS_A_DAY);
	const PUSHY = `Hôm nay bạn đã gửi đủ ${OFFERS_A_DAY} lời mời. Mai gửi tiếp nhé.`;
	const wished = $derived(new Set(farm?.wishes ?? []));

	/** Only cards of the same bin may be swapped. */
	const binOf = (key: CardKey) => {
		const printing = parseKey(key);
		return printing ? `${printing.card.rank}:${printing.finish}` : '';
	};
	const mine = $derived(
		farm ? heldKeys(gacha.state, farm).filter((key) => spare(gacha.state, farm, key) > 0) : []
	);
	const bins = $derived.by(() => {
		const found = new Map<string, CardKey[]>();
		for (const key of mine) found.set(binOf(key), [...(found.get(binOf(key)) ?? []), key]);
		return found;
	});
	const matches = (want: CardKey) => (bins.get(binOf(want)) ?? []).filter((key) => key !== want);
	const has = (cardId: string) =>
		!!farm && FINISH_IDS.some((finish) => held(gacha.state, farm, keyOf(cardId, finish)));
	const friends = $derived(
		(store.neighbours ?? []).filter(({ uid, level }) => uid !== actor && level >= UNLOCK.trade)
	);

	/** Moves only when an offer runs out, not with every second of the clock. */
	const nextEnd = $derived(
		Math.min(...(store.trades ?? []).map(({ expiresAt }) => (expiresAt > store.clock ? expiresAt : Infinity)))
	);
	const open = $derived(
		(store.trades ?? []).filter(({ state, expiresAt }) => state === 'open' && expiresAt >= nextEnd)
	);
	const incoming = $derived(open.filter(({ to }) => to === actor));
	const outgoing = $derived(open.filter(({ from }) => from === actor));

	type Pair = { friend: Neighbour; give: CardKey; want: CardKey; both: boolean; score: number };
	const pairId = ({ friend, give, want }: Pair) => `${friend.uid} ${give} ${want}`;
	const PAIRS = 8;
	/** For every card a friend can spare that this member lacks or wishes for: the best card to give for it. */
	const pairs = $derived.by(() => {
		const found: Pair[] = [];
		for (const friend of friends) {
			const theirs = new Set(friend.wishes);
			for (const want of friend.spares) {
				const card = cardOf(want);
				if (!card) continue;
				const need = wished.has(card.id) ? 2 : has(card.id) ? 0 : 1;
				const gives = need ? matches(want) : [];
				const give = gives.find((key) => theirs.has(cardOf(key)!.id)) ?? gives[0];
				const asked = open.some((offer) =>
					offer.from === actor
						? offer.to === friend.uid && offer.give === give && offer.want === want
						: offer.from === friend.uid && offer.give === want && offer.want === give
				);
				if (!give || asked) continue;
				const both = theirs.has(cardOf(give)!.id);
				found.push({ friend, give, want, both, score: need + (both ? 4 : 0) });
			}
		}
		return found.sort((a, b) => b.score - a.score || byWorth(b.want, a.want)).slice(0, PAIRS);
	});

	let error = $state('');
	let done = $state('');
	let loading = $state(false);
	let head = $state<HTMLElement>();
	const reload = () => Promise.all([store.loadTrades(), store.loadNeighbours()]);
	async function refresh() {
		loading = true;
		try {
			await reload();
			error = '';
		} catch (cause) {
			error = said(cause);
		} finally {
			loading = false;
		}
	}
	onMount(() => void refresh());

	async function act(run: () => Promise<unknown>, words: string) {
		if (store.busy) return;
		error = done = '';
		try {
			await run();
			done = words;
		} catch (cause) {
			error = said(cause);
		}
		// Even after a refusal: the server cancels an offer that can no longer be kept.
		await reload().catch(() => {});
		await tick();
		head?.focus({ preventScroll: true });
	}
	const offer = (to: string, give: CardKey, want: CardKey) =>
		act(
			() => store.post('offer', { to, give, want }),
			`Đã gửi lời mời cho ${nameOf(to)}. Chờ xem có gật đầu không.`
		);
	/** The server refuses to take more than the fee on the button. */
	function accept(id: string) {
		const body = { id, price: fee };
		return store.post('accept', body);
	}
	function blockOf(own: CardKey): string {
		if (!farm) return '';
		if (tired) return 'Hôm nay hết lượt đổi rồi.';
		if (!spare(gacha.state, farm, own)) return 'Bạn không còn bản trùng của thẻ này.';
		return farm.bones < fee ? `Còn thiếu ${(fee - farm.bones).toLocaleString('vi-VN')} xương phí.` : '';
	}

	/* Making an offer by hand. */
	let making = $state(false);
	let to = $state('');
	let want = $state<CardKey | null>(null);
	let give = $state<CardKey | null>(null);
	const partner = $derived(friends.find(({ uid }) => uid === to) ?? friends[0]);
	const theirs = $derived(
		(partner?.spares ?? []).filter((key) => parseKey(key)).toSorted((a, b) => byWorth(b, a))
	);
	function start() {
		want = give = null;
		making = true;
	}
	function sendOwn() {
		if (!partner || !want || !give) return;
		making = false;
		void offer(partner.uid, give, want);
	}

	/* The wish list. */
	const cardsOf = (ids: string[]) => ids.flatMap((id) => CARDS.find((card) => card.id === id) ?? []);
	const wishList = $derived(cardsOf(farm?.wishes ?? []));
	let wishing = $state(false);
	let wishRank = $state<RankId | ''>('');
	let missing = $state(true);
	let draft = $state.raw<string[]>([]);
	let wishError = $state('');
	const wishCards = $derived(
		CARDS.filter(
			(card) =>
				(!wishRank || card.rank === wishRank) && (!missing || draft.includes(card.id) || !has(card.id))
		)
	);
	function openWishes() {
		draft = wishList.map(({ id }) => id);
		wishError = '';
		wishing = true;
	}
	function toggle(cardId: string) {
		if (draft.includes(cardId)) draft = draft.filter((other) => other !== cardId);
		else if (draft.length < MAX_WISHES) draft = [...draft, cardId];
	}
	async function saveWishes() {
		wishError = '';
		try {
			await store.post('wishes', { cards: draft });
			wishing = false;
		} catch (cause) {
			wishError = said(cause);
		}
	}

	const STALLS = [
		{ id: 'ideas', name: 'Gợi ý' },
		{ id: 'offers', name: 'Lời mời' },
		{ id: 'wishes', name: 'Thẻ đang cần' }
	] as const;
	let picked = $state<(typeof STALLS)[number]['id'] | null>(null);
	/** Somebody waiting for an answer comes first. */
	const stall = $derived(picked ?? (incoming.length ? 'offers' : 'ideas'));
</script>

{#snippet face(key: CardKey, note: string)}
	{@const printing = parseKey(key)}
	<div class="trade-card">
		<small>{note}</small>
		{#if printing}<GachaCard card={printing.card} finish={printing.finish} />{/if}
		<span class="fodder-name">
			{printing?.card.name ?? 'Thẻ lạ'}<small>{printing?.card.rank} · {finishName(key)}</small>
		</span>
	</div>
{/snippet}
{#snippet deal(own: CardKey, their: CardKey)}
	<div class="deal">
		{@render face(own, 'Bạn đưa')}
		<ArrowRightLeft size={20} aria-hidden="true" />
		{@render face(their, 'Bạn nhận')}
	</div>
{/snippet}
{#snippet offerCard(trade: TradeOffer, toMe: boolean)}
	{@const other = toMe ? trade.from : trade.to}
	{@const [own, their] = toMe ? [trade.want, trade.give] : [trade.give, trade.want]}
	{@const block = toMe ? blockOf(own) : ''}
	<li>
		<header>
			<Avatar member={memberOf(other)} size="small" />
			<h4>{toMe ? `${nameOf(other)} muốn đổi` : `Mời ${nameOf(other)}`}</h4>
			<small>Còn {timeLeft(trade.expiresAt - store.clock)}</small>
		</header>
		{@render deal(own, their)}
		{#if block}<p class="play-note">{block}</p>{/if}
		<div class="play-buttons">
			{#if toMe}
				<Button
					disabled={store.busy || !!block}
					onclick={() =>
						void act(() => accept(trade.id), `Đổi xong với ${nameOf(other)}. Hai bên bắt tay bằng chân.`)}
				>
					Đồng ý, phí <Bones n={fee} />
				</Button>
				<Button
					variant="outline"
					disabled={store.busy}
					onclick={() =>
						void act(() => store.post('decline', { id: trade.id }), 'Đã từ chối, rất nhẹ nhàng.')}
				>
					Từ chối
				</Button>
			{:else}
				<Button
					variant="outline"
					disabled={store.busy}
					onclick={() => void act(() => store.post('cancel', { id: trade.id }), 'Đã hủy lời mời.')}
				>
					Hủy lời mời
				</Button>
			{/if}
		</div>
	</li>
{/snippet}

{#snippet reloadButton()}
	<Button variant="outline" disabled={loading} onclick={() => void refresh()}>
		<RefreshCw aria-hidden="true" />{loading ? 'Đang tải…' : 'Tải lại chợ'}
	</Button>
{/snippet}

{#if farm && farm.level < UNLOCK.trade}
	<p class="play-empty">Chợ thẻ chưa cho vào. Nâng trại lên cấp {UNLOCK.trade} rồi quay lại.</p>
{:else if farm}
	<section class="market" bind:this={head} tabindex="-1" aria-label="Chợ thẻ">
		<p class="play-tip">
			Đổi 1 lấy 1, cùng bậc và cùng kiểu in, chỉ dùng bản trùng. Hôm nay đã đổi {used}/{allowed} lần. Đổi thành
			thì mỗi bên trả phí, phần bạn là <Bones n={fee} />.
		</p>
		{#if done}<p class="play-done" role="status">{done}</p>{/if}
		{#if error}
			<div class="play-error" role="alert">
				<p>{error}</p>
				<Button variant="outline" disabled={loading} onclick={() => void refresh()}>
					<RefreshCw aria-hidden="true" />Tải lại chợ
				</Button>
			</div>
		{/if}

		{#if !store.trades || !store.neighbours}
			{#if !error}<p class="play-empty" role="status">Chợ đang dọn hàng…</p>{/if}
		{:else}
			<div class="segmented-control" role="group" aria-label="Xem gì ở chợ">
				{#each STALLS as { id, name } (id)}
					{@const count = id === 'offers' ? incoming.length + outgoing.length : 0}
					<button
						type="button"
						class:active={stall === id}
						aria-pressed={stall === id}
						onclick={() => (picked = id)}
					>
						{name}{count ? ` ${count}` : ''}
					</button>
				{/each}
			</div>
			{#if stall === 'offers'}
				{#if incoming.length}
					<h3>Đang chờ bạn trả lời</h3>
					<ul class="offers">
						{#each incoming as trade (trade.id)}{@render offerCard(trade, true)}{/each}
					</ul>
				{/if}
				{#if outgoing.length}
					<h3>Bạn đã mời</h3>
					<ul class="offers">
						{#each outgoing as trade (trade.id)}{@render offerCard(trade, false)}{/each}
					</ul>
				{/if}
				{#if !incoming.length && !outgoing.length}
					<p class="play-empty">Chưa có lời mời nào. Xem mục Gợi ý để rủ ai đó.</p>
				{/if}
				<div class="play-buttons">{@render reloadButton()}</div>
			{:else if stall === 'ideas'}
				{#if pushy && !tired}<p class="play-note">{PUSHY}</p>{/if}
				{#if pairs.length}
					<ul class="offers">
						{#each pairs as pair (pairId(pair))}
							<li>
								<header>
									<Avatar member={memberOf(pair.friend.uid)} size="small" />
									<h4>Đổi với {nameOf(pair.friend.uid)}</h4>
									<small class:good={pair.both}>{pair.both ? 'Hai bên cùng lợi' : 'Bạn đang thiếu'}</small>
								</header>
								{@render deal(pair.give, pair.want)}
								<div class="play-buttons">
									<Button
										variant={pair.both ? 'default' : 'outline'}
										disabled={store.busy || pushy || !!blockOf(pair.give)}
										onclick={() => void offer(pair.friend.uid, pair.give, pair.want)}
									>
										Mời đổi<span class="sr-only"> {fullName(pair.give)} lấy {fullName(pair.want)}</span>
									</Button>
								</div>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="play-empty">
						{!friends.length
							? `Chưa ai khác lên tới cấp ${UNLOCK.trade} để đổi thẻ.`
							: !mine.length
								? 'Bạn chưa có bản trùng nào để đem đổi.'
								: 'Chưa có cặp nào hợp. Đánh dấu thẻ đang cần để cả nhóm biết đường mà mời.'}
					</p>
				{/if}
				<div class="play-buttons">
					<Button
						variant="outline"
						disabled={!friends.length || !mine.length || tired || pushy}
						onclick={start}
					>
						<ArrowRightLeft aria-hidden="true" />Tự chọn thẻ để đổi
					</Button>
					{@render reloadButton()}
				</div>
			{:else}
				<h3>Thẻ bạn đang cần <span class="number">{wishList.length}/{MAX_WISHES}</span></h3>
				{#if wishList.length}
					<ul class="wish-row">
						{#each wishList as card (card.id)}
							<li><GachaCard {card} /><span class="sr-only">{card.name}</span></li>
						{/each}
					</ul>
				{:else}
					<p class="play-note">Chưa đánh dấu thẻ nào. Không nói thì không ai biết.</p>
				{/if}
				<div class="play-buttons">
					<Button variant="outline" onclick={openWishes}>
						<Heart aria-hidden="true" />Đánh dấu thẻ đang cần
					</Button>
				</div>
			{/if}
		{/if}
	</section>
{/if}

<Modal
	bind:open={making}
	title="Tự chọn thẻ để đổi"
	description="Chọn thẻ bên kia đang dư, rồi chọn thẻ trùng của bạn cùng bậc và cùng kiểu in."
	wide
>
	<div class="fodder-tools">
		<label>
			<span>Đổi với</span>
			<select
				value={partner?.uid}
				onchange={(event) => {
					to = event.currentTarget.value;
					want = give = null;
				}}
			>
				{#each friends as { uid } (uid)}<option value={uid}>{nameOf(uid)}</option>{/each}
			</select>
		</label>
	</div>
	<h3>1. Lấy thẻ nào?</h3>
	<ul class="pick-grid short">
		{#each theirs as key (key)}
			{@const { card, finish } = parseKey(key)!}
			{@const possible = matches(key).length > 0}
			<li>
				<button
					type="button"
					aria-pressed={want === key}
					disabled={!possible}
					onclick={() => {
						want = key;
						give = null;
					}}
				>
					<GachaCard {card} {finish} />
					<span class="fodder-name">
						{card.name}<small>
							{possible ? `${card.rank} · ${finishName(key)}` : 'Bạn không có thẻ khớp'}
						</small>
					</span>
				</button>
			</li>
		{:else}
			<li class="fodder-none">Bên đó không có bản trùng nào.</li>
		{/each}
	</ul>
	{#if want}
		<h3>2. Đưa thẻ nào?</h3>
		<ul class="pick-grid short">
			{#each matches(want) as key (key)}
				{@const { card, finish } = parseKey(key)!}
				<li>
					<button type="button" aria-pressed={give === key} onclick={() => (give = key)}>
						<GachaCard {card} {finish} />
						<span class="fodder-name">
							{card.name}<small>
								{partner?.wishes.includes(card.id) ? 'Bên kia đang cần' : `${card.rank} · ${finishName(key)}`}
							</small>
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	{#if give && (blockOf(give) || pushy)}<p class="play-warn">{blockOf(give) || PUSHY}</p>{/if}
	<div class="play-buttons">
		<Button disabled={store.busy || !want || !give || pushy || !!blockOf(give)} onclick={sendOwn}>
			Gửi lời mời
		</Button>
	</div>
</Modal>

<Modal
	bind:open={wishing}
	title="Thẻ đang cần"
	description={`Chọn tối đa ${MAX_WISHES} thẻ. Cả nhóm nhìn thấy danh sách này.`}
	wide
	locked={store.doing === 'wishes'}
>
	<div class="fodder-tools">
		<label>
			<span>Bậc</span>
			<select bind:value={wishRank}>
				<option value="">Mọi bậc</option>
				{#each RANKS as { id, name } (id)}<option value={id}>{name}</option>{/each}
			</select>
		</label>
		<label class="check"><input type="checkbox" bind:checked={missing} />Chỉ thẻ chưa có</label>
		<span class="number" role="status">{draft.length}/{MAX_WISHES}</span>
	</div>
	<ul class="pick-grid short">
		{#each wishCards as card (card.id)}
			<li>
				<button
					type="button"
					aria-pressed={draft.includes(card.id)}
					disabled={!draft.includes(card.id) && draft.length >= MAX_WISHES}
					onclick={() => toggle(card.id)}
				>
					<GachaCard {card} />
					<span class="fodder-name">{card.name}<small>{card.rank}</small></span>
				</button>
			</li>
		{:else}
			<li class="fodder-none">Không thiếu thẻ nào ở mục này.</li>
		{/each}
	</ul>
	{#if wishError}<p class="play-error" role="alert">{wishError}</p>{/if}
	<div class="play-buttons">
		<Button disabled={store.busy} onclick={() => void saveWishes()}>
			{store.doing === 'wishes' ? 'Đang lưu…' : 'Lưu danh sách'}
		</Button>
	</div>
</Modal>
