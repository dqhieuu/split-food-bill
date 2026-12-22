<script lang="ts">
	import { Volume2, VolumeX } from '@lucide/svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';

	let { class: className = 'sound-toggle' }: { class?: string } = $props();
	const label = $derived(gachaSound.on ? 'Tắt nhạc' : 'Bật nhạc');
</script>

<button type="button" class={className} aria-label={label} title={label} onclick={gachaSound.toggle}>
	{#if gachaSound.on}<Volume2 size={18} aria-hidden="true" />{:else}<VolumeX
			size={18}
			aria-hidden="true"
		/>{/if}
</button>
