<script lang="ts">
	import { ChevronLeft, ChevronRight, Hammer, Shirt, X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { parseKey } from '$lib/domain/farm/cards';
	import { dogIncome } from '$lib/domain/farm/income';
	import type { CardKey, FarmState } from '$lib/domain/farm/types';
	import Bones from './Bones.svelte';
	import FarmDog from './FarmDog.svelte';
	import { dogName, finishName } from './words';

	let {
		farm,
		dog,
		bare = false,
		lively,
		onturn,
		onforge,
		onstyle,
		onmanage,
		onclose
	}: {
		farm: FarmState;
		dog: CardKey;
		/** Only the dog, without its card. */
		bare?: boolean;
		lively: boolean;
		/** To the next dog, or with -1 the one before. */
		onturn: (step: 1 | -1) => void;
		onforge: () => void;
		onstyle: () => void;
		onmanage: () => void;
		onclose: () => void;
	} = $props();
	const STAGE = { x: 50, y: 97, size: 88, go: 0, time: 0, late: 0, row: 0 };
	const rank = $derived(parseKey(dog)?.card.rank);
	const guarding = $derived(farm.guards.includes(dog));
</script>

<div class="dog-focus">
	{#key dog}
		<div class="focus-stage">
			<FarmDog
				dog={{ key: dog, plus: farm.plus[dog] ?? 0, name: farm.names[dog], wear: farm.wear[dog] }}
				place={STAGE}
				{lively}
				onpick={() => {}}
			/>
		</div>
	{/key}
	{#if !bare}
		<button type="button" class="hud-round focus-back" aria-label="Con trước" onclick={() => onturn(-1)}>
			<ChevronLeft size={26} aria-hidden="true" />
		</button>
		<button type="button" class="hud-round focus-next" aria-label="Con sau" onclick={() => onturn(1)}>
			<ChevronRight size={26} aria-hidden="true" />
		</button>
		<section class="focus-card" aria-label="Chó đang xem">
			<div class="focus-name">
				<h2>{dogName(farm, dog)}</h2>
				{#if rank}<span class="focus-rank">{rank}</span>{/if}
				{#if farm.plus[dog]}<span class="plus-tag">+{farm.plus[dog]}</span>{/if}
				<button type="button" class="farm-icon-button" aria-label="Về toàn cảnh" onclick={onclose}>
					<X size={20} aria-hidden="true" />
				</button>
			</div>
			<p>
				{#if finishName(dog)}Bản {finishName(dog).toLowerCase()}.{/if}
				{#if guarding}Đang canh cổng, mặt rất nghiêm.
				{:else}Đang ở ngoài trại, kiếm <Bones n={dogIncome(farm, dog)} />/ngày.{/if}
			</p>
			<div class="focus-actions">
				<Button onclick={onforge}><Hammer /> Đập cộng</Button>
				<Button variant="outline" onclick={onstyle}><Shirt /> Làm đẹp</Button>
				<Button variant="outline" onclick={onmanage}>Quản lý</Button>
			</div>
		</section>
	{/if}
</div>
