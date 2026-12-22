<script lang="ts">
	import type { FinishId } from '$lib/domain/check-in';
	import { isColored, isFoil, type GachaCard } from '$lib/domain/gacha';
	let {
		card,
		finish = 'plain',
		locked = false,
		eager = false,
		live = false
	}: {
		card: GachaCard;
		finish?: FinishId;
		locked?: boolean;
		eager?: boolean;
		/** Big cards: the foil drifts by itself and follows the pointer. */
		live?: boolean;
	} = $props();
	const rank = $derived(card.rank.toLowerCase());
	const name = $derived(locked ? '???' : card.name);
	const loading = $derived(eager ? 'eager' : 'lazy');
	let tilt = $state({ x: 0, y: 0 });

	function follow(event: PointerEvent) {
		if (!live) return;
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		tilt = {
			x: (event.clientX - box.left) / box.width - 0.5,
			y: (event.clientY - box.top) / box.height - 0.5
		};
	}
</script>

{#snippet layer(file: string, className = '')}
	<img
		class={className}
		src={`/gacha/${file}.webp`}
		alt=""
		width="360"
		height="480"
		{loading}
		decoding="async"
	/>
{/snippet}

<!-- Stacked layers: only the picture is per card, everything else is shared. -->
<span
	class="gacha-card"
	class:locked
	class:live
	data-rank={card.rank}
	data-finish={locked ? undefined : finish}
	style:--tilt-x={tilt.x}
	style:--tilt-y={tilt.y}
	role="presentation"
	onpointermove={follow}
	onpointerleave={() => (tilt = { x: 0, y: 0 })}
>
	{@render layer(`bg-${rank}`)}
	{#if !locked && isFoil(finish)}<span class="foil-rainbow"></span>{/if}
	{#if locked}<span class="gacha-card-mystery" aria-hidden="true">?</span>{:else}{@render layer(
			isColored(finish) ? `${card.id}-color` : card.id
		)}{/if}
	{#if !locked && isFoil(finish)}<span class="foil-film"></span>{/if}
	{@render layer(`frame-${rank}`)}
	{@render layer(`kind-${card.kind}`)}
	<span class="gacha-card-name" style:--letters={name.length} aria-hidden="true">{name}</span>
	{#if !locked && isFoil(finish)}
		<span class="foil-edge"></span>
		{@render layer('glitter-1', 'foil-glitter')}
		{@render layer('glitter-2', 'foil-glitter')}
		<span class="foil-shine"></span>
	{/if}
</span>
