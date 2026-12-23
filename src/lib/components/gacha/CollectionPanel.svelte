<script lang="ts">
	import Modal from '$lib/components/Modal.svelte';
	import { FINISH_IDS, type FinishId, type GachaState } from '$lib/domain/check-in';
	import {
		CARDS,
		FINISHES,
		RANKS,
		bestFinish,
		collectionProgress,
		copiesOf,
		isColored,
		isFoil,
		printingRate,
		type CardKind,
		type RankId,
		type GachaCard as Card
	} from '$lib/domain/gacha';
	import { dateLabel } from '$lib/domain/ledger';
	import GachaCard from './GachaCard.svelte';

	let {
		collection,
		book = false
	}: {
		collection: GachaState;
		/** Opened as a book on the farm: one rank at a time, and the chosen card on the page beside it. */
		book?: boolean;
	} = $props();
	const kinds: { id: CardKind | 'all'; label: string }[] = [
		{ id: 'all', label: 'Tất cả' },
		{ id: 'dog', label: 'Chó' },
		{ id: 'food', label: 'Món ăn' }
	];
	const statuses = [
		{ id: 'all', label: 'Mọi thẻ' },
		{ id: 'owned', label: 'Đã có' },
		{ id: 'duplicate', label: 'Trùng' },
		{ id: 'color', label: 'Có màu' },
		{ id: 'foil', label: 'Lấp lánh' },
		{ id: 'missing', label: 'Chưa mở' }
	] as const;

	let kind = $state<CardKind | 'all'>('all');
	let status = $state<(typeof statuses)[number]['id']>('all');
	let selected = $state.raw<Card | null>(null);
	let shown = $state<FinishId>('plain');
	let open = $state(false);
	const progress = $derived(collectionProgress(collection));
	const ownedCard = (id: string) => collection.cards[id];
	const matches = (id: string) => {
		const owned = ownedCard(id);
		const finishes = FINISH_IDS.filter((finish) => owned?.copies[finish]);
		if (status === 'all') return true;
		if (status === 'missing') return !owned;
		if (status === 'duplicate') return copiesOf(owned) > finishes.length;
		if (status === 'color') return finishes.some(isColored);
		if (status === 'foil') return finishes.some(isFoil);
		return !!owned;
	};
	const groups = $derived(
		RANKS.map((rank) => {
			const pool = CARDS.filter((card) => card.rank === rank.id && (kind === 'all' || card.kind === kind));
			return {
				rank,
				total: pool.length,
				owned: pool.filter((card) => ownedCard(card.id)).length,
				cards: pool.filter((card) => matches(card.id))
			};
		})
	);
	let rankId = $state<RankId>('C');
	const visible = $derived(
		groups.filter((group) => (book ? group.rank.id === rankId : true) && group.cards.length)
	);
	const selectedRank = $derived(RANKS.find((rank) => rank.id === selected?.rank));
	const percent = (value: number) =>
		new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: 2 }).format(value) + '%';

	function show(card: Card) {
		selected = card;
		shown = bestFinish(ownedCard(card.id)) ?? 'plain';
		// A wide book shows it on the page beside the cards.
		open = !book || !beside;
	}
	let width = $state(0);
	const beside = $derived(width >= 880);
	/** What the page beside the cards shows before anything is chosen. */
	const first = $derived(visible[0]?.cards.find((card) => copiesOf(ownedCard(card.id))));
	$effect(() => {
		if (!book || !beside || (selected?.rank === rankId && !open)) return;
		selected = first ?? null;
		if (first) shown = bestFinish(ownedCard(first.id)) ?? 'plain';
	});
</script>

{#snippet detail()}
	{#if selected && selectedRank}
		{@const owned = ownedCard(selected.id)}
		<div class="card-detail">
			<GachaCard card={selected} finish={shown} eager live />
			<div>
				<ul class="finish-tabs" aria-label="Phiên bản">
					{#each FINISHES as finish}
						{@const count = owned?.copies[finish.id] ?? 0}
						<li>
							<button
								type="button"
								class:active={shown === finish.id}
								aria-pressed={shown === finish.id}
								disabled={!count}
								onclick={() => (shown = finish.id)}
							>
								<span>{finish.name}</span><small>
									{count ? `×${count}` : owned && !copiesOf(owned) ? 'không có' : 'chưa có'}
								</small>
							</button>
						</li>
					{/each}
				</ul>
				<dl>
					<div>
						<dt>Rank</dt>
						<dd>{selectedRank.name}</dd>
					</div>
					<div>
						<dt>Tỉ lệ ra đúng bản này</dt>
						<dd>{percent(printingRate(selected, shown))}</dd>
					</div>
					{#if owned}<div>
							<dt>Mở lần đầu</dt>
							<dd>{dateLabel(owned.first)}</dd>
						</div>{/if}
				</dl>
			</div>
		</div>
	{/if}
{/snippet}

<section
	class="panel collection-panel"
	class:book
	aria-labelledby="collection-title"
	bind:clientWidth={width}
>
	<div class="panel-heading">
		<div>
			<h2 id="collection-title">Bộ sưu tập</h2>
			<p>
				{progress.owned}/{progress.total} thẻ, {progress.printings}/{progress.total * FINISHES.length} phiên bản,
				{progress.foils} bản lấp lánh
			</p>
		</div>
		<div class="collection-filters">
			<div class="segmented-control" role="group" aria-label="Loại thẻ">
				{#each kinds as option}<button
						type="button"
						class:active={kind === option.id}
						aria-pressed={kind === option.id}
						onclick={() => (kind = option.id)}
					>
						{option.label}
					</button>{/each}
			</div>
			<div class="segmented-control" role="group" aria-label="Trạng thái thẻ">
				{#each statuses as option}<button
						type="button"
						class:active={status === option.id}
						aria-pressed={status === option.id}
						onclick={() => (status = option.id)}
					>
						{option.label}
					</button>{/each}
			</div>
		</div>
	</div>
	{#if book}
		<div class="rank-rail" role="group" aria-label="Rank">
			{#each groups as { rank, owned, total } (rank.id)}
				<button type="button" aria-pressed={rankId === rank.id} onclick={() => (rankId = rank.id)}>
					<img src={`/gacha/emblem-${rank.id.toLowerCase()}.webp`} alt="" width="136" height="136" />
					<span>{rank.name}<small>{owned}/{total}</small></span>
				</button>
			{/each}
		</div>
	{/if}
	<div class="gacha-panel-body">
		{#each visible as { rank, cards, owned, total } (rank.id)}
			<section class="collection-rank" aria-labelledby={`rank-${rank.id}`}>
				<header>
					<img src={`/gacha/emblem-${rank.id.toLowerCase()}.webp`} alt="" width="136" height="136" />
					<div>
						<h3 id={`rank-${rank.id}`}>{rank.name}</h3>
						<p>
							{kind === 'food' ? rank.foods : kind === 'dog' ? rank.dogs : `${rank.dogs} · ${rank.foods}`}
						</p>
					</div>
					<strong>{owned}/{total}</strong>
				</header>
				<ul class="collection-grid">
					{#each cards as card (card.id)}
						{@const owned = ownedCard(card.id)}
						{@const count = copiesOf(owned)}
						<li>
							{#if owned}
								<button
									type="button"
									aria-pressed={book && beside ? selected?.id === card.id : undefined}
									onclick={() => show(card)}
								>
									<GachaCard {card} finish={bestFinish(owned)} />
									{#if count > 1}<span class="card-count" aria-hidden="true">×{count}</span>{/if}
									<span class="card-caption" class:muted={!count}>
										{card.name}{#if !count}<br />Đã từng có{/if}{#if count > 1}<span class="sr-only">
												, có {count} thẻ
											</span>{/if}
									</span>
								</button>
							{:else}
								<GachaCard {card} locked />
								<span class="card-caption muted">Chưa mở</span>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p class="gacha-note collection-empty">
				{status === 'missing'
					? 'Đã mở hết, không còn thẻ nào thiếu.'
					: status === 'foil'
						? 'Chưa có thẻ lấp lánh nào. Quay tiếp đi.'
						: 'Chưa có thẻ nào ở mục này.'}
			</p>
		{/each}
	</div>
	{#if book && beside && selected}
		<section class="book-card" aria-label="Thẻ đang xem">
			<h3>{selected.name}</h3>
			<p>{selected.note}</p>
			{@render detail()}
		</section>
	{/if}
</section>

<Modal bind:open title={selected?.name ?? ''} description={selected?.note ?? ''}>
	{@render detail()}
</Modal>
