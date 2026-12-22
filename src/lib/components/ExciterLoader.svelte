<script lang="ts">
	import ExciterBike from './exciter/ExciterBike.svelte';
	import RunningDog from './exciter/RunningDog.svelte';
	let { label = 'Đang tải dữ liệu…' }: { label?: string } = $props();
</script>

<div class="exciter-loader" role="status" aria-live="polite" aria-busy="true">
	<span class="sr-only">{label}</span>
	<!-- The view box is centred on x=360, the midpoint between the two axles, so the bike sits dead centre. -->
	<svg viewBox="80 48 560 262" aria-hidden="true">
		<path class="ground" d="M150 301.5H632" />
		<ExciterBike />
		<g transform="translate(566 250)"><RunningDog /></g>
	</svg>
</div>

<style>
	.exciter-loader {
		--ink: var(--md-sys-color-on-surface);
		--paper: var(--md-sys-color-background);
		--run: 0.52s;

		display: grid;
		place-items: center;
		min-height: 65dvh;
	}

	svg {
		width: min(100%, 40rem);
		height: auto;
		overflow: visible;
	}

	.ground {
		stroke: var(--md-sys-color-outline);
		stroke-width: 2.5;
		stroke-linecap: round;
	}
</style>
