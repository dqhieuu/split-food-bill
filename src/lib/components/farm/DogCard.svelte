<script lang="ts">
	import type { Snippet } from 'svelte';
	import { parseKey } from '$lib/domain/farm/cards';
	import type { CardKey } from '$lib/domain/farm/types';
	import GachaCard from '../gacha/GachaCard.svelte';
	import { finishName } from './words';

	let {
		cardKey,
		name,
		plus = 0,
		count = 1,
		tag = '',
		pressed,
		disabled = false,
		onclick,
		children
	}: {
		cardKey: CardKey;
		/** The member's own name for it; the card's name otherwise. */
		name?: string;
		plus?: number;
		/** Copies in hand. */
		count?: number;
		/** What it is doing, in a word or two. */
		tag?: string;
		pressed?: boolean;
		disabled?: boolean;
		onclick?: () => void;
		/** What it earns, costs or does. */
		children?: Snippet;
	} = $props();
	const printing = $derived(parseKey(cardKey));
	const finish = $derived(finishName(cardKey));
</script>

{#snippet inside()}
	{#if printing}
		<span class="kennel-picture">
			<GachaCard card={printing.card} finish={printing.finish} />
			{#if plus > 0}<span class="kennel-plus">+{plus}</span>{/if}
			{#if count > 1}<span class="card-count" aria-hidden="true">×{count}</span>{/if}
			{#if tag}<span class="kennel-tag">{tag}</span>{/if}
		</span>
		<strong class="kennel-name">{name || printing.card.name}</strong>
		{#if finish}<span class="sr-only">, {finish}</span>{/if}
		{#if count > 1}<span class="sr-only">, có {count} bản</span>{/if}
		{@render children?.()}
	{/if}
{/snippet}

{#if onclick}
	<button type="button" class="kennel-card" aria-pressed={pressed} {disabled} {onclick}>
		{@render inside()}
	</button>
{:else}
	<div class="kennel-card">{@render inside()}</div>
{/if}
