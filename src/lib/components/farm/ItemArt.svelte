<script lang="ts">
	import type { ItemId } from '$lib/domain/farm/types';
	import { ITEMS_FILE } from './art';

	let { id, size }: { id: ItemId; size: number } = $props();
</script>

<!-- Decorative: whoever shows an item also writes its name. -->
<svg class="farm-item" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
	<use href={`${ITEMS_FILE}#${id}`} />
</svg>
