<script lang="ts">
	import { Ticket } from '@lucide/svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import {
		CARDS,
		FINISHES,
		RANKS,
		RATES,
		cardRate,
		cardsOfRank,
		finishOf,
		fromPulledCards,
		type PullResult
	} from '$lib/domain/gacha';
	import DogChase from './DogChase.svelte';
	import GachaCard from './GachaCard.svelte';

	let { store }: { store: GachaStore } = $props();
	const BIG_PULL = 10;
	const sample = CARDS.find((card) => card.id === 'doge-kinh-ngau') ?? CARDS[0];
	const percent = (value: number) =>
		new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value) + '%';

	let results = $state.raw<PullResult[]>([]);
	let open = $state(false);
	let error = $state('');
	let chase = $state.raw<Promise<PullResult[]> | null>(null);
	let waiting = $state(false);
	/** Bumped on every pull so the flip animation starts over. */
	let round = $state(0);
	const newCount = $derived(results.filter(({ isNew }) => isNew).length);

	/** The server draws first; the chase only shows what is already in the collection. */
	function roll(count: number) {
		if (chase) return;
		error = '';
		open = false;
		const drawn = store.pull(count).then(fromPulledCards);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) void drawn.then(reveal, fail);
		else chase = drawn;
		waiting = true;
	}
	function reveal(cards: PullResult[]) {
		chase = null;
		waiting = false;
		results = cards;
		round++;
		open = cards.length > 0;
	}
	function fail(cause: unknown) {
		chase = null;
		waiting = false;
		error = cause instanceof Error ? cause.message : 'Không quay được. Vui lòng thử lại.';
	}
</script>

{#snippet rollButtons()}
	<Button disabled={waiting || store.state.rolls < 1} onclick={() => roll(1)}>Quay 1 thẻ</Button>
	<Button variant="outline" disabled={waiting || store.state.rolls < BIG_PULL} onclick={() => roll(BIG_PULL)}>
		Quay {BIG_PULL} thẻ
	</Button>
{/snippet}

<section class="panel roll-panel" aria-labelledby="roll-title">
	<div class="panel-heading">
		<h2 id="roll-title">Quay thẻ</h2>
		<span class="gacha-pill active"><Ticket size={16} aria-hidden="true" />Còn {store.state.rolls} lượt</span>
	</div>
	<div class="gacha-panel-body">
		<div class="roll-side">
			<h3>Kiểu thẻ</h3>
			<ul class="finish-list">
				{#each FINISHES as finish}
					<li>
						<GachaCard card={sample} finish={finish.id} />
						<span>{finish.name}</span><strong>{percent(finish.rate)}</strong>
					</li>
				{/each}
			</ul>
			<div class="roll-buttons">{@render rollButtons()}</div>
			{#if error}<p class="validation-error" role="alert">{error}</p>
			{:else if !store.state.rolls}<p class="gacha-note">
					Hết lượt. {store.due ? 'Điểm danh để nhận thêm.' : 'Mai điểm danh sẽ có thêm.'}
				</p>{/if}
		</div>

		<table class="rate-table">
			<caption>Tỉ lệ theo rank</caption>
			<thead>
				<tr>
					<th scope="col">Rank</th><th scope="col">Số thẻ</th><th scope="col">Tỉ lệ</th><th scope="col">
						Mỗi thẻ
					</th>
				</tr>
			</thead>
			<tbody>
				{#each RANKS as rank}
					{@const cards = cardsOfRank(rank.id)}
					<tr>
						<th scope="row">
							<img
								src={`/gacha/emblem-${rank.id.toLowerCase()}.webp`}
								alt=""
								width="136"
								height="136"
							/><span>{rank.name}<small>{rank.dogs}</small></span>
						</th>
						<td>{cards.length}</td>
						<td>
							<strong>{percent(RATES[rank.id])}</strong>
						</td>
						<td>{percent(cardRate(cards[0]))}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p class="gacha-note">
			Rank chỉ để vui, kiểu thẻ mới là thứ đáng khoe. Kiểu thẻ quay riêng với rank, và một thẻ Common lấp lánh
			còn khó ra hơn một thẻ Ultra Rare thường. Không có bảo hiểm: kẻ mạnh không cần bảo hiểm.
		</p>
	</div>
</section>

{#if chase}<DogChase drawn={chase} onDone={reveal} onFail={fail} />{/if}

<Modal
	bind:open
	wide={results.length > 1}
	title={results.length === 1 ? results[0].card.name : `Quay ${results.length} thẻ, ${newCount} thẻ mới`}
	description={results.length === 1 ? results[0].card.note : ''}
>
	{#key round}
		<ul class="reveal" class:single={results.length === 1}>
			{#each results as { card, finish, isNew }, index}
				<li style:--order={index} data-finish={finish}>
					<span class="reveal-flip">
						<img class="reveal-back" src="/gacha/back.webp" alt="" width="360" height="480" />
						<span class="reveal-front"><GachaCard {card} {finish} eager live={results.length === 1} /></span>
					</span>
					<span class="reveal-label">
						{#if results.length > 1}<strong>{card.name}</strong>{/if}<small>
							{card.rank} · {finishOf(finish).name}{#if isNew}, mới{/if}
						</small>
					</span>
				</li>
			{/each}
		</ul>
	{/key}
	<div class="roll-buttons reveal-actions">
		{@render rollButtons()}<span class="gacha-pill active">
			<Ticket size={16} aria-hidden="true" />Còn {store.state.rolls} lượt
		</span>
	</div>
</Modal>
