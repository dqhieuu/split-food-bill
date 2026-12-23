<script lang="ts">
	import { parseKey } from '$lib/domain/farm/cards';
	import { DYES } from '$lib/domain/farm/style';
	import type { CardKey } from '$lib/domain/farm/types';
	import { isColored } from '$lib/domain/gacha';
	import { bodyOf, WEAR_FILE, type Place } from './art';
	import Fire from './Fire.svelte';

	let {
		dog,
		place,
		guard = false,
		lively,
		onpick
	}: {
		dog: {
			key: CardKey;
			plus: number;
			name?: string;
			wear?: { hat?: string; collar?: string; dye?: string };
			/** Bones a day. */
			income?: number;
		};
		place: Place;
		guard?: boolean;
		/** False while nothing may move. */
		lively: boolean;
		onpick: (key: CardKey) => void;
	} = $props();

	const printing = $derived(parseKey(dog.key));
	const picture = $derived(
		printing ? `/gacha/${printing.card.id}${isColored(printing.finish) ? '-color' : ''}.webp` : ''
	);
	const body = $derived(bodyOf(printing?.card.id ?? ''));
	const name = $derived(dog.name || printing?.card.name || 'Chó');
	const hourly = $derived(Math.floor((dog.income ?? 0) / 24));
	const label = $derived(
		[
			name,
			dog.plus > 0 && `cộng ${dog.plus}`,
			guard && 'đang canh cổng',
			!guard && hourly > 0 && `${hourly.toLocaleString('vi-VN')} xương mỗi giờ`
		]
			.filter(Boolean)
			.join(', ')
	);
	const tint = $derived(dyeFilter(dog.wear?.dye));
	let figure = $state<HTMLElement>();

	/** Turns the picture brown first and then to the hue of the dye, which keeps the ink dark. */
	function dyeFilter(id?: string) {
		const color = DYES.find((dye) => dye.id === id)?.color;
		if (!color) return undefined;
		const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
		const hue = (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;
		return `sepia(1) saturate(1.6) hue-rotate(${Math.round(hue - 38)}deg)`;
	}
	function pick() {
		if (lively && !matchMedia('(prefers-reduced-motion: reduce)').matches)
			figure?.animate(
				[
					{ transform: 'none', easing: 'ease-out' },
					{ transform: 'scale(1.14, 0.82)', offset: 0.18, easing: 'cubic-bezier(.2,.7,.4,1)' },
					{ transform: 'translateY(-46%) scale(0.92, 1.1)', offset: 0.5, easing: 'ease-in' },
					{ transform: 'scale(1.12, 0.86)', offset: 0.8, easing: 'ease-out' },
					{ transform: 'none' }
				],
				620
			);
		onpick(dog.key);
	}
</script>

{#if printing}
	<button
		type="button"
		class="farm-dog"
		class:guard
		style:left={`${place.x}%`}
		style:bottom={`${100 - place.y}%`}
		style:width={`${place.size}%`}
		style:z-index={place.row + 1}
		style:--size={place.size}
		style:--go={`${place.go}%`}
		style:--time={`${place.time}s`}
		style:--late={`${-place.late}s`}
		style:--sink={`${100 - body.feet}%`}
		style:--head={`${body.top}%`}
		aria-label={label}
		onclick={pick}
	>
		<span class="farm-dog-walk">
			<span class="farm-dog-shadow"></span>
			<span class="farm-dog-figure" bind:this={figure}>
				<span class="farm-dog-hop">
					<Fire plus={dog.plus} {picture} />
					<img
						class="farm-picture"
						src={picture}
						alt=""
						width="360"
						height="480"
						decoding="async"
						draggable="false"
						style:filter={tint}
					/>
					{#if dog.wear?.collar}
						<svg
							class="farm-collar"
							viewBox="0 0 64 32"
							style:left={`${body.head}%`}
							style:top={`${body.neck}%`}
						>
							<use href={`${WEAR_FILE}#${dog.wear.collar}`} />
						</svg>
					{/if}
					{#if dog.wear?.hat}
						<svg class="farm-hat" viewBox="0 0 64 48" style:left={`${body.head}%`} style:top={`${body.top}%`}>
							<use href={`${WEAR_FILE}#${dog.wear.hat}`} />
						</svg>
					{/if}
				</span>
			</span>
			{#if dog.plus > 0}<span class="farm-plus">+{dog.plus}</span>{/if}
			{#if !guard && hourly > 0}
				<span class="farm-gain">+{hourly.toLocaleString('vi-VN')}<i>/giờ</i></span>
			{/if}
			<span class="farm-tag">{name}</span>
		</span>
	</button>
{/if}
