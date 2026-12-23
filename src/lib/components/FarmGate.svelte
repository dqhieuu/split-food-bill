<!-- In front of the farm until it can be shown: a dog runs home while things arrive, or a word about what is stuck. -->
<script lang="ts">
	import { RefreshCw, X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import RunningDog from './exciter/RunningDog.svelte';

	let {
		progress = 0,
		label = 'Đang mở cổng trại…',
		quick = false,
		error = '',
		onretry
	}: {
		/** How much is here, from 0 to 1. */
		progress?: number;
		label?: string;
		/** Not the first visit: the dog only comes out when the wait gets long. */
		quick?: boolean;
		error?: string;
		onretry?: () => void;
	} = $props();

	/** Where the dog starts and where it slips into its house, in units of the drawing. */
	const RUN = { from: 128, to: 452 };
	const BONES = [212, 282, 352];
	const at = $derived(RUN.from + (RUN.to - RUN.from) * Math.min(1, Math.max(0, progress)));
</script>

<div class="farm-gate">
	<a class="leave" href="/overview" aria-label="Rời trại"><X size={26} aria-hidden="true" /></a>
	{#if error}
		<section class="stuck" aria-label="Khu trại">
			<h2>Cổng trại đang kẹt</h2>
			<p role="alert">{error}</p>
			{#if onretry}<Button onclick={onretry}><RefreshCw /> Thử lại</Button>{/if}
		</section>
	{:else}
		<div class="wait" class:quick>
			<svg viewBox="0 0 640 330" aria-hidden="true">
				<g class="ink">
					<path
						fill="#8a5a34"
						d="M62 214 C84 262 150 270 186 292 C220 312 262 298 300 318 C338 304 392 316 430 290 C476 280 552 262 578 214Z"
					/>
					<path
						fill="#6d4426"
						d="M146 262 C196 268 224 290 300 300 C366 296 420 286 476 262 C440 292 396 312 344 306 L300 318 L258 304 C210 304 176 286 146 262Z"
						stroke="none"
					/>
					<ellipse cx="320" cy="212" rx="262" ry="46" fill="#8fc25f" />
				</g>
				<ellipse cx="300" cy="216" rx="196" ry="17" fill="#d9b878" />
				<path class="grass" d="M96 206l5-13 5 13M118 226l5-13 5 13M556 224l5-13 5 13M404 244l5-13 5 13" />

				{#each BONES as x (x)}
					<g class="bone" class:eaten={at > x - 30} style:transform={`translate(${x}px, 214px)`}>
						<path
							d="M-11-3 A5 5 0 1 0-17 1 A5 5 0 1 0-10 5 L10 5 A5 5 0 1 0 17 1 A5 5 0 1 0 11-3Z"
							transform="rotate(-14)"
						/>
					</g>
				{/each}

				<g class="ink">
					<path fill="#d98d4e" d="M462 220 V136 L509 92 L556 136 V220Z" />
					<path fill="none" d="M462 156H476M542 156H556M462 188H474M544 188H556" />
					<path fill="#c4452f" d="M444 132 L509 74 L574 132 L560 142 L509 97 L458 142Z" />
				</g>
				<path fill="#2a180c" d="M480 220 V170 A29 29 0 0 1 538 170 V220Z" />

				<!-- The doorway cuts the dog off, so it runs into the dark of the house. -->
				<clipPath id="farm-gate-run"><path d="M0 0 H480 V170 A29 29 0 0 1 538 170 V260 H0Z" /></clipPath>
				<g clip-path="url(#farm-gate-run)">
					<g class="runner" style:transform={`translate(${at}px, 178px)`}>
						<g transform="scale(0.86)"><RunningDog /></g>
					</g>
				</g>
			</svg>
			<p role="status">{label}</p>
		</div>
	{/if}
</div>

<style>
	/* The farm hides the rest of the page the same way, once its own styles are here. */
	:global(html:has(.farm-gate)) {
		overflow: hidden;
		scrollbar-gutter: auto;
	}

	:global(
		body:has(.farm-gate)
			:is(.skip-link, #main-sidebar, .topbar, .mobile-camera-bar, .main-shell > footer, .recap-launcher)
	) {
		display: none !important;
	}

	.farm-gate {
		--ink: #2a180c;
		--paper: #8fc25f;
		--run: 0.52s;

		position: fixed;
		inset: 0;
		z-index: 90;
		display: grid;
		place-items: center;
		padding: 1rem;
		overflow: clip;
		color: light-dark(#17352b, #fffaf0);
		background: linear-gradient(
			light-dark(#8fcbe4, #33584a),
			light-dark(#b9e2ee, #1b3027) 60%,
			light-dark(#d6eef0, #0f1a15)
		);
	}

	/* The two rings that turn around the island of the farm. */
	.farm-gate::before,
	.farm-gate::after {
		content: '';
		position: absolute;
		top: 50%;
		left: 50%;
		width: max(74vw, 42rem);
		aspect-ratio: 1;
		border: 1.5px solid #fffaf04d;
		border-radius: 50%;
		translate: -50% -50%;
		pointer-events: none;
	}

	.farm-gate::after {
		width: max(90vw, 52rem);
		border: 1.5px dotted #fffaf040;
	}

	.leave {
		position: absolute;
		top: calc(1.25rem + env(safe-area-inset-top, 0px));
		right: clamp(0.75rem, 2.5vw, 2.25rem);
		z-index: 1;
		display: grid;
		place-items: center;
		width: 3rem;
		height: 3rem;
		border-radius: 0.5rem;
		color: #fffaf0;
		background: #0a120ed6;
	}

	.leave:focus-visible {
		outline: 3px solid #ffc83d;
		outline-offset: 2px;
	}

	.wait {
		z-index: 1;
		display: grid;
		justify-items: center;
		width: min(100%, 38rem);
	}

	.wait p {
		margin-top: 0.75rem;
		font-size: clamp(1.125rem, 1rem + 0.8vw, 1.5rem);
		font-weight: 650;
		text-align: center;
	}

	svg {
		width: 100%;
		height: auto;
		max-height: 60svh;
		overflow: visible;
	}

	.ink {
		stroke: #17120f;
		stroke-width: 4;
		stroke-linejoin: round;
		stroke-linecap: round;
	}

	.grass {
		fill: none;
		stroke: #4f8a34;
		stroke-width: 3;
		stroke-linejoin: round;
		stroke-linecap: round;
	}

	.bone path {
		fill: #fffaf0;
		stroke: #17120f;
		stroke-width: 2.5;
		stroke-linejoin: round;
	}

	.bone.eaten path {
		opacity: 0;
	}

	.stuck {
		z-index: 1;
		display: grid;
		justify-items: center;
		gap: 1rem;
		width: min(100%, 27rem);
		padding: 2rem;
		border-radius: 0.5rem;
		text-align: center;
		text-wrap: balance;
		line-height: 1.6;
		color: #2a180c;
		background: #fbf3e1;
		box-shadow: 0 0.75rem 2rem #0006;
	}

	.stuck h2 {
		font-size: 1.375rem;
		font-weight: 700;
	}

	.quick {
		animation: come-out 200ms 600ms both;
	}

	@keyframes come-out {
		from {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.runner {
			transition: transform 700ms cubic-bezier(0.3, 0.7, 0.3, 1);
		}

		.bone path {
			transition: opacity 150ms 200ms;
		}
	}
</style>
