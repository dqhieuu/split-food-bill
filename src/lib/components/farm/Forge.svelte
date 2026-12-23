<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { untrack } from 'svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { UNLOCK } from '$lib/domain/farm/config';
	import type { SmashRecord } from '$lib/domain/farm/types';
	import { cardOf, finishName } from './FodderPicker.svelte';
	import { percent } from './OddsBar.svelte';
	import PotRoom from './PotRoom.svelte';
	import Smash from './Smash.svelte';
	import Swap from './Swap.svelte';

	let { store, gacha }: { store: FarmStore; gacha: GachaStore } = $props();

	const rooms = [
		{
			id: 'smash',
			label: 'Chó chặt',
			lead: 'Bỏ chó trùng làm phôi để tăng cấp cho một con. Cấp càng cao càng kiếm khỏe.'
		},
		{
			id: 'pot',
			label: 'Lẩu chó',
			lead: 'Biến thẻ trùng thành thẻ bậc cao hơn hoặc kiểu in đẹp hơn. Chó hay đồ ăn đều được.'
		},
		{
			id: 'swap',
			label: 'Bạc',
			lead: 'Mê đúng một con thì đem phôi đánh bạc lấy nó. Trúng thì được, trượt mất hết phôi.'
		}
	] as const;
	/** A pot left on the fire comes first. */
	let room = $state<(typeof rooms)[number]['id']>(untrack(() => (store.farm?.pot ? 'pot' : 'smash')));
	const farm = $derived(store.farm);

	const KINDS: Record<SmashRecord['kind'], string> = {
		smash: 'Chó chặt',
		pot: 'Lẩu chó',
		low: 'Lửa nhỏ',
		swap: 'Bạc'
	};
	const RESULTS: Record<string, string> = {
		up: 'Lên cấp',
		keep: 'Giữ cấp',
		drop: 'Tụt 1 cấp',
		break: 'Vỡ',
		won: 'Trúng',
		lost: 'Trượt'
	};
	/** A pot writes "19/30" and low heat the number of cards it made. */
	const resultOf = ({ kind, result }: SmashRecord) =>
		kind === 'pot' ? `Còn ${result}` : kind === 'low' ? `Ra ${result} thẻ` : (RESULTS[result] ?? result);
	const when = new Intl.DateTimeFormat('vi-VN', {
		day: '2-digit',
		month: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Asia/Ho_Chi_Minh'
	});
</script>

{#if farm && farm.level < UNLOCK.forge}
	<p class="play-empty">Lò còn nguội. Nâng trại lên cấp {UNLOCK.forge} để nhóm lửa.</p>
{:else if farm}
	<div class="play-tabs" role="group" aria-label="Kiểu lò">
		{#each rooms as { id, label } (id)}
			<button type="button" aria-pressed={room === id} onclick={() => (room = id)}>
				{label}{#if id === 'pot' && farm.pot}<span class="dot">
						<span class="sr-only">, đang đun dở</span>
					</span>{/if}
			</button>
		{/each}
	</div>
	<p class="forge-lead">{rooms.find(({ id }) => id === room)?.lead}</p>
	{#if room === 'smash'}<Smash {store} {gacha} {farm} />
	{:else if room === 'pot'}<PotRoom {store} {gacha} {farm} />
	{:else}<Swap {store} {gacha} {farm} />{/if}

	<details class="forge-history">
		<summary>20 lần gần nhất</summary>
		{#if farm.smashes.length}
			<p class="play-note">
				Con số là cơ hội lúc bấm: lên cấp, trúng, không cháy, hoặc được thêm một thẻ với Lửa nhỏ.
			</p>
			<ul>
				{#each farm.smashes.slice(0, 20) as record, index (index)}
					{@const { at, kind, key, chance, result } = record}
					<li>
						<time datetime={new Date(at).toISOString()}>{when.format(at)}</time>
						<span>
							{KINDS[kind] ?? 'Lò'}{#if key}: {cardOf(key)?.name ?? 'thẻ lạ'}<small>
									{finishName(key)}
								</small>{/if}
						</span>
						<span class="number">{percent(chance)}</span>
						<strong data-result={result}>{resultOf(record)}</strong>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="play-note">Lò chưa đỏ lửa lần nào.</p>
		{/if}
	</details>
{/if}
