<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { onDestroy } from 'svelte';
	import { Hammer } from '@lucide/svelte';
	import type { FarmPlays, FarmStore } from '$lib/client/farm-store.svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import { held, heldKeys, parseKey, spare } from '$lib/domain/farm/cards';
	import { FEE_DAYS } from '$lib/domain/farm/config';
	import { dogIncome } from '$lib/domain/farm/income';
	import { ITEMS } from '$lib/domain/farm/items';
	import { inDays } from '$lib/domain/farm/levels';
	import { BAR, PAYS_UP_TO, barFill, fodderPoints, plusIncome, smashOdds } from '$lib/domain/farm/smash';
	import type { CardKey, FarmState, ItemId, SmashReply } from '$lib/domain/farm/types';
	import GachaCard from '../gacha/GachaCard.svelte';
	import Bones from './Bones.svelte';
	import FodderPicker, { cardOf, finishName, picked, total, type Picks } from './FodderPicker.svelte';
	import ItemArt from './ItemArt.svelte';
	import Precious from './Precious.svelte';
	import SmashPlay, { OUTCOMES } from './SmashPlay.svelte';
	import OddsBar, { calm, isLost, percent, refocus, said } from './OddsBar.svelte';

	let { store, gacha, farm }: { store: FarmStore; gacha: GachaStore; farm: FarmState } = $props();

	/** `price` is what the button says; the server refuses to take more. */
	type Body = FarmPlays['smash'][0];
	/** From here on the button has to be held. */
	const RISKY = 0.01;
	const HOLD_MS = 2000;
	const DUSTS: ItemId[] = ['dust', 'big-dust', 'core'];

	let key = $state<CardKey | null>(null);
	let picks = $state.raw<Picks>({});
	let dust = $state(0);
	let keepCharm = $state(false);
	let lifeCharm = $state(false);
	/** A pinned dog was let into the furnace on purpose. */
	let unlocked = $state(false);
	let choosing = $state(false);
	let picker = $state<ReturnType<typeof FodderPicker>>();
	let main = $state<HTMLElement>();
	let error = $state('');
	let lost = $state.raw<Body | null>(null);

	const target = $derived(key && held(gacha.state, farm, key) ? key : null);
	const plus = $derived(target ? (farm.plus[target] ?? 0) : 0);
	const stock = $derived(
		heldKeys(gacha.state, farm, 'dog')
			.map((spareKey) => ({ key: spareKey, count: spare(gacha.state, farm, spareKey) }))
			.filter(({ count }) => count)
	);
	const fodder = $derived(picked(picks, stock));
	const need = $derived(target ? BAR[cardOf(target)!.rank] : 0);
	const usedDust = $derived(Math.min(dust, farm.dust));
	const points = $derived(fodderPoints(fodder) + usedDust);
	const safe = $derived(!!farm.spice?.safe);
	/** At +1 nothing can go wrong, and the great dish already does what the charms do. */
	const needsCharms = $derived(plus > 0 && !safe);
	const keeps = $derived(keepCharm && needsCharms && !!farm.items['keep-charm']);
	const lives = $derived(lifeCharm && needsCharms && !!farm.items['life-charm']);
	const odds = $derived(
		smashOdds(plus + 1, {
			fill: target ? barFill(target, points) : 0,
			power: farm.spice?.power,
			keepCharm: keeps || safe,
			lifeCharm: lives || safe
		})
	);
	const risky = $derived(odds.break >= RISKY);
	const fee = $derived(inDays(farm.level, FEE_DAYS.smash));
	const pinned = $derived(!!target && farm.pinned.includes(target));
	const gain = $derived(
		target
			? dogIncome({ level: farm.level, plus: { [target]: plus + 1 } }, target) - dogIncome(farm, target)
			: 0
	);
	const blocked = $derived(
		!target
			? 'Chọn một con chó để đập.'
			: pinned && !unlocked
				? 'Con này đang được ghim nên lò khóa lại.'
				: !points
					? 'Bỏ ít nhất một phôi vào thanh.'
					: farm.bones < fee
						? `Còn thiếu ${(fee - farm.bones).toLocaleString('vi-VN')} xương phí.`
						: ''
	);

	const jobOf = (dog: CardKey) =>
		farm.guards.includes(dog) ? 'Đang canh cổng' : farm.sniffer === dog ? 'Đang đi đánh hơi' : '';
	const dogs = $derived(
		heldKeys(gacha.state, farm, 'dog')
			.map((dog) => ({ dog, plus: farm.plus[dog] ?? 0, income: dogIncome(farm, dog), job: jobOf(dog) }))
			.sort((a, b) => b.plus - a.plus || b.income - a.income)
	);
	const DOGS_STEP = 30;
	let shownDogs = $state(DOGS_STEP);

	function choose(dog: CardKey) {
		key = dog;
		unlocked = false;
		choosing = false;
	}

	/* Holding the button. */
	let holding = $state(0);
	let hint = $state(false);
	let holdTimer: ReturnType<typeof setInterval> | undefined;
	function press() {
		if (!risky || blocked || store.busy || holding) return;
		hint = false;
		// What was on the button when it was pressed counts, even if the farm is read again meanwhile.
		const body = bodyNow();
		const start = performance.now();
		holding = HOLD_MS;
		holdTimer = setInterval(() => {
			holding = Math.max(0, HOLD_MS - (performance.now() - start));
			if (holding) return;
			clearInterval(holdTimer);
			void send(body);
		}, 50);
	}
	function release() {
		if (!holding) return;
		clearInterval(holdTimer);
		holding = 0;
		hint = true;
	}
	const isPressKey = ({ key: name }: KeyboardEvent) => name === ' ' || name === 'Enter';

	type Show = { dog: CardKey; from: number; reply: SmashReply | null };
	let show = $state.raw<Show | null>(null);
	onDestroy(() => clearInterval(holdTimer));

	const bodyNow = (): Body => ({
		key: target!,
		from: plus,
		power: farm.spice?.power ?? 1,
		price: fee,
		fodder,
		dust: usedDust,
		keepCharm: keeps,
		lifeCharm: lives
	});
	const smash = () => target && void send(bodyNow());
	async function send(body: Body) {
		if (store.busy) return;
		error = '';
		lost = null;
		hint = false;
		gachaSound.unlock();
		const waiting: Show = { dog: body.key, from: body.from, reply: null };
		if (!calm()) show = waiting;
		try {
			const reply = await store.play('smash', body);
			show = { ...waiting, from: reply.from, reply };
			picks = {};
			dust = 0;
			keepCharm = lifeCharm = false;
		} catch (cause) {
			show = null;
			error = said(cause);
			lost = isLost(cause) ? body : null;
		}
	}
	function close() {
		show = null;
		refocus(
			() =>
				main?.querySelector<HTMLElement>('.forge-part button:enabled') ??
				main?.querySelector<HTMLElement>('button:enabled')
		);
	}
</script>

<div class="forge-columns">
	<div class="forge-main" bind:this={main}>
		<div class="forge-stage">
			<div class="anvil" class:empty={!target}>
				<svg class="anvil-art" viewBox="0 0 320 120" aria-hidden="true">
					<path
						class="iron"
						d="M40 28h222c22 0 34-6 44-14v22c-8 22-34 32-66 34l-10 22h30v20H82V92h28L98 70C62 68 42 54 40 28Z"
					/>
					<path class="glint" d="M52 36h206" />
				</svg>
				{#if target}
					{@const { card, finish: printing } = parseKey(target)!}
					<div class="anvil-card"><GachaCard {card} finish={printing} eager /></div>
					<p class="anvil-plus">
						<span>+{plus}</span><span aria-hidden="true">→</span><strong>+{plus + 1}</strong>
					</p>
				{/if}
				<Button variant="secondary" class="anvil-choose" onclick={() => (choosing = true)}>
					{target ? 'Đổi con khác' : 'Chọn chó để đập'}
				</Button>
			</div>
			{#if target}
				<p class="anvil-name"><strong>{cardOf(target)?.name}</strong>, bản {finishName(target)}</p>
				<OddsBar
					label={`Tỉ lệ khi đập lên +${plus + 1}`}
					parts={OUTCOMES.map(({ id, label }) => ({ id, label, chance: odds[id] }))}
				/>
				<p class="play-note">
					Lên +{plus + 1} thì con này kiếm thêm {percent(plusIncome(plus + 1))} so với lúc +0, tức mỗi ngày thêm
					<Bones n={gain} /> nữa.
					{plus + 1 > PAYS_UP_TO
						? `Qua +${PAYS_UP_TO} là đập vì máu và để khoe, tính thuần xương thì lỗ.`
						: `Tính thuần xương thì nên dừng ở +${PAYS_UP_TO}.`}
				</p>
			{:else}
				<p class="play-note">
					{dogs.length
						? 'Bỏ chó trùng vào làm phôi, con được chọn sẽ lên +1, +2, +3 và cứ thế, không có trần.'
						: 'Chưa có con chó nào. Điểm danh rồi quay một con đã.'}
				</p>
			{/if}
		</div>

		{#if target}
			<div class="forge-fuel">
				<section class="forge-part" aria-labelledby="bar-title">
					<h3 id="bar-title">
						Thanh phôi <span class="number">{points.toLocaleString('vi-VN')}/{need} điểm</span>
					</h3>
					<div class="fodder-bar" class:full={points >= need} aria-hidden="true">
						<i style:scale={`${barFill(target, points)} 1`}></i>
					</div>
					<p class="play-note">
						{#if points > need}Dư {(points - need).toLocaleString('vi-VN')} điểm, phần dư không giúp gì thêm.
						{:else if points === need}Đầy rồi, được đủ tỉ lệ.
						{:else}Thanh đầy bao nhiêu phần thì được bấy nhiêu phần cơ hội lên cấp.{/if}
						{#if fodder.length}Đang bỏ {total(fodder)} phôi.{/if}
					</p>
					<Precious cards={fodder} />
					<div class="play-buttons">
						<Button
							variant="outline"
							disabled={store.busy || !stock.length}
							onclick={() => picker?.fill((sum) => sum + usedDust >= need)}
						>
							Bỏ đầy thanh
						</Button>
						{#if total(fodder)}<Button variant="outline" disabled={store.busy} onclick={() => (picks = {})}>
								Lấy ra hết
							</Button>{/if}
					</div>
					{#if farm.dust}
						<label class="dust">
							<span>Vụn phôi <strong class="number">{usedDust}/{farm.dust}</strong></span>
							<input
								type="range"
								min="0"
								max={Math.min(farm.dust, need)}
								value={usedDust}
								disabled={store.busy}
								oninput={(event) => (dust = event.currentTarget.valueAsNumber)}
							/>
						</label>
					{/if}
					{#if DUSTS.some((item) => farm.items[item])}
						<div class="play-buttons">
							{#each DUSTS.filter((item) => farm.items[item]) as item (item)}
								<Button
									variant="outline"
									disabled={store.busy}
									onclick={() =>
										void store.post('use', { item }).then(
											() => (error = ''),
											(cause) => ((error = said(cause)), (lost = null))
										)}
								>
									<ItemArt id={item} size={24} />Đổ {ITEMS[item].name} (còn {farm.items[item]})
								</Button>
							{/each}
						</div>
					{/if}
				</section>

				{#if farm.spice}
					<p class="play-tip">
						Gia vị đang chờ: lần đập này tính như quay {farm.spice.power.toLocaleString('vi-VN')} lần rồi lấy lần
						tốt nhất{safe ? ', chặn luôn cả tụt lẫn vỡ' : ''}. Còn {farm.spice.left} lần.
					</p>
				{/if}
				<ul class="charms">
					{#each [{ id: 'keep-charm', on: keeps }, { id: 'life-charm', on: lives }] as const as charm (charm.id)}
						{@const count = farm.items[charm.id] ?? 0}
						<li>
							<label>
								<ItemArt id={charm.id} size={36} />
								<span>
									<strong>{ITEMS[charm.id].name}</strong>
									<small>
										{!count
											? 'Chưa có cái nào.'
											: plus === 0
												? 'Lên +1 thì không tụt, không vỡ. Để dành đi.'
												: safe
													? 'Gia vị đã lo rồi.'
													: `${ITEMS[charm.id].text} Có ${count} cái.`}
									</small>
								</span>
								<Switch
									checked={charm.on}
									disabled={!count || !needsCharms || store.busy}
									onCheckedChange={(on) => (charm.id === 'keep-charm' ? (keepCharm = on) : (lifeCharm = on))}
								/>
							</label>
						</li>
					{/each}
				</ul>
			</div>

			<div class="forge-go">
				{#if pinned && !unlocked}
					<Button variant="outline" onclick={() => (unlocked = true)}>Mở khóa cho lần này</Button>
				{/if}
				<Button
					class={`smash-button${holding ? ' holding' : ''}${risky ? ' risky' : ''}`}
					style={`--held:${holding ? 1 - holding / HOLD_MS : 0}`}
					disabled={!!blocked || (store.busy && !holding)}
					onclick={() => (risky ? (hint = true) : smash())}
					onpointerdown={(event: PointerEvent) => event.button === 0 && press()}
					onpointerup={release}
					onpointerleave={release}
					onpointercancel={release}
					onblur={release}
					onkeydown={(event: KeyboardEvent) => isPressKey(event) && !event.repeat && press()}
					onkeyup={(event: KeyboardEvent) => isPressKey(event) && release()}
					oncontextmenu={(event: Event) => risky && event.preventDefault()}
				>
					<Hammer aria-hidden="true" />
					{holding
						? `Giữ thêm ${(Math.ceil(holding / 100) / 10).toLocaleString('vi-VN')} giây`
						: risky
							? `Giữ 2 giây để đập, ${percent(odds.break)} vỡ`
							: `Đập lên +${plus + 1}`}
				</Button>
				<p class="play-note" role="status">
					{blocked ||
						(hint
							? 'Chưa đủ 2 giây nên búa chưa hạ. Giữ tới khi đầy nhé.'
							: `Phí ${fee.toLocaleString('vi-VN')} xương mỗi lần. Phôi mất dù trúng hay trượt.`)}
				</p>
			</div>
		{/if}
		{#if error}
			<div class="play-error" role="alert">
				<p>{error}</p>
				{#if lost}{@const body = lost}<Button
						variant="outline"
						disabled={store.busy}
						onclick={() => send(body)}
					>
						Thử lại đúng lần đó
					</Button>{/if}
			</div>
		{/if}
	</div>

	{#if target}
		<section class="forge-side" aria-labelledby="fodder-title">
			<h3 id="fodder-title">Chọn phôi</h3>
			<p class="play-note">Chỉ có bản trùng. Bản cuối cùng của mỗi con luôn được giữ lại.</p>
			<FodderPicker
				bind:this={picker}
				bind:picks
				{stock}
				points
				disabled={store.busy}
				empty="Chưa có con chó trùng nào để làm phôi. Quay thêm hoặc dùng vụn phôi."
			/>
		</section>
	{/if}
</div>

<Modal
	bind:open={choosing}
	title="Đập con nào?"
	description="Cấp cộng thuộc về đúng bản này. Bản trùng luôn ở +0."
	wide
>
	<ul class="pick-grid">
		{#each dogs.slice(0, shownDogs) as { dog, plus, income, job } (dog)}
			{@const { card, finish: printing } = parseKey(dog)!}
			<li>
				<button type="button" disabled={!!job} aria-pressed={dog === target} onclick={() => choose(dog)}>
					<GachaCard {card} finish={printing} />
					{#if plus}<span class="plus-tag">+{plus}</span>{/if}
					<span class="fodder-name">
						{card.name}<small>
							{#if job}{job}{:else}{card.rank} · {finishName(dog)} · <Bones n={income} full />/ngày{/if}
						</small>
					</span>
				</button>
			</li>
		{:else}
			<li class="fodder-none">Chưa có con chó nào.</li>
		{/each}
	</ul>
	{#if dogs.length > shownDogs}
		<Button variant="outline" onclick={() => (shownDogs += DOGS_STEP)}>
			Xem thêm {dogs.length - shownDogs} con
		</Button>
	{/if}
</Modal>

{#if show}
	<SmashPlay {...show} replaced={held(gacha.state, farm, show.dog) > 0} onDone={close} />
{/if}
