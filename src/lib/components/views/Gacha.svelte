<script lang="ts">
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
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
{#if store.storageFailed}
	<p class="gacha-warning" role="alert">
		Trình duyệt không cho lưu dữ liệu, nên thẻ mới sẽ mất khi đóng trang. Hãy tắt chế độ ẩn danh hoặc dọn bớt
		bộ nhớ.
	</p>
{/if}
<div class="gacha-layout">
	<CheckInPanel {store} />
	<RollPanel {store} />
</div>
<CollectionPanel collection={store.state} />
<p class="gacha-note gacha-storage-note">
	Điểm danh và thẻ chỉ lưu trên trình duyệt này, không đồng bộ sang máy khác. Xoá dữ liệu trình duyệt là mất.
</p>
