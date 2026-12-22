<script lang="ts">
	import { Sparkles } from '@lucide/svelte';
	import type { PullRecord } from '$lib/domain/check-in';
	import { finishOf, rankOf } from '$lib/domain/gacha';
	import { dateLabel } from '$lib/domain/ledger';
	import { hungCards } from '$lib/domain/showcase';
	import GachaCard from '../gacha/GachaCard.svelte';

	let { history, isOwn, name }: { history: PullRecord[]; isOwn: boolean; name: string } = $props();
	const pulls = $derived(
		history.flatMap((record) => hungCards([record]).map((printing) => ({ ...printing, date: record.date })))
	);
</script>

<section class="pull-board" aria-labelledby="pull-board-title">
	<header>
		<h2 id="pull-board-title" class="board-title">
			<Sparkles size={20} aria-hidden="true" />Chó xịn mới quay
		</h2>
		<p>10 lần gần nhất ra chó từ Super Rare trở lên hoặc bản lấp lánh.</p>
	</header>
	{#if pulls.length}
		<ol class="pull-history">
			{#each pulls as { card, finish, date }}
				<li>
					<GachaCard {card} {finish} />
					<strong>{card.name}</strong>
					<span class="sr-only">{rankOf(card.rank).name}, bản {finishOf(finish).name}</span>
					<time datetime={date}>{dateLabel(date)}</time>
				</li>
			{/each}
		</ol>
	{:else}
		<p class="pull-empty">{isOwn ? 'Bạn' : name} chưa quay ra chú chó xịn nào.</p>
	{/if}
</section>
