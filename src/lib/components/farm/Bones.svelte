<script lang="ts">
	import { Bone } from '@lucide/svelte';
	import { shortBones } from '$lib/domain/farm/levels';
	import { isShort } from './words';

	let {
		n,
		signed = false,
		full = false
	}: {
		n: number;
		/** Writes a plus in front of a gain. */
		signed?: boolean;
		/** Every digit instead of "1,24 triệu". */
		full?: boolean;
	} = $props();
	const whole = $derived(n.toLocaleString('vi-VN'));
	let opened = $state(false);
	/** Inside a button the tap belongs to that button, which says the whole number beside it. */
	let free = $state(false);
	const lookAround = (node: HTMLElement) => {
		free = !node.parentElement?.closest('button, a, label, summary, [role="button"], [aria-hidden="true"]');
	};
</script>

{#snippet number()}
	<Bone size={16} aria-hidden="true" /><span>
		{signed && n > 0 ? '+' : ''}{full || (free && opened) ? whole : shortBones(n)}<span class="sr-only">
			{' xương'}
		</span>
	</span>
{/snippet}

{#if free && !full && isShort(n)}
	<button
		type="button"
		class="bones"
		title={`${whole} xương`}
		aria-pressed={opened}
		onclick={() => (opened = !opened)}
	>
		{@render number()}
	</button>
{:else}
	<span class="bones" title={`${whole} xương`} use:lookAround>{@render number()}</span>
{/if}
