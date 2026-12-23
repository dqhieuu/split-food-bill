<script lang="ts">
	import { ArrowUp, Map as MapIcon } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import { DAY_MS } from '$lib/domain/farm/config';
	import { farmRate } from '$lib/domain/farm/income';
	import { LEVELS } from '$lib/domain/farm/levels';
	import type { FarmState } from '$lib/domain/farm/types';
	import Bones from './Bones.svelte';
	import { isShort, times, timeLeft, type Attempt } from './words';

	let { store, farm, attempt }: { store: FarmStore; farm: FarmState; attempt: Attempt } = $props();
	let open = $state(false);
	const now = $derived(LEVELS[farm.level - 1]);
	const next = $derived(LEVELS[farm.level]);
	const missing = $derived(next ? Math.max(0, next.price - farm.bones) : 0);
	const rate = $derived(farmRate(farm, store.clock));

	const upgrade = () =>
		attempt(
			store.post('upgrade', { level: next.level }),
			`Trại lên cấp ${next.level}, có thêm ${next.prop}!${next.unlock ? ` Mở khóa: ${next.unlock}.` : ''}`
		);
	/** Opens the list at the level the farm is on. */
	function reveal(event: Event) {
		event.preventDefault();
		const row = document.querySelector<HTMLElement>('.farm-road [aria-current]');
		row?.focus({ preventScroll: true });
		row?.scrollIntoView({ block: 'center' });
	}
</script>

<div class="upgrade-card">
	{#if next}
		<div class="upgrade-words">
			<small>Cấp {next.level} có thêm</small>
			<strong>{next.prop}</strong>
			<span>
				Mỗi con kiếm {times(next.factor)}{next.slots > now.slots
					? `, thêm ${next.slots - now.slots} chỗ cho chó`
					: ''}{next.unlock ? `. Mở khóa: ${next.unlock}` : ''}
			</span>
		</div>
		<div class="upgrade-action">
			<Button disabled={store.busy || missing > 0} onclick={upgrade}>
				<ArrowUp /> Nâng cấp <Bones n={next.price} />
			</Button>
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
			<small>
				{#if isShort(next.price)}Giá <Bones n={next.price} full />.
				{/if}
				{#if !missing}Đủ xương rồi, nâng thôi.
				{:else}Còn thiếu <Bones n={missing} />{rate > 0
						? `, đàn chó cần khoảng ${timeLeft((missing / rate) * DAY_MS)}`
						: ''}{/if}
			</small>
		</div>
	{:else}
		<div class="upgrade-words">
			<small>Cấp 67</small>
			<strong>Hết cấp để lên</strong>
			<span>Trại đã to nhất xóm. Giờ chỉ còn gắn Sao để khoe, ở mục Làm đẹp.</span>
		</div>
	{/if}
	<Button variant="ghost" class="upgrade-road" onclick={() => (open = true)}>
		<MapIcon /> Xem cả 67 cấp
	</Button>
</div>

<Modal
	bind:open
	title="Đường lên cấp 67"
	description="Mỗi cấp trại có thêm một món, và cả đàn kiếm thêm 4%."
	wide
	onOpenAutoFocus={reveal}
>
	<ol class="farm-road">
		{#each LEVELS as info (info.level)}
			<!-- Only -1: focus lands on the current level when the list opens. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<li
				class:done={info.level < farm.level}
				aria-current={info.level === farm.level ? 'step' : undefined}
				tabindex={info.level === farm.level ? -1 : undefined}
			>
				{#if info.level === 1 || LEVELS[info.level - 2].era !== info.era}<h3>{info.eraName}</h3>{/if}
				<div>
					<b>{info.level}</b>
					<span>
						<strong>{info.prop}</strong>
						<small>
							{info.slots} chỗ, {times(info.factor)}{info.unlock ? `. ${info.unlock}` : ''}
						</small>
					</span>
					{#if info.level > farm.level}<Bones n={info.price} />
					{:else}<em>{info.level === farm.level ? 'Bạn ở đây' : 'Đã có'}</em>{/if}
				</div>
			</li>
		{/each}
	</ol>
</Modal>
