<script lang="ts">
	import { untrack } from 'svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import type { RankId, PullResult } from '$lib/domain/gacha';
	import { finishOf, highlightOf } from '$lib/domain/gacha';
	import { TWISTS, idleThrottle, stepThrottle } from '$lib/domain/throttle';
	import { createChaseCanvas, type ChaseCanvas } from '$lib/graphics/chase-canvas';
	import ExciterBike from '../exciter/ExciterBike.svelte';
	import RunningDog from '../exciter/RunningDog.svelte';
	import SoundToggle from './SoundToggle.svelte';

	let {
		drawn,
		onDone,
		onFail
	}: {
		/** Already on its way from the server: nothing done here can change the cards. */
		drawn: Promise<PullResult[]>;
		onDone: (results: PullResult[]) => void;
		onFail: (cause: unknown) => void;
	} = $props();

	type Stage = 'rev' | 'launch' | 'drift' | 'catch' | 'burst';
	const ACCENTS: Record<RankId, string> = {
		C: '#8fb0ff',
		U: '#4fd6cb',
		R: '#d7dde8',
		SR: '#ffd23f',
		SSR: '#ff9fe0',
		UR: '#ff4d5e'
	};
	const LAUNCH_MS = 750;
	const DRIFT_MS = 1250;
	const CATCH_MS = 420;
	const BURST_MS = { plain: 1250, color: 1600, foil: 1800, prism: 2400 };

	let stage = $state<Stage>('rev');
	let throttle = $state.raw(idleThrottle);
	let held = $state(false);
	let results = $state.raw<PullResult[] | null>(null);
	let canvas = $state<HTMLCanvasElement>();
	let scene = $state<HTMLElement>();
	let bike = $state<HTMLElement>();
	let finished = false;
	const best = $derived(results ? highlightOf(results) : undefined);
	const accent = $derived(best ? ACCENTS[best.card.rank] : '#ffd23f');
	const legendary = $derived(best?.card.rank === 'UR' || best?.card.rank === 'SSR');
	const shout = $derived.by(() => {
		if (!best || !results) return '';
		if (best.finish !== 'plain') return `${finishOf(best.finish).name}!`;
		if (legendary) return best.card.rank === 'UR' ? 'Ultra Rare!' : 'Super Super Rare!';
		return results.length > 1 ? `Tóm gọn ${results.length} con!` : 'Bắt được rồi!';
	});
	const hint = $derived.by(() => {
		if (stage !== 'rev') return '';
		if (throttle.power >= 1) return 'Nhả ga!';
		if (!throttle.twist) return 'Giữ để vặn ga';
		return throttle.held ? 'Vặn nữa' : `Vặn tiếp, còn ${TWISTS - throttle.twist || 1} hồi`;
	});
	const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	function finish() {
		if (finished) return;
		finished = true;
		drawn.then(onDone, onFail);
	}

	/** A point of the scene, given in fractions of an element's box. */
	function pointOf(element: HTMLElement | undefined, x: number, y: number) {
		const box = element?.getBoundingClientRect();
		const base = scene?.getBoundingClientRect();
		return box && base
			? { x: box.left - base.left + box.width * x, y: box.top - base.top + box.height * y }
			: { x: 0, y: 0 };
	}

	async function ride(effects: ChaseCanvas) {
		stage = 'launch';
		gachaSound.play((synth) => synth.launch());
		effects.setSpeed(1.5);
		// A slow connection only makes the straight longer.
		const [cards] = await Promise.all([drawn, pause(LAUNCH_MS)]);
		if (finished) return;
		results = cards;
		stage = 'drift';
		gachaSound.play((synth) => synth.drift());
		effects.setSpeed(2.4);
		await pause(DRIFT_MS);
		stage = 'catch';
		gachaSound.play((synth) => synth.capture());
		effects.setSpeed(0.5);
		await pause(CATCH_MS);
		if (finished || !best) return finish();
		stage = 'burst';
		const { finish: printing } = best;
		gachaSound.play((synth) => synth.burst({ finish: printing, legendary }));
		effects.setSpeed(0);
		const net = pointOf(bike, 0.9, 0.38);
		effects.burst(net.x, net.y, {
			finish: best.finish,
			accent,
			legendary,
			comets: cards.length > 1 ? cards.map((card) => card.finish) : []
		});
		await pause(legendary ? BURST_MS.prism : BURST_MS[best.finish]);
		finish();
	}

	// The dialog mounts its content a moment later, so wait for the canvas itself.
	$effect(() => {
		const surface = canvas;
		// Only the canvas may start this over: the sound switch must not restart a chase under way.
		if (surface) return untrack(() => run(surface));
	});

	function run(surface: HTMLCanvasElement) {
		const effects = createChaseCanvas(surface);
		gachaSound.play((synth) => synth.start());
		let last = performance.now();
		let frame = requestAnimationFrame(function tick(now) {
			frame = requestAnimationFrame(tick);
			const elapsed = Math.min(50, now - last);
			last = now;
			gachaSound.pump();
			if (stage === 'rev') {
				const next = stepThrottle(throttle, held, elapsed);
				throttle = next;
				effects.setSpeed(next.power * 0.5);
				gachaSound.play((synth) => synth.setPower(next.power));
				if (next.launched) void ride(effects).catch(finish);
			}
			const tyre = pointOf(bike, 0.16, 0.96);
			const amount =
				stage === 'drift' ? 3 : stage === 'launch' ? 2 : throttle.held ? throttle.power * 1.6 : 0;
			if (stage !== 'burst' && Math.random() < amount)
				effects.smoke(tyre.x, tyre.y, Math.ceil(amount), stage === 'drift' && results ? accent : undefined);
		});
		drawn.catch(finish);
		return () => {
			finished = true;
			cancelAnimationFrame(frame);
			effects.destroy();
			gachaSound.play((synth) => synth.stop());
		};
	}

	const isThrottleKey = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter';
</script>

<svelte:window
	onpointerup={() => (held = false)}
	onpointercancel={() => (held = false)}
	onblur={() => (held = false)}
/>

<Dialog.Root open onOpenChange={(open) => !open && finish()}>
	<Dialog.Content fullscreen showCloseButton={false} class="chase-dialog">
		<Dialog.Title class="sr-only">Exciter đuổi bắt chó</Dialog.Title>
		<Dialog.Description class="sr-only">
			Giữ rồi thả nút vặn ga {TWISTS} hồi để phóng. Thẻ đã được chốt, vặn thế nào cũng không đổi kết quả.
		</Dialog.Description>
		<div
			class="chase"
			class:hot={throttle.power >= 1}
			class:legendary={legendary && stage !== 'rev'}
			data-stage={stage}
			data-finish={best?.finish}
			style:--power={throttle.power}
			style:--lift={stage === 'rev' ? throttle.power : 0}
			style:--close={stage === 'rev' ? throttle.power : 1}
			style:--twist={held && stage === 'rev' ? 0.3 + throttle.power * 0.7 : 0}
			style:--accent={accent}
			bind:this={scene}
		>
			<div class="chase-sun"></div>
			<div class="chase-city"></div>
			<div class="chase-road"></div>
			<div class="chase-dog" aria-hidden="true">
				<svg viewBox="-52 -48 126 84"><RunningDog /></svg>
			</div>
			<div class="chase-bike" bind:this={bike} aria-hidden="true">
				<div class="chase-shake">
					<svg viewBox="212 50 356 252">
						<path class="exhaust" d="M286 256 q-34 -10 -62 4 q26 4 60 6Z" />
						<ExciterBike />
					</svg>
				</div>
			</div>
			<canvas bind:this={canvas} aria-hidden="true"></canvas>
			<div class="chase-flash"></div>
			{#if stage === 'burst'}<p class="chase-shout" role="status">{shout}</p>{/if}

			{#if stage === 'rev'}
				<button
					type="button"
					class="chase-throttle"
					class:held
					onpointerdown={(event) => {
						event.preventDefault();
						event.currentTarget.focus();
						held = true;
					}}
					onkeydown={(event) => {
						if (!isThrottleKey(event)) return;
						event.preventDefault();
						held = true;
					}}
					onkeyup={(event) => {
						if (isThrottleKey(event)) held = false;
					}}
					oncontextmenu={(event) => event.preventDefault()}
				>
					<svg viewBox="0 0 330 176" aria-hidden="true">
						<defs>
							<clipPath id="grip-shape"><rect x="152" y="58" width="150" height="46" rx="9" /></clipPath>
						</defs>
						<!-- Rev counter clamped to the bar -->
						<path class="metal" d="M48 74H160V90H48Z" />
						<circle class="gauge" cx="62" cy="66" r="50" />
						<path class="dial" pathLength="100" d="M29 87A39 39 0 1 1 95 87" />
						<path
							class="dial-power"
							pathLength="100"
							d="M29 87A39 39 0 1 1 95 87"
							style:stroke-dasharray={`${throttle.power * 100} 100`}
						/>
						<path class="needle" d="M58 66L62 33L66 66Z" style:rotate={`${throttle.power * 236 - 118}deg`} />
						<circle class="hub" cx="62" cy="66" r="6" />
						<!-- Brake lever and switch box -->
						<path class="metal" d="M128 50C170 26 236 22 296 34C303 36 302 46 294 45C236 36 178 42 142 62Z" />
						<path class="rubber" d="M120 52H154V110H120Z" />
						<circle class="kill" cx="137" cy="68" r="7" />
						<path class="metal" d="M129 86H145V98H129Z" />
						<!-- The grip rolls: its ribs slide round while the outline stays put -->
						<rect class="rubber" x="152" y="58" width="150" height="46" rx="9" />
						<g clip-path="url(#grip-shape)">
							<g class="ribs">
								{#each { length: 14 } as _, index}<path d={`M150 ${index * 9 - 16}H304`} />{/each}
								<path class="mark" d="M150 47H304" />
							</g>
							<path class="gleam" d="M150 68H304" />
						</g>
						<path class="metal" d="M302 54H312Q320 54 320 62V100Q320 108 312 108H302Z" />
						<!-- Gloved hand, rolling with it -->
						<g class="hand">
							<path class="glove cuff" d="M196 128L262 124L274 190H190Z" />
							<path
								class="glove"
								d="M178 74C176 58 186 48 198 52C200 42 216 40 221 50C226 40 242 41 245 51C251 43 266 46 267 57C276 58 279 70 275 82L266 126C262 140 200 142 195 128Z"
							/>
							<path class="seam" d="M200 54V74M222 51V73M245 52V74M200 96C218 104 246 104 264 94" />
							<path class="glove" d="M196 112C182 118 168 110 164 98C162 88 174 84 181 91L200 100Z" />
						</g>
					</svg>
					<strong>{hint}</strong>
					<span class="chase-twists" aria-hidden="true">
						{#each { length: TWISTS } as _, index}<i class:on={index < throttle.twist}></i>{/each}
					</span>
				</button>
			{/if}
			<SoundToggle class="chase-skip chase-sound" />
			<button type="button" class="chase-skip" onclick={finish}>Bỏ qua</button>
		</div>
	</Dialog.Content>
</Dialog.Root>
