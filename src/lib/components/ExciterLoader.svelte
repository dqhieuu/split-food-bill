<script lang="ts">
	let { label = 'Đang tải dữ liệu…' }: { label?: string } = $props();
	const spokes = [0, 72, 144, 216, 288];
	const farLegs = [true, false];
</script>

{#snippet wheel()}
	<g class="wheel">
		<circle class="tyre" r="33" />
		<circle class="rim" r="26.5" />
		{#each spokes as angle}
			<path class="spoke" d="M0-5V-27" transform={`rotate(${angle})`} />
		{/each}
		<circle class="ink" r="7.5" />
	</g>
{/snippet}

<div class="exciter-loader" role="status" aria-live="polite" aria-busy="true">
	<span class="sr-only">{label}</span>
	<!-- The view box is centred on x=360, the midpoint between the two axles, so the bike sits dead centre. -->
	<svg viewBox="80 48 560 262" aria-hidden="true">
		<path class="ground" d="M150 301.5H632" />

		<!-- Exciter -->
		<g transform="translate(275 262)">{@render wheel()}</g>
		<g transform="translate(445 262)">{@render wheel()}</g>
		<g class="cut">
			<path d="M340 246 L275 256 Q268 262 275 268 L340 264Z" />
			<path d="M399 172 L411 168 L451 259 Q450 269 441 266Z" />
			<path d="M403 252 A43 43 0 0 1 473 229 L481 224 Q474 216 462 214 A50 50 0 0 0 396 246Z" />
			<path d="M336 234 L386 230 L390 250 L380 273 L346 276 L332 258Z" />
			<path
				d="M388 258 Q386 284 352 283 L330 281 L288 262 Q281 256 286 250 Q290 246 297 249 L338 268 L368 270Z"
			/>
			<path d="M246 184 L231 207 L226 225 L233 227 L240 212 L260 194Z" />
			<path
				d="M407 158 L430 167 L443 187 L426 201 L419 217 L400 248 L371 259 L350 242 L343 222 L308 213 L262 197 L222 178 L226 170 L284 176 L342 196 L362 205 L384 191 L397 172Z"
			/>
			<path
				d="M228 169 C250 163 278 169 294 175 C304 183 318 188 334 190 L356 201 L340 208 L298 197 L236 178Z"
			/>
			<path d="M392 151 L416 146 L425 158 L408 168 L396 164Z" />
		</g>
		<path class="slit" d="M424 176 L436 186 L421 192" />
		<path class="slit" d="M412 206 L372 226 L352 220 M400 232 L374 243" />

		<!-- Pillion -->
		<g class="cut">
			<path
				d="M274 184 L252 176 L262 170 L254 161 L270 158 C270 138 278 118 292 107 C304 99 320 103 323 115 C326 130 320 152 316 170 L314 188Z"
			/>
			<path
				d="M299 82 L334 78 L340 89 L335 92 L336 97 L328 103 L318 101 L313 114 L295 108Z M298 88 C294 69 307 60 320 61 C333 62 339 70 338 80 L300 88 L284 93 L283 88Z"
			/>
		</g>

		<!-- Driver -->
		<g class="cut">
			<path
				d="M317 184 C316 162 332 134 353 117 C364 109 383 113 385 126 C387 140 376 154 368 168 L358 196 L322 194Z"
			/>
			<path
				d="M373 100 L409 96 L415 106 L409 109 L409 114 L402 120 L391 118 L384 130 L365 122Z M368 104 C365 83 379 73 394 74 C408 75 415 86 415 94 L426 97 L425 101 L372 106Z"
			/>
			<path
				d="M325 176 C346 169 381 183 395 193 C402 199 400 208 393 212 L375 246 L394 252 L394 259 L357 259 L359 244 L373 209 C357 207 336 203 325 197Z"
			/>
			<path
				d="M361 121 C370 115 383 119 385 128 L389 149 L405 143 C413 142 415 152 408 155 L387 167 C379 169 373 165 372 158Z"
			/>
		</g>

		<!-- Net, then the pillion's arm and leg, which are nearest to the viewer -->
		<path class="pole-gap" d="M256 171.5 L498 112.5" />
		<path class="pole" d="M256 171.5 L498 112.5" />
		<g class="net">
			<path d="M497 113 C492 142 494 168 509 182 C520 190 536 176 545 158 C553 140 559 118 559 98" />
			<path
				d="M506 117 C501 141 501 165 509 182 M519 118 C516 143 513 166 510 182 M533 115 C532 141 525 165 512 182 M546 109 C545 134 535 161 514 182"
			/>
			<path
				d="M495 132 C508 142 542 136 558 117 M495 148 C508 157 538 152 552 137 M499 164 C510 171 532 167 544 156"
			/>
			<ellipse class="hoop" cx="528" cy="105.2" rx="32" ry="12.5" transform="rotate(-13.7 528 105.2)" />
		</g>
		<g class="cut">
			<path
				d="M276 170 C296 163 331 178 350 192 C357 198 355 207 348 211 L332 247 L347 252 L347 259 L311 259 L313 246 L327 205 C310 201 288 198 276 189Z"
			/>
			<path
				d="M296 114 C304 106 319 111 319 122 L315 145 L333 144 C342 145 343 159 334 160 L307 163 C299 163 296 157 297 149Z"
			/>
		</g>

		<!-- Dog: legs are shoulder/hip and lower-leg groups, each pivoting on its own origin -->
		<g transform="translate(566 250)">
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
							<path
								class="tail"
								d="M3 3 C-10 2-20-8-15-19 C-13-24-7-25-4-21 C-8-21-10-17-8-13 C-6-7 0-5 5-6Z"
							/>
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
		</g>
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

	.ink,
	.cut path,
	.leg path,
	.tail,
	.ear {
		fill: var(--ink);
	}

	/* A paper-coloured edge keeps overlapping silhouettes readable, like stacked cut-outs. */
	.cut path {
		stroke: var(--paper);
		stroke-width: 4;
		stroke-linejoin: round;
		paint-order: stroke;
	}

	.slit {
		fill: none;
		stroke: var(--paper);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.ground {
		stroke: var(--md-sys-color-outline);
		stroke-width: 2.5;
		stroke-linecap: round;
	}

	.tyre,
	.rim,
	.spoke,
	.pole,
	.pole-gap,
	.net path,
	.hoop {
		fill: none;
		stroke: var(--ink);
		stroke-linecap: round;
	}

	.tyre {
		stroke-width: 9;
	}

	.rim {
		stroke-width: 2;
	}

	.spoke {
		stroke-width: 5.5;
	}

	.pole {
		stroke-width: 5;
	}

	.pole-gap {
		stroke: var(--paper);
		stroke-width: 11;
	}

	.net path {
		stroke-width: 1.6;
	}

	.net .hoop {
		stroke-width: 4;
	}

	.leg.far path {
		fill: color-mix(in srgb, var(--ink) 62%, var(--paper));
	}

	.wheel {
		animation: roll 0.7s linear infinite;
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

	@keyframes roll {
		to {
			transform: rotate(1turn);
		}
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
		.exciter-loader * {
			animation: none;
		}
	}
</style>
