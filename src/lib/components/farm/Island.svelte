<script lang="ts">
	import '$lib/styles/views/farm-scene.css';
	import type { CardKey } from '$lib/domain/farm/types';
	import FarmDog from './FarmDog.svelte';
	import ItemArt from './ItemArt.svelte';
	import { ITEMS_FILE, WALLS_FILE, shownEra } from './art';
	import {
		BOXES,
		BUBBLE,
		ISLAND,
		ISLAND_GUARDS,
		groundFile,
		islandDogs,
		islandFile,
		islandProps,
		type View
	} from './island';

	type IslandDog = {
		key: CardKey;
		plus: number;
		name?: string;
		wear?: { hat?: string; collar?: string; dye?: string };
		/** Bones a day. */
		income?: number;
	};
	let {
		level,
		era,
		wall,
		dogs,
		guards,
		boxes,
		ready,
		glitter,
		calm,
		view = null,
		aim = { x: 0.5, y: 0.5 },
		dim = false,
		onpick,
		onboxes,
		oncollect
	}: {
		level: number;
		/** Island chosen by the member, or null for the newest one. */
		era: number | null;
		wall: string | null;
		dogs: IslandDog[];
		guards: CardKey[];
		boxes: number;
		/** Bones wait to be collected. */
		ready: boolean;
		glitter: boolean;
		/** Nothing moves by itself. */
		calm: boolean;
		/** What to go close to, or null for the whole island. */
		view?: View | null;
		/** Where on the stage that comes to stand, as shares of its width and height. */
		aim?: { x: number; y: number };
		/** Something else is in front. */
		dim?: boolean;
		onpick: (key: CardKey) => void;
		onboxes: () => void;
		oncollect: () => void;
	} = $props();

	/** The one view that is always at night: around an island only its lanterns are left. */
	const LANTERN_NIGHT = 'dem-hoa-dang';

	let awake = $state(true);
	let stageWidth = $state(0);
	let stageHeight = $state(0);
	let stage = $state<HTMLElement>();
	let island = $state<HTMLElement>();
	const shown = $derived(shownEra(level, era));
	const places = $derived(islandDogs(dogs.map(({ key }) => key)));

	// A phone shows part of the island; the well in the middle is the best place to start.
	$effect(() => {
		if (stage && stageWidth) stage.scrollLeft = (stage.scrollWidth - stageWidth) * 0.42;
	});
	const camera = $derived.by(() => {
		if (!view || !stage || !island || !stageWidth) return 'none';
		const scale = island.offsetWidth / ISLAND.width;
		// Close enough on a big screen would be far too close on a phone.
		const zoom = Math.max(1, view.zoom * Math.min(1, 0.55 + stageWidth / 2600));
		const x = aim.x * stageWidth - (island.offsetLeft - stage.scrollLeft) - view.x * scale * zoom;
		const y = aim.y * stageHeight - island.offsetTop - view.y * scale * zoom;
		return `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${zoom})`;
	});
</script>

<svelte:document onvisibilitychange={() => (awake = !document.hidden)} />

<div
	class="farm-stage"
	class:close={!!view}
	bind:this={stage}
	bind:clientWidth={stageWidth}
	bind:clientHeight={stageHeight}
>
	<div
		class="farm-scene island"
		class:moving={awake && !calm && !dim}
		class:calm={calm || dim}
		class:fire-alive={!calm && !dim}
		class:dim
		data-era={shown}
		data-wall={wall}
		role="group"
		aria-label="Trong trại"
		style:transform={camera}
		bind:this={island}
	>
		<svg
			class="farm-view"
			viewBox={`0 0 ${ISLAND.width} ${ISLAND.height}`}
			aria-hidden="true"
			focusable="false"
		>
			{#if wall}
				<g transform="translate(208 -42) scale(1.1)">
					<use href={`${WALLS_FILE}#${wall === LANTERN_NIGHT ? `${wall}-light` : wall}`} />
				</g>
			{/if}
			<image href={groundFile(shown)} width={ISLAND.width} height={ISLAND.height} />
			{#each islandProps(level, shown) as prop (prop)}
				<use class="farm-prop" href={`${islandFile(shown)}#p${prop}`} data-prop={prop} />
			{/each}
			<use href={`${islandFile(shown)}#front`} />
		</svg>
		{#if boxes}
			<button
				type="button"
				class="island-boxes"
				style:left={`${BOXES.x}%`}
				style:top={`${BOXES.y}%`}
				aria-label={`${boxes} thùng chờ mở`}
				onclick={onboxes}
			>
				{#each { length: Math.min(boxes, 4) } as _, index (index)}<svg viewBox="0 0 64 64" aria-hidden="true">
						<use href={`${ITEMS_FILE}#box`} />
					</svg>{/each}
			</button>
		{/if}
		{#each dogs as dog, index (dog.key)}
			<FarmDog {dog} place={places[index]} lively={!calm && !dim} {onpick} />
		{/each}
		{#each guards.slice(0, ISLAND_GUARDS.length) as key, index (key)}
			<FarmDog dog={{ key, plus: 0 }} place={ISLAND_GUARDS[index]} guard lively={!calm && !dim} {onpick} />
		{/each}
		{#if ready && !view}
			<button
				type="button"
				class="island-bubble"
				style:left={`${BUBBLE.x}%`}
				style:top={`${BUBBLE.y}%`}
				aria-hidden="true"
				tabindex="-1"
				onclick={oncollect}
			>
				<ItemArt id="sack" size={56} />
			</button>
		{/if}
		{#if glitter}
			<div class="farm-glitter" aria-hidden="true">
				{#each { length: 14 } as _, index (index)}<i style:--i={index}></i>{/each}
			</div>
		{/if}
	</div>
</div>
