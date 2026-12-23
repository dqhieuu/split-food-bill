<script lang="ts">
	import type { FarmState } from '$lib/domain/farm/types';
	import { LEVELS } from '$lib/domain/farm/levels';
	import Bones from './Bones.svelte';
	import { propPicture } from './island';

	let {
		farm,
		busy,
		onroad,
		onupgrade,
		onstars
	}: {
		farm: FarmState;
		busy: boolean;
		onroad: () => void;
		onupgrade: () => void;
		onstars: () => void;
	} = $props();
	const next = $derived(LEVELS[farm.level]);
	const missing = $derived(next ? Math.max(0, next.price - farm.bones) : 0);
	const picture = $derived(next ? propPicture(next.level) : null);
</script>

<div class="level-up">
	{#if next}
		<button type="button" class="slab paper" onclick={onroad}>
			{#if picture}
				<svg viewBox={picture.box} aria-hidden="true"><use href={picture.href} /></svg>
			{/if}
			<span>
				<small>Cấp {next.level} có thêm</small>
				<strong>{next.prop}</strong>
			</span>
		</button>
		<div>
			<button type="button" class="slab dark" data-open="road" onclick={onroad}>
				<strong>67 cấp</strong>
			</button>
			<button
				type="button"
				class="slab green"
				disabled={busy}
				style:--done={Math.min(1, farm.bones / next.price)}
				onclick={() => (missing ? onroad() : onupgrade())}
			>
				<span>
					<strong>Nâng cấp</strong>
					<b><Bones n={next.price} /></b>
				</span>
				<small>
					{#if missing}Còn thiếu <Bones n={missing} />{:else}Đủ xương rồi, nâng thôi{/if}
				</small>
			</button>
		</div>
	{:else}
		<button type="button" class="slab paper" onclick={onstars}>
			<span>
				<small>Trại đã to nhất xóm</small>
				<strong>{farm.trophies ? `${farm.trophies} Sao trên cổng` : 'Gắn Sao để khoe'}</strong>
			</span>
		</button>
		<div>
			<button type="button" class="slab dark" data-open="road" onclick={onroad}>
				<strong>67 cấp</strong>
			</button>
		</div>
	{/if}
</div>
