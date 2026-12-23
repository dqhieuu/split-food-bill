<script lang="ts">
	import { RefreshCw } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import { ITEMS, ITEM_LIMIT, TIERS } from '$lib/domain/farm/items';
	import { itemPrice } from '$lib/domain/farm/shop';
	import type { FarmState, ItemId } from '$lib/domain/farm/types';
	import { localDate } from '$lib/domain/ledger';
	import Bones from './Bones.svelte';
	import ItemArt from './ItemArt.svelte';
	import { isShort, type Attempt } from './words';

	let { store, farm, attempt }: { store: FarmStore; farm: FarmState; attempt: Attempt } = $props();
	const today = $derived(localDate(new Date(store.clock)));
	const fresh = $derived(farm.shop.date === today);
	/** Goods this build does not know (an old tab after a deploy) are left out. */
	const goods = $derived(
		farm.shop.items.flatMap((item, slot) =>
			ITEMS[item] ? [{ item, slot, sold: farm.shop.bought[slot] }] : []
		)
	);
	const reason = (item: ItemId, price: number) =>
		(farm.items[item] ?? 0) >= ITEM_LIMIT ? 'Túi đã đủ 5 cái' : price > farm.bones ? 'Chưa đủ xương' : '';
</script>

<div class="shop-awning" aria-hidden="true">
	{#each { length: 10 } as _, index (index)}<i></i>{/each}
</div>
<p class="farm-hint">
	Mỗi ngày bà chủ bày {farm.level >= 50 ? 4 : 3} món khác nhau, mỗi món chỉ có một cái. Nửa đêm thay hàng.
</p>
{#if fresh && goods.length}
	<ul class="shop-shelf">
		{#each goods as { item, slot, sold } (slot)}
			{@const { name, tier, text } = ITEMS[item]}
			{@const price = itemPrice(farm.level, item)}
			<li class="item-card" data-tier={tier} class:sold>
				<ItemArt id={item} size={72} />
				<small class="tier-name" data-tier={tier}>{TIERS.find(({ id }) => id === tier)?.name}</small>
				<strong>{name}</strong>
				<p>{text}</p>
				<Button
					disabled={store.busy || sold || !!reason(item, price)}
					onclick={() =>
						attempt(
							store.post('buy', { slot, date: farm.shop.date, price }),
							`Mua được ${name}. Bà chủ còn dặn dùng từ từ.`
						)}
					aria-label={sold ? `${name}, đã mua` : `Mua ${name}`}
				>
					{#if sold}Đã mua{:else}<Bones n={price} />{/if}
				</Button>
				{#if !sold && isShort(price)}<small>Giá <Bones n={price} full /></small>{/if}
				{#if !sold && reason(item, price)}<small>{reason(item, price)}</small>{/if}
			</li>
		{/each}
	</ul>
{:else}
	<div class="farm-empty">
		<p>Bà chủ đang bày hàng hôm nay.</p>
		<Button variant="outline" onclick={() => void store.load()}><RefreshCw /> Ghé lại xem</Button>
	</div>
{/if}
