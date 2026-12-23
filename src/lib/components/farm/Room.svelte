<script lang="ts">
	import type { Snippet } from 'svelte';
	import { X, type PawPrint } from '@lucide/svelte';
	import Bones from './Bones.svelte';

	let {
		id,
		kind,
		title,
		note = '',
		icon: Icon,
		bones,
		onclose,
		children
	}: {
		id: string;
		/** A sheet beside the island, a scene over everything, or a book in the middle. */
		kind: 'sheet' | 'scene' | 'book';
		title: string;
		note?: string;
		icon: typeof PawPrint;
		/** What the member owns, for rooms that hide the rest of the screen. */
		bones: number;
		onclose: () => void;
		children: Snippet;
	} = $props();
	/** Where bones are spent, the wallet comes along: the one of the island is covered. */
	const PAID = ['forge', 'style', 'market', 'village'];
	let room = $state<HTMLElement>();
	$effect(() => room?.focus({ preventScroll: true }));
</script>

{#if kind === 'book'}
	<button type="button" class="room-shade" tabindex="-1" aria-hidden="true" onclick={onclose}></button>
{/if}
<section
	id="farm-room"
	class="farm-room"
	data-kind={kind}
	data-room={id}
	aria-label={title}
	tabindex="-1"
	bind:this={room}
>
	<header class="room-head">
		{#if kind === 'sheet'}<span class="room-icon"><Icon size={22} aria-hidden="true" /></span>{/if}
		<div>
			<h2>{title}</h2>
			{#if note}<p>{note}</p>{/if}
		</div>
		{#if kind === 'scene' || PAID.includes(id)}<span class="room-wallet"><Bones n={bones} /></span>{/if}
		<button type="button" class="farm-icon-button" aria-label={`Đóng ${title}`} onclick={onclose}>
			<X size={26} aria-hidden="true" />
		</button>
	</header>
	<div class="room-body">
		<div class="room-content">{@render children()}</div>
	</div>
</section>
