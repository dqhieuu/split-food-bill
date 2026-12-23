<script module lang="ts">
	/** The first visit after the page was loaded waits for everything; later the code and the pictures are here. */
	let visited = false;
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import { createFarmStore } from '$lib/client/farm-store.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import type { AppState, Member } from '$lib/domain/types';
	import FarmGate from '../FarmGate.svelte';
	import { farmArt, loadArt } from '../farm/preload';

	let {
		store,
		groupId,
		members,
		history,
		actor
	}: {
		store: GachaStore;
		groupId: string;
		members: Member[];
		history: Pick<AppState, 'bills' | 'ledger'>;
		actor: string;
	} = $props();
	const farm = $derived(createFarmStore(groupId));
	const first = !visited;

	let FarmPanel = $state.raw<typeof import('../farm/FarmPanel.svelte').default | null>(null);
	let broken = $state(false);
	/** Share of the pictures that are here. */
	let art = $state(first ? 0 : 1);
	let painted = $state(!first);

	import('../farm/FarmPanel.svelte').then(
		(module) => (FarmPanel = module.default),
		() => (broken = true)
	);
	$effect(() => {
		if (painted || !farm.ready) return;
		const files = untrack(() => farmArt(farm.farm));
		void loadArt(files, (done) => (art = done / files.length)).then(() => (painted = true));
	});

	const open = $derived(!!FarmPanel && store.ready && farm.ready && painted);
	$effect(() => {
		if (open) visited = true;
	});
	const progress = $derived(
		0.1 + 0.2 * [FarmPanel, store.ready, farm.ready].filter(Boolean).length + 0.3 * art
	);
	const label = $derived(
		!FarmPanel
			? 'Đang mở cổng trại…'
			: !store.ready || !farm.ready
				? 'Đang gọi đàn chó dậy…'
				: 'Đang quét sân đón bạn…'
	);
	const error = $derived(
		broken ? 'Chưa tải được khu trại.' : (!store.ready && store.error) || (!farm.ready && farm.error) || ''
	);
	function retry() {
		// A module that failed to load is only asked for again by a new page.
		if (broken) return location.reload();
		if (!store.ready) void store.load();
		if (!farm.ready) void farm.load();
	}
</script>

{#if open && FarmPanel}
	{#key farm}<FarmPanel store={farm} gacha={store} {members} {history} {actor} {groupId} />{/key}
{:else}
	<div class="gate" out:fade={{ duration: prefersReducedMotion.current ? 0 : 350 }}>
		<FarmGate {progress} {label} quick={!first} {error} onretry={retry} />
	</div>
{/if}

<style>
	/* Above the farm while it fades away. */
	.gate {
		position: relative;
		z-index: 95;
	}
</style>
