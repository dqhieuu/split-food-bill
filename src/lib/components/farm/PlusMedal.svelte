<script lang="ts">
	import '$lib/styles/views/farm-play.css';

	/** The endless medal. Its rim gains points and its metal changes, but only the number goes on for ever. */
	let { rank, size = 36 }: { rank: number; size?: number } = $props();
	const METALS = ['none', 'bronze', 'silver', 'gold', 'ember'];
	const metal = $derived(METALS[Math.min(METALS.length - 1, Math.ceil(rank / 2))]);
	const rim = $derived.by(() => {
		const tips = Math.min(20, 6 + rank * 2);
		return Array.from({ length: tips * 2 }, (_, step) => {
			const angle = (step * Math.PI) / tips;
			const reach = step % 2 ? 39 : 47;
			return `${(50 + reach * Math.sin(angle)).toFixed(1)},${(50 - reach * Math.cos(angle)).toFixed(1)}`;
		}).join(' ');
	});
	const digits = $derived(String(rank).length);
</script>

<svg
	class="plus-medal"
	data-metal={metal}
	viewBox="0 0 100 100"
	width={size}
	height={size}
	aria-hidden="true"
>
	<polygon class="medal-rim" points={rim} />
	<circle class="medal-face" cx="50" cy="50" r="30" />
	{#if rank}
		<text x="50" y="51" font-size={digits > 1 ? 32 : 42}>{rank}</text>
	{:else}
		<path class="medal-hammer" d="M33 35h34v13H56v20H44V48H33Z" />
	{/if}
</svg>
