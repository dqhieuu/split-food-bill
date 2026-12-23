<script lang="ts">
	import ExciterBike from './exciter/ExciterBike.svelte';
	import RunningDog from './exciter/RunningDog.svelte';
	let { label = 'Đang tải dữ liệu…' }: { label?: string } = $props();
</script>

<div class="exciter-loader" role="status" aria-live="polite" aria-busy="true">
	<span class="sr-only">{label}</span>
	<!-- The view box is centred on the whole chase, tail light to running dog, not on the bike alone. -->
	<svg viewBox="113 48 560 262" aria-hidden="true">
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

		/* Everything the page has to itself: beside the sidebar, between the top bar and the footer. */
		position: fixed;
		inset: 4.8125rem 0 3.75rem 15.9375rem;
		display: grid;
		/* A fixed row lets the picture shrink on a phone held sideways. */
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		place-items: center;
		padding: 1rem;
	}

	@media (max-width: 48rem) {
		.exciter-loader {
			inset: 4.0625rem 0 0;
		}
	}

	svg {
		width: min(100%, 40rem);
		height: auto;
		max-height: 100%;
		overflow: visible;
	}

	.ground {
		stroke: var(--md-sys-color-outline);
		stroke-width: 2.5;
		stroke-linecap: round;
	}
</style>
