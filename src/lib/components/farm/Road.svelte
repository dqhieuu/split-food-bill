<script lang="ts">
	import { ArrowUp } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import { DAY_MS } from '$lib/domain/farm/config';
	import { farmRate } from '$lib/domain/farm/income';
	import { ERAS, LEVELS } from '$lib/domain/farm/levels';
	import type { FarmState } from '$lib/domain/farm/types';
	import Bones from './Bones.svelte';
	import { propsAt, sceneFile } from './art';
	import { propPicture } from './island';
	import { isShort, times, timeLeft } from './words';

	let { store, farm, onupgrade }: { store: FarmStore; farm: FarmState; onupgrade: () => void } = $props();
	let list = $state<HTMLElement>();
	const now = $derived(LEVELS[farm.level - 1]);
	const next = $derived(LEVELS[farm.level]);
	const missing = $derived(next ? Math.max(0, next.price - farm.bones) : 0);
	const rate = $derived(farmRate(farm, store.clock));
	const picture = $derived(next ? propPicture(next.level) : null);
	function show(level: number) {
		const row = list?.querySelector<HTMLElement>(`[data-level="${level}"]`);
		// Only the list moves, never the book around it.
		if (list && row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
	}
	// The list opens at the level the farm is on.
	onMount(() => show(farm.level));
</script>

<ul class="road-eras">
	{#each ERAS as { id, name, from } (id)}
		<li class:locked={farm.level < from} aria-current={now.era === id ? 'step' : undefined}>
			<button type="button" onclick={() => show(from)}>
				<svg viewBox="0 0 640 440" aria-hidden="true">
					{#each ['sky', 'land', 'back', ...propsAt(67, id).map((prop) => `p${prop}`)] as part (part)}
						<use href={`${sceneFile(id)}#${part}`} />
					{/each}
				</svg>
				<strong>{name}</strong>
				<small>Từ cấp {from}</small>
			</button>
		</li>
	{/each}
</ul>

<div class="road-columns">
	<ol class="farm-road" bind:this={list} tabindex="-1" aria-label="Cả 67 cấp">
		{#each LEVELS as info (info.level)}
			<li
				class:done={info.level < farm.level}
				aria-current={info.level === farm.level ? 'step' : undefined}
				data-level={info.level}
			>
				<b>{info.level}</b>
				<span>
					<strong>{info.prop}</strong>
					<small>{info.slots} chỗ, {times(info.factor)}{info.unlock ? `. ${info.unlock}` : ''}</small>
				</span>
				{#if info.level > farm.level}<Bones n={info.price} />
				{:else}<em>{info.level === farm.level ? 'Bạn ở đây' : 'Đã có'}</em>{/if}
			</li>
		{/each}
	</ol>

	<section class="road-next" aria-labelledby="road-next">
		{#if next}
			{#if picture}<svg viewBox={picture.box} aria-hidden="true"><use href={picture.href} /></svg>{/if}
			<div>
				<small>Cấp {next.level} có thêm</small>
				<h3 id="road-next">{next.prop}</h3>
				<p>
					Mỗi con kiếm {times(next.factor)}{next.slots > now.slots
						? `, thêm ${next.slots - now.slots} chỗ cho chó`
						: ''}{next.unlock ? `. Mở khóa: ${next.unlock}` : ''}
				</p>
			</div>
			<div class="upgrade-action">
				<div
					class="farm-bar"
					role="progressbar"
					aria-label="Xương để lên cấp"
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={Math.floor(Math.min(1, farm.bones / next.price) * 100)}
				>
					<i style:--done={Math.min(1, farm.bones / next.price)}></i>
				</div>
				<p>
					{#if isShort(next.price)}Giá <Bones n={next.price} full />.
					{/if}
					{#if !missing}Đủ xương rồi, nâng thôi.
					{:else}Còn thiếu <Bones n={missing} />{rate > 0
							? `, đàn chó cần khoảng ${timeLeft((missing / rate) * DAY_MS)}`
							: ''}.{/if}
				</p>
				<Button disabled={store.busy || missing > 0} onclick={onupgrade}>
					<ArrowUp /> Nâng cấp <Bones n={next.price} />
				</Button>
			</div>
		{:else}
			<h3 id="road-next">Hết cấp để lên</h3>
			<p>Trại đã to nhất xóm. Giờ chỉ còn gắn Sao để khoe, ở mục Làm đẹp.</p>
		{/if}
	</section>
</div>
