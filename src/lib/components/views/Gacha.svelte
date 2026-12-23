<script lang="ts">
	import { RefreshCw } from '@lucide/svelte';
	import { createFarmStore } from '$lib/client/farm-store.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { isTestEnv, preferences } from '$lib/client/preferences.svelte';
	import { Button } from '$lib/components/ui/button';
	import { shownCollection } from '$lib/domain/farm/cards';
	import type { AppState, Member } from '$lib/domain/types';
	import LoadingSkeleton from '../LoadingSkeleton.svelte';
	import CheckInPanel from '../gacha/CheckInPanel.svelte';
	import CollectionPanel from '../gacha/CollectionPanel.svelte';
	import RollPanel from '../gacha/RollPanel.svelte';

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
	const collection = $derived(farm.farm ? shownCollection(store.state, farm.farm) : store.state);
	const loadFarm = () => import('../farm/FarmPanel.svelte');
	/** An open farm takes the whole window and has rooms for everything below. */
	const inside = $derived(farm.ready ? !!farm.farm : farm.known && !farm.error);
	const loadSimulator = isTestEnv ? () => import('../gacha/PullSimulator.svelte') : null;
</script>

<div class="page-heading">
	<div>
		<h1>Trại chó</h1>
		<p>Nuôi chó kiếm xương, điểm danh mỗi ngày để nhận lượt quay, gom đủ 100 thẻ chó và món ăn.</p>
	</div>
</div>
{#if loadSimulator && preferences.testView && !inside}
	{#await loadSimulator() then { default: PullSimulator }}<PullSimulator />{/await}
{/if}
{#if store.ready}
	{#await loadFarm()}
		<div class="farm-waiting panel" class:whole={inside}>
			<p class="farm-closed" role="status">Đang gọi đàn chó dậy…</p>
		</div>
	{:then { default: FarmPanel }}
		{#key farm}<FarmPanel store={farm} gacha={store} {members} {history} {actor} {groupId} />{/key}
	{:catch}
		<div class="farm-waiting panel">
			<p class="farm-closed" role="alert">Chưa tải được khu trại. Vui lòng tải lại trang.</p>
		</div>
	{/await}
	{#if !inside}
		<div class="gacha-layout">
			<CheckInPanel {store} />
			<RollPanel {store} />
		</div>
		<CollectionPanel {collection} />
	{/if}
{:else if store.error}
	<div class="loading-panel">
		<h2>Chưa mở được Trại chó</h2>
		<p>{store.error}</p>
		<Button onclick={() => void store.load()}><RefreshCw size={16} /> Thử lại</Button>
	</div>
{:else}
	<LoadingSkeleton />
{/if}

<style>
	.farm-waiting {
		container-type: inline-size;
		margin-bottom: calc(var(--spacing) * 6);
	}

	/*
	 * Holds the place of the farm, here and in FarmPanel until the server answers, so the page below does not jump. The
	 * scene is 16:11 and grows with the width; the rest is what the hut on offer, or an open farm, needs around it.
	 */
	:global(.farm-closed) {
		display: grid;
		place-content: center;
		justify-items: center;
		gap: calc(var(--spacing) * 4);
		min-height: calc(17rem + 68.75cqi);
		padding: calc(var(--spacing) * 6);
		text-align: center;
		line-height: 1.6;
		text-wrap: balance;
		color: var(--md-sys-color-on-surface-variant);
	}

	/* A member who has a farm goes straight to it, so the wait looks like its night or day too. */
	:global(.farm-waiting.whole),
	:global(.farm-whole) {
		position: fixed;
		inset: 0;
		z-index: 90;
		display: grid;
		place-items: center;
		margin: 0;
		border: 0;
		border-radius: 0;
		background: light-dark(#9fd3e8, #1b3027);
	}

	@container (min-width: 34rem) {
		:global(.farm-closed) {
			min-height: calc(14rem + 68.75cqi);
		}
	}

	@container (min-width: 56rem) {
		:global(.farm-closed) {
			min-height: calc(1.625rem + 41.8cqi);
		}
	}
</style>
