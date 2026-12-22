<script lang="ts">
	import type { RankId } from '$lib/domain/gacha';

	/** What the dog is hiding in, one act per rank. All of them break open on `[data-phase='show']`. */
	let { rank }: { rank: RankId } = $props();
	const bite = 'M200 178L188 194L206 208L190 224L208 240L194 256L202 272';
	const orbit = [0, 45, 90, 135, 180, 225, 270, 315];
	const cracks = [
		'M200 330L150 352L92 346L40 372',
		'M200 330L262 350L306 342L366 370',
		'M200 330L190 362L214 392'
	];
</script>

{#snippet paw(x: number, y: number, size: number)}
	<g transform={`translate(${x} ${y}) scale(${size})`}>
		<ellipse cy="12" rx="22" ry="18" />
		<ellipse cx="-26" cy="-8" rx="9" ry="12" transform="rotate(-24 -26 -8)" />
		<ellipse cx="-10" cy="-22" rx="9" ry="13" />
		<ellipse cx="10" cy="-22" rx="9" ry="13" />
		<ellipse cx="26" cy="-8" rx="9" ry="12" transform="rotate(24 26 -8)" />
	</g>
{/snippet}

<svg class="act" viewBox="0 0 400 400" aria-hidden="true">
	{#if rank === 'C'}
		<!-- A cardboard box that cannot keep still -->
		<g class="act-shake">
			<path class="line tan box-tail" d="M262 200C300 176 306 140 296 108C318 128 330 176 292 212Z" />
			<path class="line card-dark" d="M110 192H290V204H110Z" />
			<g class="box-peek">
				<path class="line tan" d="M150 206C146 160 254 160 250 206Z" />
				<circle class="ink" cx="184" cy="190" r="5" /><circle class="ink" cx="216" cy="190" r="5" />
			</g>
			<path class="line card" d="M104 200H296L286 336H114Z" />
			<path class="tape" d="M186 200H214V244H186Z" />
			<g class="ink">{@render paw(200, 288, 0.9)}</g>
			<path class="line card-dark box-flap-left" d="M104 200L118 178H202V200Z" />
			<path class="line card-dark box-flap-right" d="M296 200L282 178H198V200Z" />
		</g>
	{:else if rank === 'U'}
		<!-- A kennel with something looking out -->
		<g class="act-shake">
			<path class="line tan" d="M122 196H278V336H122Z" />
			<path class="ink" d="M160 336V268A40 40 0 0 1 240 268V336Z" />
			<g class="kennel-eyes">
				<ellipse cx="184" cy="282" rx="10" ry="13" /><ellipse cx="216" cy="282" rx="10" ry="13" />
				<circle class="ink" cx="186" cy="284" r="4.5" /><circle class="ink" cx="214" cy="284" r="4.5" />
			</g>
			<g class="kennel-roof">
				<path class="line red" d="M92 206L200 100L308 206Z" />
				<path class="line cream" d="M172 172H228V190H172Z" />
				<circle class="line cream" cx="172" cy="174" r="8" /><circle
					class="line cream"
					cx="172"
					cy="188"
					r="8"
				/>
				<circle class="line cream" cx="228" cy="174" r="8" /><circle
					class="line cream"
					cx="228"
					cy="188"
					r="8"
				/>
			</g>
		</g>
	{:else if rank === 'R'}
		<!-- A bone between two rows of teeth -->
		<g class="bone-left">
			<path
				class="line cream"
				d={`${bite}H112C112 312 52 306 58 262C24 250 26 204 58 190C52 146 112 140 112 178Z`}
			/>
		</g>
		<g class="bone-right">
			<path
				class="line cream"
				d={`${bite}H288C288 312 348 306 342 262C376 250 374 204 342 190C348 146 288 140 288 178Z`}
			/>
		</g>
		<g class="jaw-top">
			<path class="line red" d="M96 -20H304V96C304 128 96 128 96 96Z" />
			<path
				class="line white"
				d="M112 104L132 146L152 112L176 154L200 114L224 154L248 112L268 146L288 104Z"
			/>
		</g>
		<g class="jaw-bottom">
			<path class="line red" d="M96 420H304V350C304 318 96 318 96 350Z" />
			<path
				class="line white"
				d="M112 342L132 300L152 334L176 292L200 332L224 292L248 334L268 300L288 342Z"
			/>
		</g>
	{:else if rank === 'SR'}
		<!-- A dog digging up a chest -->
		<g class="chest">
			<path class="light-cone" d="M150 250L70 20H330L250 250Z" />
			<path class="line gold" d="M130 250H270V322H130Z" />
			<path class="line ink" d="M192 250H208V322H192Z" />
			<circle class="line cream" cx="200" cy="268" r="11" />
			<path class="line gold chest-lid" d="M130 250C130 204 270 204 270 250Z" />
		</g>
		{#each [0, 1, 2, 3, 4, 5, 6] as clod}
			<circle class="dirt" cx="186" cy="306" r={6 + (clod % 3) * 3} style:--clod={clod} />
		{/each}
		<path class="line soil" d="M-900 372C-200 372 40 300 200 304C360 300 600 372 1300 372V1200H-900Z" />
		<g class="digger">
			<path class="ink digger-tail" d="M168 232C150 210 148 184 160 166C176 180 184 206 184 230Z" />
			<path class="ink" d="M150 326C132 262 172 222 214 236C262 250 268 300 252 326Z" />
			<path class="ink digger-paw" d="M232 300C262 296 276 312 272 332H238Z" />
			<path class="ink" d="M150 300L142 338H172L176 304Z" />
		</g>
	{:else if rank === 'SSR'}
		<!-- A howl that splits the moon -->
		<g class="moon-left">
			<path class="line moon" d="M206 40A124 124 0 0 0 206 288L190 244L212 206L186 164L210 122L194 82Z" />
			<circle class="crater" cx="132" cy="138" r="18" /><circle class="crater" cx="156" cy="224" r="12" />
		</g>
		<g class="moon-right">
			<path class="line moon" d="M206 40A124 124 0 0 1 206 288L190 244L212 206L186 164L210 122L194 82Z" />
			<circle class="crater" cx="270" cy="108" r="13" /><circle class="crater" cx="262" cy="196" r="22" />
		</g>
		<path class="ink" d="M-900 470C-200 440 60 326 200 330C340 326 600 440 1300 470V1200H-900Z" />
		{#each [0, 1, 2] as ring}<circle class="howl" cx="176" cy="204" r="26" style:--ring={ring} />{/each}
		<path
			class="ink howler"
			d="M244 336C262 300 256 268 232 250L226 232C216 226 204 220 184 200L176 206L186 222L180 230C190 244 198 254 200 268C194 292 190 312 188 336ZM226 232L246 226L234 246Z"
		/>
	{:else}
		<!-- A paw from the sky, over a golden seal -->
		<g class="seal">
			<circle r="132" /><circle r="112" />
			{#each orbit as angle}<path d="M0-112L14-132L0-152L-14-132Z" transform={`rotate(${angle})`} />{/each}
		</g>
		<path class="pillar" d="M130 -60H270V340H130Z" />
		{#each cracks as d, index}<path class="crack" {d} pathLength="100" style:--crack={index} />{/each}
		<g class="giant-paw">
			<path class="line night" d="M136 -260H264V120H136Z" />
			<g class="line night">{@render paw(200, 214, 3.7)}</g>
			<g class="pads">
				<ellipse cx="200" cy="262" rx="50" ry="40" />
				<ellipse cx="106" cy="186" rx="18" ry="25" /><ellipse cx="164" cy="136" rx="18" ry="27" />
				<ellipse cx="236" cy="136" rx="18" ry="27" /><ellipse cx="294" cy="186" rx="18" ry="25" />
			</g>
		</g>
		<g class="orbit">
			{#each orbit as angle}<g transform={`rotate(${angle}) translate(0 -168)`}>
					{@render paw(0, 0, 0.6)}
				</g>{/each}
		</g>
	{/if}
</svg>
