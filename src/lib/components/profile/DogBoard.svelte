<script lang="ts">
	import { Paperclip, Pencil, RefreshCw } from '@lucide/svelte';
	import { cardDrag } from '$lib/client/card-drag';
	import { Button } from '$lib/components/ui/button';
	import type { Loss } from '$lib/domain/farm/marks';
	import { finishOf, rankOf } from '$lib/domain/gacha';
	import { SHOWCASE_SIZE, type DogPrinting } from '$lib/domain/showcase';
	import GachaCard from '../gacha/GachaCard.svelte';
	import LostMark, { LOSS_WORDS } from './LostMark.svelte';

	let {
		hung,
		isLost,
		isOwn,
		name,
		ready,
		error,
		canPick,
		moveError,
		onMove,
		onEdit,
		onRetry
	}: {
		hung: DogPrinting[];
		/** How a hung dog was lost, for those the member no longer holds. */
		isLost: (printing: DogPrinting) => Loss | undefined;
		isOwn: boolean;
		name: string;
		ready: boolean;
		error: string;
		canPick: boolean;
		moveError: string;
		/** Hangs one of the cards on another hook. Without it the cards stay put. */
		onMove?: (from: number, to: number) => void;
		onEdit: () => void;
		onRetry: () => void;
	} = $props();
	const free = $derived(Array.from({ length: SHOWCASE_SIZE - hung.length }));
</script>

<section class="dog-board" aria-labelledby="dog-board-title" aria-busy={!ready && !error}>
	<header>
		<h2 id="dog-board-title" class="board-title"><Paperclip size={20} aria-hidden="true" />Chó đang treo</h2>
		{#if isOwn && hung.length}<button type="button" class="board-edit" onclick={onEdit}>
				<Pencil size={16} aria-hidden="true" />Sửa
			</button>{/if}
	</header>
	{#if ready && hung.length}
		<ul class="hung-cards">
			{#each hung as { card, finish }, index (card.id + finish)}
				{@const how = isLost({ card, finish })}
				<li
					data-hook={index}
					class:draggable={!!onMove}
					use:cardDrag={{ enabled: !!onMove, onDrop: (to) => onMove?.(index, to) }}
				>
					<GachaCard {card} {finish} eager live />
					{#if how}<LostMark {how} />{/if}
					<span class="sr-only"
						>{card.name}, {rankOf(card.rank).name}, bản {finishOf(finish).name}{#if how}, {LOSS_WORDS[
								how
							]}{/if}</span
					>
					{#if finish !== 'plain'}<span class="finish-sticker" aria-hidden="true">
							{finishOf(finish).name}
						</span>{/if}
				</li>
			{/each}
			{#each free, index}<li class="free-hook" data-hook={hung.length + index} aria-hidden="true"></li>{/each}
		</ul>
		{#if isOwn && hung.length > 1}<p class="touch-hint board-hint">
				Giữ thẻ một chút rồi kéo để đổi chỗ.
			</p>{/if}
		{#if moveError}<p class="board-error" role="alert">{moveError}</p>{/if}
	{:else if ready}
		<div class="board-empty">
			{#if canPick}
				<p>Bạn chưa treo chú chó nào. Chọn tối đa {SHOWCASE_SIZE} thẻ để cả nhóm cùng ngắm.</p>
				<Button onclick={onEdit}>Chọn thẻ để treo</Button>
			{:else if isOwn}
				<p>Bạn chưa có thẻ chó nào để treo. Điểm danh ở Trại chó để nhận lượt quay.</p>
				<Button href="/gacha">Sang Trại chó</Button>
			{:else}
				<p>{name} chưa treo chú chó nào.</p>
			{/if}
		</div>
	{:else if error}
		<div class="board-empty" role="alert">
			<p>{error}</p>
			<Button variant="outline" onclick={onRetry}><RefreshCw size={16} /> Thử lại</Button>
		</div>
	{:else}
		<ul class="hung-cards" aria-label="Đang tải thẻ">
			{#each Array.from({ length: SHOWCASE_SIZE })}<li class="free-hook"></li>{/each}
		</ul>
	{/if}
</section>
