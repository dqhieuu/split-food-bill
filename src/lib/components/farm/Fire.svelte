<script lang="ts">
	import '$lib/styles/views/fire.css';
	import { fireStep } from './fire';

	/**
	 * The fire border a plus level earns. Put it first inside a positioned box, before what it burns around: a card, or
	 * with `picture` the dog in that cut-out. It flickers only inside a `.fire-alive` box.
	 */
	let { plus, picture = '' }: { plus: number; picture?: string } = $props();
	const step = $derived(fireStep(plus));
</script>

{#if step}
	<span class="fire" class:card={!picture} style:--step={step} aria-hidden="true">
		<span class="fire-tongues"><i></i><i></i></span>
		{#if picture}
			<img class="fire-ring" src={picture} alt="" width="360" height="480" decoding="async" />
		{:else}
			<i class="fire-ring"></i>
		{/if}
	</span>
{/if}
