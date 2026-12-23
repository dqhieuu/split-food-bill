<script module lang="ts">
	import type { Loss } from '$lib/domain/farm/marks';

	/** Said after the name of the dog, for those who cannot see the mark. */
	export const LOSS_WORDS: Record<Loss, string> = {
		stolen: 'đã bị trộm mất',
		broken: 'đã vỡ',
		gone: 'đã rời trại'
	};
</script>

<script lang="ts">
	let { how }: { how: Loss } = $props();
</script>

<!-- Lies over a picture without taking room, taps or drags. -->
<span class="lost-mark" data-how={how} aria-hidden="true">
	{#if how === 'broken'}
		<svg viewBox="0 0 90 120" preserveAspectRatio="none">
			<g>
				<path
					class="gap"
					d="M57 -2 50 16 60 29 45 47 54 61 36 78 44 93 31 122 37 122 51 94 43 79 61 62 52 48 67 30 57 17 65 -2Z"
				/>
				<path
					class="split"
					d="M50 16 34 24 27 38 14 42M60 29 74 36 80 49 92 53M45 47 30 55 22 68M54 61 70 70 74 84 88 92M36 78 20 86 13 101M44 93 58 103 61 122"
				/>
			</g>
		</svg>
	{:else}
		<span>{how === 'stolen' ? 'Đã mất' : 'Đã rời trại'}</span>
	{/if}
</span>

<style>
	.lost-mark {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		container-type: inline-size;
		pointer-events: none;
	}
	/* Ink on card art, which looks the same in both themes. */
	.lost-mark > span {
		padding: 0.08em 0.4em 0.12em;
		border: 0.12em solid #b3201a;
		border-radius: 0.25em;
		outline: 0.05em solid #b3201a;
		outline-offset: -0.24em;
		font-family: var(--font-serif);
		font-size: clamp(0.75rem, 17cqi, 2rem);
		font-weight: 900;
		line-height: 1.35;
		white-space: nowrap;
		text-transform: uppercase;
		color: #b3201a;
		background: #fff6e8eb;
		box-shadow: 0 0.1em 0.4em #0006;
		rotate: -14deg;
	}
	[data-how='gone'] > span {
		border-color: #33506e;
		outline-color: #33506e;
		font-size: clamp(0.625rem, 12.5cqi, 1.5rem);
		color: #33506e;
	}
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}
	.gap {
		fill: #14100e;
		stroke: #fff;
		stroke-width: 1.4;
		stroke-linejoin: round;
	}
	.split {
		fill: none;
		stroke: #14100e;
		stroke-width: 1.6;
		stroke-linejoin: bevel;
		filter: drop-shadow(0.5px 0.5px 0 #fff);
	}
	@media (prefers-reduced-motion: no-preference) {
		.lost-mark > * {
			animation: lost-mark 260ms cubic-bezier(0.2, 0.9, 0.3, 1.2) backwards;
		}
	}
	@keyframes lost-mark {
		from {
			opacity: 0;
			transform: scale(1.5);
		}
	}
</style>
