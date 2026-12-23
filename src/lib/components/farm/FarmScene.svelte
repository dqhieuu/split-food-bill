<script lang="ts">
	import '$lib/styles/views/farm-scene.css';
	import { onMount } from 'svelte';
	import type { CardKey } from '$lib/domain/farm/types';
	import FarmDog from './FarmDog.svelte';
	import { GUARD_PLACES, ITEMS_FILE, LIT, WALLS_FILE, placeDogs, propsAt, sceneFile, shownEra } from './art';

	type SceneDog = {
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
		glitter,
		onpick,
		calm
	}: {
		level: number;
		/** Scene chosen by the member, or null for the newest one. */
		era: number | null;
		wall: string | null;
		dogs: SceneDog[];
		guards: CardKey[];
		boxes: number;
		glitter: boolean;
		onpick: (key: CardKey) => void;
		/** Nothing moves by itself. */
		calm: boolean;
	} = $props();

	/** The one view that is always at night. */
	const LANTERN_NIGHT = 'dem-hoa-dang';

	let scene: HTMLElement;
	let seen = $state(false);
	let awake = $state(true);
	const moving = $derived(seen && awake && !calm);
	const shown = $derived(shownEra(level, era));
	const file = $derived(sceneFile(shown));
	const built = $derived(propsAt(level, shown));
	const places = $derived(placeDogs(dogs.map(({ key }) => key)));

	onMount(() => {
		const watch = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
		watch.observe(scene);
		return () => watch.disconnect();
	});
</script>

<svelte:document onvisibilitychange={() => (awake = !document.hidden)} />

<div
	class="farm-scene"
	class:moving
	class:calm
	class:fire-alive={!calm}
	data-era={shown}
	data-wall={wall}
	role="group"
	aria-label="Trong trại"
	bind:this={scene}
>
	<svg class="farm-view" viewBox="0 0 640 440" aria-hidden="true" focusable="false">
		<use href={`${file}#sky`} />
		<use href={`${file}#land`} />
		{#if wall}<use href={`${WALLS_FILE}#${wall}`} />{/if}
		<use href={`${file}#back`} />
		{#each built as prop (prop)}<use class="farm-prop" href={`${file}#p${prop}`} data-prop={prop} />{/each}
		<rect class="farm-dark" width="640" height="440" />
		<g class="farm-lights">
			<use href={`${file}#night`} />
			{#each built.filter((prop) => LIT.has(prop)) as prop (prop)}<use href={`${file}#n${prop}`} />{/each}
			{#if wall === LANTERN_NIGHT}<use href={`${WALLS_FILE}#${wall}-light`} />{/if}
		</g>
		{#each { length: Math.min(boxes, 4) } as _, index (index)}
			<use
				href={`${ITEMS_FILE}#box`}
				x={[558, 598, 580, 540][index]}
				y={[392, 392, 362, 362][index]}
				width="42"
				height="42"
			/>
		{/each}
	</svg>
	{#each dogs as dog, index (dog.key)}
		<FarmDog {dog} place={places[index]} lively={!calm} {onpick} />
	{/each}
	{#each guards.slice(0, GUARD_PLACES.length) as key, index (key)}
		<FarmDog dog={{ key, plus: 0 }} place={GUARD_PLACES[index]} guard lively={!calm} {onpick} />
	{/each}
	{#if glitter}
		<div class="farm-glitter" aria-hidden="true">
			{#each { length: 14 } as _, index (index)}<i style:--i={index}></i>{/each}
		</div>
	{/if}
</div>
