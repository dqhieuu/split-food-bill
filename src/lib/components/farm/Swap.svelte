<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { onDestroy, tick } from 'svelte';
	import type { FarmPlays, FarmStore } from '$lib/client/farm-store.svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { FINISH_IDS, type FinishId } from '$lib/domain/check-in';
	import { held, heldKeys, keyOf, parseKey, spare } from '$lib/domain/farm/cards';
	import { cardPoints, fodderPoints } from '$lib/domain/farm/smash';
	import { swapChance, swapProblem } from '$lib/domain/farm/swap';
	import type { CardKey, FarmState, SwapReply } from '$lib/domain/farm/types';
	import { CARDS, FINISHES, RANKS, finishOf, rankOf, type RankId } from '$lib/domain/gacha';
	import GachaCard from '../gacha/GachaCard.svelte';
	import SoundToggle from '../gacha/SoundToggle.svelte';
	import FodderPicker, { fullName, picked, total, type Picks } from './FodderPicker.svelte';
	import KeyGuard from './KeyGuard.svelte';
	import Precious from './Precious.svelte';
	import QuickPicks from './QuickPicks.svelte';
	import { calm, isLost, percent, refocus, said } from './OddsBar.svelte';

	let { store, gacha, farm }: { store: FarmStore; gacha: GachaStore; farm: FarmState } = $props();
	type Body = FarmPlays['swap'][0];

	let target = $state<CardKey | null>(null);
	let picks = $state.raw<Picks>({});
	let picker = $state<ReturnType<typeof FodderPicker>>();
	let main = $state<HTMLElement>();
	let error = $state('');
	let lost = $state.raw<Body | null>(null);

	const wanted = $derived(target ? parseKey(target) : null);
	const all = $derived(
		heldKeys(gacha.state, farm, 'dog')
			.map((key) => ({ key, count: spare(gacha.state, farm, key) }))
			.filter(({ count }) => count)
	);
	const stock = $derived(
		target ? all.filter(({ key, count }) => !swapProblem([{ key, count }], target!)) : all
	);
	const fodder = $derived(picked(picks, stock));
	const points = $derived(fodderPoints(fodder));
	const chance = $derived(target && fodder.length ? swapChance(points, target) : 0);

	/** The most the spare dogs can reach for this one. Fodder has to be printed as well as the wanted dog. */
	const bestFor = (key: CardKey) => {
		const fits = all.filter(({ key: spareKey, count }) => !swapProblem([{ key: spareKey, count }], key));
		return fits.length ? swapChance(fodderPoints(fits), key) : 0;
	};
	const best = $derived(target ? bestFor(target) : 0);
	const GOALS = [0.25, 0.5, 0.75];

	/** Dogs on the wish list first, then the rarest ones that are still missing. */
	const QUICK = 6;
	const quick = $derived.by(() => {
		if (!all.length) return [];
		const order = RANKS.map(({ id }) => id);
		return CARDS.filter(
			({ id, kind }) => kind === 'dog' && !FINISH_IDS.some((finish) => owned(keyOf(id, finish)))
		)
			.toSorted(
				(a, b) =>
					Number(farm.wishes.includes(b.id)) - Number(farm.wishes.includes(a.id)) ||
					order.indexOf(b.rank) - order.indexOf(a.rank)
			)
			.slice(0, QUICK)
			.map(({ id }) => {
				const key = keyOf(id, 'plain');
				return { key, note: `tối đa ${percent(bestFor(key), 0)}` };
			});
	});

	/* Choosing the dog. */
	let choosing = $state(false);
	let rank = $state<RankId>('UR');
	let printing = $state<FinishId>('plain');
	const dogs = $derived(CARDS.filter((card) => card.kind === 'dog' && card.rank === rank));
	const owned = (key: CardKey) => held(gacha.state, farm, key);

	/* The wheel. */
	const SPIN_MS = 4600;
	const TURNS = 6;
	type Show = { reply: SwapReply; angle: number };
	let show = $state.raw<Show | null>(null);
	let spun = $state(false);
	let done = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	let guard = $state<ReturnType<typeof Precious>>();
	function swap() {
		if (!target) return;
		const body = { key: target, fodder };
		guard?.ask(() => void send(body));
	}
	async function send(body: Body) {
		if (store.busy) return;
		error = '';
		lost = null;
		gachaSound.unlock();
		try {
			const reply = await store.play('swap', body);
			picks = {};
			// The server says won or lost. Every point of that arc is equally likely, so none looks closer than it was.
			const spot = reply.won
				? Math.random() * reply.chance
				: reply.chance + Math.random() * (1 - reply.chance);
			show = { reply, angle: TURNS * 360 - spot * 360 };
			spun = done = calm();
			if (done) return;
			await tick();
			// One painted frame at rest, or there would be nothing to turn from.
			requestAnimationFrame(() => requestAnimationFrame(() => (spun = true)));
			timer = setTimeout(finish, SPIN_MS + 250);
		} catch (cause) {
			error = said(cause);
			lost = isLost(cause) ? body : null;
		}
	}
	function finish() {
		clearTimeout(timer);
		if (!show || done) return;
		spun = done = true;
		const { won, key } = show.reply;
		if (!won) return;
		const { card, finish: look } = parseKey(key)!;
		gachaSound.play((synth) => synth.burst({ finish: look, legendary: ['SSR', 'UR'].includes(card.rank) }));
	}
	function close() {
		if (!done) return finish();
		gachaSound.play((synth) => synth.stop());
		show = null;
		refocus(
			() =>
				main?.querySelector<HTMLElement>('[role="group"] button:enabled') ??
				main?.querySelector<HTMLElement>('button:enabled')
		);
	}
</script>

{#snippet wheel(share: number, angle: number, turning: boolean)}
	<div class="wheel" class:turning style:--spin={`${SPIN_MS}ms`}>
		<div class="wheel-disc" style:--share={share} style:rotate={`${angle}deg`}>
			{#each { length: 12 } as _, tooth (tooth)}<i style:--i={tooth}></i>{/each}
		</div>
		<span class="wheel-pin" aria-hidden="true"></span>
	</div>
{/snippet}

<div class="forge-columns">
	<div class="forge-main" class:choosing={!target} bind:this={main}>
		<div class="swap-view ember">
			<div class="swap-stage">
				{@render wheel(chance, 0, false)}
				<div class="swap-target">
					{#if wanted}
						<GachaCard card={wanted.card} finish={wanted.finish} eager />
					{:else}
						<img src="/gacha/back.webp" alt="" width="360" height="480" />
					{/if}
				</div>
			</div>
			<div class="play-buttons">
				<Button
					variant={target ? 'outline' : 'default'}
					class={target ? 'plain-button' : ''}
					onclick={() => (choosing = true)}
				>
					{target ? 'Đổi con khác' : 'Chọn con muốn lấy'}
				</Button>
			</div>
			{#if target && wanted}
				<p class="anvil-name">
					<strong>{wanted.card.name}</strong>, {rankOf(wanted.card.rank).name}, bản {finishOf(
						wanted.finish
					).name.toLowerCase()}
				</p>
				<p class="swap-chance">
					{#if fodder.length}<strong>{percent(chance)}</strong> trúng
					{:else}Chưa bỏ phôi nào{/if}
				</p>
				<p class="play-note">
					{#if fodder.length}Đang bỏ {total(fodder)} phôi, {points.toLocaleString('vi-VN')} điểm.{/if}
					Con này đáng {cardPoints(target).toLocaleString('vi-VN')} điểm, bỏ càng nhiều càng dễ trúng nhưng không
					bao giờ tới 100%.
				</p>
				{#if stock.length}
					<div class="play-buttons" role="group" aria-label="Bỏ nhanh">
						{#each GOALS as goal (goal)}
							<Button
								variant="outline"
								class="plain-button"
								disabled={store.busy || best < goal}
								onclick={() => picker?.fill((sum) => sum > 0 && swapChance(sum, target!) >= goal)}
							>
								Tới {percent(goal, 0)}
							</Button>
						{/each}
					</div>
					{#if best < GOALS[GOALS.length - 1]}
						<p class="play-note">Bỏ hết phôi đang có thì được nhiều nhất {percent(best)}.</p>
					{/if}
				{/if}
			{:else}
				{#if quick.length}
					<QuickPicks title="Mấy con bạn còn thiếu" picks={quick} onpick={(key) => (target = key)} />
				{:else if !all.length}
					<p class="play-note">Chưa có con chó trùng nào để làm phôi. Quay thêm rồi quay lại nhé.</p>
				{/if}
			{/if}
		</div>
		{#if target}
			<Precious
				bind:this={guard}
				cards={fodder}
				title="Đem đồ xịn đi đổi thật chứ?"
				risk={`Có ${percent(1 - chance)} là trượt, mà trượt là mất hết phôi.`}
			/>
			<div class="forge-go">
				<Button class="smash-button" disabled={store.busy || !fodder.length} onclick={swap}>
					{store.doing === 'swap'
						? 'Đang gọi số phận…'
						: fodder.length
							? `Quay, ${percent(chance)} trúng`
							: 'Bỏ phôi vào đã'}
				</Button>
				<p class="play-note">
					{fodder.length
						? `Còn ${percent(1 - chance)} là trượt, mất hết ${total(fodder)} phôi.`
						: 'Chọn mức muốn tới, hoặc chạm vào từng phôi.'}
				</p>
			</div>
		{/if}
		{#if error}
			<div class="play-error" role="alert">
				<p>{error}</p>
				{#if lost}{@const body = lost}<Button
						variant="outline"
						disabled={store.busy}
						onclick={() => void send(body)}
					>
						Thử lại đúng lần đó
					</Button>{/if}
			</div>
		{/if}
	</div>
	{#if target && wanted}
		<section class="forge-side" aria-labelledby="swap-fodder">
			<h3 id="swap-fodder">Chọn phôi</h3>
			<p class="play-note">
				{wanted.finish === 'plain'
					? 'Chó trùng bản nào cũng được.'
					: `Phôi phải là bản ${finishOf(wanted.finish).name.toLowerCase()} hoặc xịn hơn.`}
			</p>
			<FodderPicker
				bind:this={picker}
				bind:picks
				{stock}
				points
				disabled={store.busy}
				empty={all.length
					? 'Chưa có con chó trùng nào đủ xịn cho kiểu in này. Thử muốn bản thường xem.'
					: 'Chưa có con chó trùng nào để làm phôi.'}
			/>
		</section>
	{/if}
</div>

<Modal bind:open={choosing} title="Mê con nào?" description="Chọn kiểu in rồi chọn con." wide>
	<div class="fodder-tools">
		<label>
			<span>Bậc</span>
			<select bind:value={rank}>
				{#each RANKS.toReversed() as { id, name } (id)}<option value={id}>{name}</option>{/each}
			</select>
		</label>
		<label>
			<span>Kiểu in</span>
			<select bind:value={printing}>
				{#each FINISHES as { id, name } (id)}<option value={id}>{name}</option>{/each}
			</select>
		</label>
	</div>
	<ul class="pick-grid">
		{#each dogs as card (card.id)}
			{@const key = keyOf(card.id, printing)}
			<li>
				<button
					type="button"
					aria-pressed={key === target}
					onclick={() => {
						target = key;
						choosing = false;
					}}
				>
					<GachaCard {card} finish={printing} />
					<span class="fodder-name">
						{card.name}<small>
							{owned(key)
								? `Đang có ${owned(key)}`
								: FINISH_IDS.some((id) => owned(keyOf(card.id, id)))
									? 'Chưa có bản này'
									: 'Chưa có con này'}{all.length ? `, tối đa ${percent(bestFor(key), 0)}` : ''}
						</small>
					</span>
				</button>
			</li>
		{/each}
	</ul>
</Modal>

{#if show}
	{@const { reply, angle } = show}
	{@const { card, finish: look } = parseKey(reply.key)!}
	<KeyGuard />
	<Dialog.Root open onOpenChange={(isOpen) => !isOpen && close()}>
		<Dialog.Content fullscreen showCloseButton={false} class="chase-dialog">
			<Dialog.Title class="sr-only">Đánh bạc lấy {fullName(reply.key)}</Dialog.Title>
			<Dialog.Description class="sr-only">Chạm để xem ngay kết quả.</Dialog.Description>
			<div class="show swap-show" class:done data-outcome={done ? (reply.won ? 'won' : 'lost') : undefined}>
				<div class="swap-stage">
					{@render wheel(reply.chance, spun ? angle : 0, spun && !done)}
					<div class="swap-target"><GachaCard {card} finish={look} eager live={done && reply.won} /></div>
				</div>
				{#if !done}<button type="button" class="show-tap" aria-label="Xem ngay" onclick={finish}
					></button>{/if}
				<div class="show-text" role="status">
					{#if done}
						<strong>{reply.won ? `${card.name} về nhà!` : 'Trượt'}</strong>
						<p>
							{reply.won
								? 'Trúng thật. Đừng hỏi lại, nó đang ở trong kho rồi.'
								: 'Phôi bay theo khói. Thợ lò nhìn đi chỗ khác.'}
						</p>
						<p class="play-note">Tỉ lệ lần này là {percent(reply.chance)}.</p>
						<Button class="show-close" onclick={() => close()}>Về lò</Button>
					{:else}
						<p>{percent(reply.chance)} trúng, đang quay…</p>
					{/if}
				</div>
				<SoundToggle class="chase-skip chase-sound show-sound" />
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}
