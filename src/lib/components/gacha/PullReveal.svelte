<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { finishOf, type PullResult } from '$lib/domain/gacha';
	import GachaCard from './GachaCard.svelte';

	let {
		open = $bindable(false),
		results,
		actions
	}: { open: boolean; results: PullResult[]; actions: Snippet } = $props();
	const single = $derived(results.length === 1);
	const newCount = $derived(results.filter(({ isNew }) => isNew).length);

	$effect(() => {
		if (!open) return;
		const finishes = results.map(({ finish }) => finish);
		// Only opening cards plays notes; turning the sound back on must not repeat them.
		untrack(() => gachaSound.play((synth) => synth.flips(finishes)));
	});
</script>

<Modal
	bind:open
	wide={!single}
	title={single ? results[0].card.name : `Quay ${results.length} thẻ, ${newCount} thẻ mới`}
	description={single ? results[0].card.note : ''}
>
	<!-- A new pull is a new array, which starts the flips over. -->
	{#key results}
		<ul class="reveal" class:single>
			{#each results as { card, finish, isNew }, index}
				<li style:--order={index} data-finish={finish}>
					<span class="reveal-flip">
						<img class="reveal-back" src="/gacha/back.webp" alt="" width="360" height="480" />
						<span class="reveal-front"><GachaCard {card} {finish} eager live={single} /></span>
					</span>
					<span class="reveal-label">
						{#if !single}<strong>{card.name}</strong>{/if}<small>
							{card.rank} · {finishOf(finish).name}{#if isNew}, mới{/if}
						</small>
					</span>
				</li>
			{/each}
		</ul>
	{/key}
	<div class="roll-buttons reveal-actions">{@render actions()}</div>
</Modal>
