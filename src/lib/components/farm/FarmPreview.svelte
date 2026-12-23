<!-- The island from afar, without dogs, to see what a scene looks like. -->
<script lang="ts">
	import { WALLS_FILE, shownEra } from './art';
	import { ISLAND, groundFile, islandFile, islandProps } from './island';

	let { level, era, wall }: { level: number; era: number | null; wall: string | null } = $props();
	const shown = $derived(shownEra(level, era));
	/** Around an island only the lanterns of the night are left, see `Island`. */
	const LANTERN_NIGHT = 'dem-hoa-dang';
</script>

<div class="preview" class:night={wall === LANTERN_NIGHT}>
	<svg viewBox={`0 -60 ${ISLAND.width} ${ISLAND.height + 60}`} aria-hidden="true">
		{#if wall}
			<g transform="translate(208 -42) scale(1.1)">
				<use href={`${WALLS_FILE}#${wall === LANTERN_NIGHT ? `${wall}-light` : wall}`} />
			</g>
		{/if}
		<image href={groundFile(shown)} width={ISLAND.width} height={ISLAND.height} />
		{#each islandProps(level, shown) as prop (prop)}<use href={`${islandFile(shown)}#p${prop}`} />{/each}
		<use href={`${islandFile(shown)}#front`} />
	</svg>
</div>

<style>
	.preview {
		position: absolute;
		inset: 0;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		padding: 1rem;
		background: linear-gradient(#8fcbe4, #b9e2ee 60%, #d6eef0);
	}

	.night {
		background: radial-gradient(circle at 50% 46%, #33584a, #1b3027 48%, #0f1a15);
	}

	svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
</style>
