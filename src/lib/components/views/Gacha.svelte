<script lang="ts">
	import { RefreshCw } from '@lucide/svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import LoadingSkeleton from '../LoadingSkeleton.svelte';
	import CheckInPanel from '../gacha/CheckInPanel.svelte';
	import CollectionPanel from '../gacha/CollectionPanel.svelte';
	import RollPanel from '../gacha/RollPanel.svelte';

	let { store }: { store: GachaStore } = $props();
</script>

<div class="page-heading">
	<div>
		<h1>Trại chó</h1>
		<p>Điểm danh mỗi ngày để nhận lượt quay, gom đủ 100 thẻ chó và món ăn.</p>
	</div>
</div>
{#if store.ready}
	<div class="gacha-layout">
		<CheckInPanel {store} />
		<RollPanel {store} />
	</div>
	<CollectionPanel collection={store.state} />
{:else if store.error}
	<div class="loading-panel">
		<h2>Chưa mở được Trại chó</h2>
		<p>{store.error}</p>
		<Button onclick={() => void store.load()}><RefreshCw size={16} /> Thử lại</Button>
	</div>
{:else}
	<LoadingSkeleton />
{/if}
