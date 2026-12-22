<script lang="ts">
	import { untrack } from 'svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import * as Dialog from '$lib/components/ui/dialog';
	import { comboRate, finishOf, openingTimes, rankOf, spectacle, type PullResult } from '$lib/domain/gacha';
	import { RANK_ACCENTS, createChaseCanvas, type ChaseCanvas } from '$lib/graphics/chase-canvas';
	import GachaCard from './GachaCard.svelte';
	import OpeningAct from './OpeningAct.svelte';
	import SoundToggle from './SoundToggle.svelte';

	let { results, onDone }: { results: PullResult[]; onDone: () => void } = $props();

	/** Everyday cards first: the rarest pair of rank and printing closes the show. */
	const queue = untrack(() =>
		results.toSorted((a, b) => comboRate(b.card.rank, b.finish) - comboRate(a.card.rank, a.finish))
	);
	const many = queue.length > 1;
	let index = $state(0);
	let phase = $state<'tease' | 'show'>('tease');
	let canvas = $state<HTMLCanvasElement>();
	let effects: ChaseCanvas | undefined;
	let timer: ReturnType<typeof setTimeout>;
	let finished = false;

	const current = $derived(queue[index]);
	const power = $derived(spectacle(current.card.rank, current.finish));
	/** The rarer the pair, the longer the dog stays hidden and the longer the card is held up. */
	const times = $derived(openingTimes(current.card.rank, current.finish, many));
	const tease = $derived(times.tease);
	const hold = $derived(times.hold);
	const odds = $derived(
		new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: 3 }).format(
			100 / comboRate(current.card.rank, current.finish)
		)
	);
	/** Rarer pairs throw more paint and more glass. */
	const pieces = (count: number) => Array.from({ length: Math.round(count) }, (_, i) => i);
	const splats = $derived(pieces(3 + power * 1.5));
	const shards = $derived(pieces(8 + power * 4));

	function finish() {
		if (finished) return;
		finished = true;
		clearTimeout(timer);
		onDone();
	}
	function begin() {
		phase = 'tease';
		gachaSound.play((synth) => synth.knock(tease / 1000));
		timer = setTimeout(show, tease);
	}
	function show() {
		clearTimeout(timer);
		phase = 'show';
		const { card, finish: printing } = current;
		const legendary = card.rank === 'SSR' || card.rank === 'UR';
		gachaSound.play((synth) => synth.burst({ finish: printing, legendary }));
		if (canvas)
			effects?.burst(canvas.clientWidth / 2, canvas.clientHeight * 0.45, {
				finish: printing,
				accent: RANK_ACCENTS[card.rank],
				legendary,
				comets: [],
				scale: 0.35 + power * 0.3
			});
		timer = setTimeout(next, hold);
	}
	function next() {
		clearTimeout(timer);
		if (index + 1 >= queue.length) return finish();
		index++;
		begin();
	}
	/** One tap opens the card early, the next one moves on. */
	const advance = () => (phase === 'tease' ? show() : next());

	$effect(() => {
		const surface = canvas;
		if (!surface) return;
		return untrack(() => {
			effects = createChaseCanvas(surface);
			begin();
			return () => {
				finished = true;
				clearTimeout(timer);
				effects?.destroy();
				gachaSound.play((synth) => synth.stop());
			};
		});
	});
</script>

<Dialog.Root open onOpenChange={(open) => !open && finish()}>
	<Dialog.Content fullscreen showCloseButton={false} class="chase-dialog">
		<Dialog.Title class="sr-only">Mở thẻ {index + 1}/{queue.length}</Dialog.Title>
		<Dialog.Description class="sr-only">Chạm để mở nhanh hoặc sang thẻ tiếp theo.</Dialog.Description>
		<div
			class="opening"
			data-rank={current.card.rank}
			data-finish={current.finish}
			data-phase={phase}
			style:--accent={RANK_ACCENTS[current.card.rank]}
			style:--tease={`${tease}ms`}
			style:--power={power}
		>
			{#key index}
				<div class="opening-backdrop"></div>
				<div class="opening-tunnel"></div>
				<div class="opening-act"><OpeningAct rank={current.card.rank} /></div>
				<div class="opening-leak"></div>
			{/key}
			<canvas bind:this={canvas} aria-hidden="true"></canvas>
			{#if phase === 'show'}
				{#key index}
					<div class="opening-style" aria-hidden="true">
						{#if current.finish === 'color' || current.finish === 'prism'}
							{#each splats as splat}<i class="splat" style:--i={splat}></i>{/each}
						{/if}
						{#if current.finish === 'foil' || current.finish === 'prism'}
							{#each shards as shard}<i class="shard" style:--i={shard}></i>{/each}
						{/if}
						{#if current.finish === 'plain'}<i class="halftone"></i>{/if}
					</div>
					<div class="opening-flash"></div>
					<div class="opening-card">
						<GachaCard card={current.card} finish={current.finish} eager live />
					</div>
					<div class="opening-text" role="status">
						<strong>{current.card.name}</strong>
						<span>{rankOf(current.card.rank).name} · {finishOf(current.finish).name}</span>
						<small>
							1 trên {odds} lượt{#if current.isNew}<b>Mới</b>{/if}
						</small>
					</div>
				{/key}
			{/if}
			<button
				type="button"
				class="opening-tap"
				aria-label={phase === 'tease' ? 'Mở thẻ' : 'Tiếp tục'}
				onclick={advance}
			></button>
			{#if many}<p class="opening-count">{index + 1}/{queue.length}</p>{/if}
			<SoundToggle class="chase-skip chase-sound" />
			<button type="button" class="chase-skip" onclick={finish}>{many ? 'Mở hết' : 'Bỏ qua'}</button>
		</div>
	</Dialog.Content>
</Dialog.Root>
