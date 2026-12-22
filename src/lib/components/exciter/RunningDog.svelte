<svelte:options namespace="svg" />

<!-- A galloping dog around its own origin; set --run for the stride and --ink, --paper for the colours. -->
<script lang="ts">
	const farLegs = [true, false];
</script>

<!-- Dog: legs are shoulder/hip and lower-leg groups, each pivoting on its own origin -->
<g class="dog">
	{#each farLegs as far}
		<g class={['leg', { far }]}>
			<g transform="translate(-25 -2)">
				<g class="hind-upper">
					<path d="M-10-8 C-13 4-9 14-4 23 L5 24 C11 14 13 2 9-9Z" />
					<g transform="translate(0 21)">
						<g class="hind-lower">
							<path d="M-5-2 L5-2 C5 6-3 10-4 15 L-1 26 L6 28 L5 31 L-6 31 L-11 15 C-9 8-5 4-5-2Z" />
						</g>
					</g>
				</g>
			</g>
			<g transform="translate(21 0)">
				<g class="front-upper">
					<path d="M-8-8 C-8 6-5 16-4 27 L4 27 C6 14 9 4 9-8Z" />
					<g transform="translate(0 25)">
						<g class="front-lower">
							<path d="M-4-2 L4-2 L3 18 L10 21 L9 25 L-3 25Z" />
						</g>
					</g>
				</g>
			</g>
		</g>
		{#if far}
			<g transform="translate(-32 -9)">
				<path class="tail" d="M3 3 C-10 2-20-8-15-19 C-13-24-7-25-4-21 C-8-21-10-17-8-13 C-6-7 0-5 5-6Z" />
			</g>
			<path
				class="ink"
				d="M-35-4 C-37-14-26-19-14-17 C0-15 12-17 21-20 C30-23 35-31 41-36 C46-40 53-38 56-34 L68-28 C71-26 70-23 67-22 L57-24 L65-17 L53-17 C48-16 45-11 42-5 C40 5 34 13 24 14 C12 13 2 6-8 4 C-16 4-24 10-32 6 C-36 4-36 0-35-4Z"
			/>
			<g transform="translate(43 -34)">
				<path class="ear" d="M-4 4 L-15-9 L6-3Z" />
			</g>
		{/if}
	{/each}
</g>

<style>
	.ink,
	.leg path,
	.tail,
	.ear {
		fill: var(--ink);
	}

	.leg.far path {
		fill: color-mix(in srgb, var(--ink) 62%, var(--paper));
	}

	.dog,
	.tail,
	.ear,
	.hind-upper,
	.hind-lower,
	.front-upper,
	.front-lower {
		animation: var(--run) ease-in-out infinite;
	}

	.dog {
		animation-name: bound;
	}

	.tail {
		animation-name: tail;
	}

	.ear {
		animation-name: ear;
	}

	.hind-upper {
		animation-name: hind-upper;
	}

	.hind-lower {
		animation-name: hind-lower;
	}

	.front-upper {
		animation-name: front-upper;
	}

	.front-lower {
		animation-name: front-lower;
	}

	/* The far pair lands just after the near pair, which is what makes it a gallop and not a hop. */
	.leg.far :is(.hind-upper, .hind-lower, .front-upper, .front-lower) {
		animation-delay: calc(var(--run) * -0.88);
	}

	@keyframes bound {
		0%,
		100% {
			transform: translateY(-5px) rotate(-3deg) scaleX(1.04);
		}
		30% {
			transform: translateY(1px) rotate(4deg) scaleX(1);
		}
		52% {
			transform: translateY(-4px) rotate(2deg) scaleX(0.94);
		}
		76% {
			transform: translateY(1px) rotate(-5deg) scaleX(1);
		}
	}

	@keyframes hind-upper {
		0%,
		100% {
			transform: rotate(48deg);
		}
		24% {
			transform: rotate(14deg);
		}
		50% {
			transform: rotate(-50deg);
		}
		64% {
			transform: rotate(-26deg);
		}
		84% {
			transform: rotate(18deg);
		}
	}

	@keyframes hind-lower {
		0%,
		100% {
			transform: rotate(8deg);
		}
		22% {
			transform: rotate(62deg);
		}
		50% {
			transform: rotate(14deg);
		}
		66%,
		84% {
			transform: rotate(4deg);
		}
	}

	@keyframes front-upper {
		0%,
		100% {
			transform: rotate(-60deg);
		}
		20% {
			transform: rotate(-26deg);
		}
		40% {
			transform: rotate(24deg);
		}
		54% {
			transform: rotate(48deg);
		}
		78% {
			transform: rotate(-12deg);
		}
	}

	@keyframes front-lower {
		0%,
		100% {
			transform: rotate(6deg);
		}
		20%,
		40% {
			transform: rotate(0deg);
		}
		54% {
			transform: rotate(30deg);
		}
		72% {
			transform: rotate(84deg);
		}
		88% {
			transform: rotate(46deg);
		}
	}

	@keyframes tail {
		0%,
		100% {
			transform: rotate(-14deg);
		}
		50% {
			transform: rotate(12deg);
		}
	}

	@keyframes ear {
		0%,
		100% {
			transform: rotate(-14deg);
		}
		50% {
			transform: rotate(10deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.dog,
		.dog * {
			animation: none;
		}
	}
</style>
