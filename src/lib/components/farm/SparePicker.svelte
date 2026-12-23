<script lang="ts">
	import { Minus, Plus } from '@lucide/svelte';
	import type { GachaState } from '$lib/domain/check-in';
	import { heldKeys, parseKey, spare } from '$lib/domain/farm/cards';
	import type { CardKey, FarmState } from '$lib/domain/farm/types';
	import { RANKS, isColored, type CardKind } from '$lib/domain/gacha';
	import Bones from './Bones.svelte';
	import { cardName, finishName } from './words';

	let {
		collection,
		farm,
		kind,
		worth,
		unit,
		picked = $bindable({})
	}: {
		collection: GachaState;
		farm: FarmState;
		kind?: CardKind;
		/** What one copy gives. */
		worth: (key: CardKey) => number;
		unit: 'bones' | 'points';
		picked: Partial<Record<CardKey, number>>;
	} = $props();
	const rows = $derived(
		heldKeys(collection, farm, kind)
			.map((key) => ({ key, left: spare(collection, farm, key), printing: parseKey(key)! }))
			.filter(({ left }) => left > 0)
	);
	const ranks = $derived(
		RANKS.map(({ id, name }) => {
			const own = rows.filter(({ printing }) => printing.card.rank === id);
			return {
				id,
				name,
				own,
				total: own.reduce((sum, { left }) => sum + left, 0),
				all: own.length > 0 && own.every(({ key, left }) => (picked[key] ?? 0) >= left)
			};
		}).filter(({ own }) => own.length)
	);

	function set(key: CardKey, count: number) {
		const { [key]: _, ...others } = picked;
		picked = count > 0 ? { ...others, [key]: count } : others;
	}
	function toggleRank({ own, all }: (typeof ranks)[number]) {
		const next = { ...picked };
		for (const { key, left } of own) {
			if (all) delete next[key];
			else next[key] = left;
		}
		picked = next;
	}
</script>

{#if rows.length}
	<div class="farm-chips" role="group" aria-label="Chọn hết theo bậc">
		{#each ranks as rank (rank.id)}
			<button type="button" class="farm-chip" aria-pressed={rank.all} onclick={() => toggleRank(rank)}>
				Hết {rank.name} <small>{rank.total}</small>
			</button>
		{/each}
	</div>
	<ul class="spare-list">
		{#each rows as { key, left, printing } (key)}
			{@const count = Math.min(left, picked[key] ?? 0)}
			{@const name = cardName(key)}
			<li class:on={count > 0} data-rank={printing.card.rank}>
				<img
					src={`/gacha/${printing.card.id}${isColored(printing.finish) ? '-color' : ''}.webp`}
					alt=""
					width="360"
					height="480"
					loading="lazy"
					decoding="async"
				/>
				<span class="spare-words">
					<strong>{name}</strong>
					<small>
						{[finishName(key), `dư ${left}`].filter(Boolean).join(', ')} ·
						{#if unit === 'bones'}<Bones n={worth(key)} />{:else}{worth(key).toLocaleString('vi-VN')} điểm{/if}
					</small>
				</span>
				<span class="stepper">
					<button
						type="button"
						aria-label={`Bớt 1 ${name}`}
						disabled={!count}
						onclick={() => set(key, count - 1)}
					>
						<Minus size={16} />
					</button>
					<output aria-label={`Đang chọn ${count} ${name}`}>{count}</output>
					<button
						type="button"
						aria-label={`Thêm 1 ${name}`}
						disabled={count >= left}
						onclick={() => set(key, count + 1)}
					>
						<Plus size={16} />
					</button>
				</span>
			</li>
		{/each}
	</ul>
{:else}
	<p class="farm-empty">
		{kind === 'food' ? 'Chưa có món nào dư.' : 'Chưa có thẻ nào dư.'} Bản cuối cùng của mỗi thẻ luôn được giữ lại.
	</p>
{/if}
