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
	import FodderPicker, {
		cardOf,
		cheapest,
		finishName,
		picked,
		total,
		type Picks
	} from './FodderPicker.svelte';
	import ItemArt from './ItemArt.svelte';
	import Precious from './Precious.svelte';
	import QuickPicks from './QuickPicks.svelte';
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
	/** Before anything is in, the odds of a full bar are shown: nobody smashes with an empty one. */
	const odds = $derived(
		smashOdds(plus + 1, {
			fill: target && points ? barFill(target, points) : 1,
			power: farm.spice?.power,
			keepCharm: keeps || safe,
			lifeCharm: lives || safe
		})
	);
	const risky = $derived(points > 0 && odds.break >= RISKY);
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

	/** The bar is empty and something could go in: the big button does that first. */
	const mustFill = $derived(!!target && !points && (stock.length > 0 || farm.dust > 0));
	/** Fodder first; the dust only closes what is left. */
	function fillBar() {
		picker?.fill((sum) => sum + usedDust >= need);
		const missing = need - fodderPoints(picked(picks, stock));
		if (missing > usedDust) dust = Math.min(farm.dust, Math.ceil(missing));
	}
	/** The same bar with fewer cards, when some of them are only surplus. */
	const enough = $derived(
		points > need ? cheapest(fodder, (sum) => sum + Math.min(usedDust, need) >= need) : null
	);
	const surplus = $derived(!!enough && total(picked(enough, stock)) < total(fodder));
	function trim() {
		dust = Math.min(usedDust, need);
		if (enough) picks = enough;
	}
	/** Dust that was just poured out is meant for this bar. */
	async function pour(item: ItemId) {
		try {
			await store.post('use', { item });
			error = '';
			dust = Math.min(farm.dust, Math.max(usedDust, Math.ceil(need - fodderPoints(fodder))));
		} catch (cause) {
			error = said(cause);
			lost = null;
		}
	}
	const CHARMS = ['keep-charm', 'life-charm'] as const;
	const charms = $derived(needsCharms ? CHARMS.filter((id) => farm.items[id]) : []);

	const jobOf = (dog: CardKey) =>
		farm.guards.includes(dog) ? 'Đang canh cổng' : farm.sniffer === dog ? 'Đang đi đánh hơi' : '';
	const dogs = $derived(
		heldKeys(gacha.state, farm, 'dog')
			.map((dog) => ({ dog, plus: farm.plus[dog] ?? 0, income: dogIncome(farm, dog), job: jobOf(dog) }))
			.sort((a, b) => b.plus - a.plus || b.income - a.income)
	);
	const QUICK = 6;
	const quick = $derived(
		dogs
			.filter(({ job }) => !job)
			.slice(0, QUICK)
			.map(({ dog, plus: level }) => ({
				key: dog,
				plus: level,
				note: `${cardOf(dog)!.rank}, ${finishName(dog)}`
			}))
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
		<div class="forge-stage ember">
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
				<div class="smash-odds" class:preview={!points}>
					<OddsBar
						label={points ? `Tỉ lệ khi đập lên +${plus + 1}` : `Tỉ lệ nếu bỏ đầy thanh, lên +${plus + 1}`}
						parts={OUTCOMES.map(({ id, label }) => ({ id, label, chance: odds[id] }))}
					/>
				</div>
				<dl class="smash-facts">
					<div>
						<dt>Lên +{plus + 1} kiếm thêm</dt>
						<dd><Bones n={gain} />/ngày</dd>
					</div>
					<div>
						<dt>Phí mỗi lần</dt>
						<dd><Bones n={fee} /></dd>
					</div>
				</dl>
				<p class="play-note">
					{plus + 1 > PAYS_UP_TO
						? `Qua +${PAYS_UP_TO} là đập để khoe, tính xương thì lỗ.`
						: `Tính xương thì nên dừng ở +${PAYS_UP_TO}.`}
				</p>
			{:else if dogs.length}
				<QuickPicks title="Hoặc chọn nhanh" picks={quick} onpick={choose} />
			{:else}
				<p class="play-note">Chưa có con chó nào. Điểm danh rồi quay một con đã.</p>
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
					{#if surplus}
						<div class="play-warn">
							<p>
								Dư {(points - need).toLocaleString('vi-VN')} điểm, bỏ thêm không tăng tỉ lệ mà vẫn mất phôi.
							</p>
							<Button variant="outline" disabled={store.busy} onclick={trim}>Lấy bớt phần dư</Button>
						</div>
					{:else}
						<p class="play-note">
							{points >= need
								? 'Đầy rồi, được đủ tỉ lệ.'
								: points
									? `Mới đầy ${percent(barFill(target, points), 0)} nên chỉ được chừng đó cơ hội lên cấp.`
									: 'Thanh càng đầy càng dễ lên cấp. Tỉ lệ bên cạnh là lúc đầy thanh.'}
						</p>
					{/if}
					<Precious cards={fodder} />
					{#if points && points < need && (stock.length || farm.dust)}
						<div class="play-buttons">
							<Button variant="outline" disabled={store.busy} onclick={fillBar}>Bỏ đầy thanh</Button>
						</div>
					{/if}
				</section>

				{#if farm.dust || DUSTS.some((item) => farm.items[item])}
					<section class="forge-part" aria-labelledby="dust-title">
						<h3 id="dust-title">
							Vụn phôi <span class="number">dùng {usedDust}/{farm.dust}</span>
						</h3>
						{#if farm.dust}
							<label class="dust">
								<span class="sr-only">Số vụn phôi bỏ vào thanh, mỗi vụn 1 điểm</span>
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
						<div class="play-buttons">
							{#each DUSTS.filter((item) => farm.items[item]) as item (item)}
								<Button variant="outline" disabled={store.busy} onclick={() => pour(item)}>
									<ItemArt id={item} size={24} />Đổ {ITEMS[item].name}, +{ITEMS[item].points} (còn {farm
										.items[item]})
								</Button>
							{/each}
						</div>
					</section>
				{/if}

				{#if farm.spice}
					<p class="play-tip">
						Gia vị đang chờ: lần đập này tính như quay {farm.spice.power.toLocaleString('vi-VN')} lần rồi lấy lần
						tốt nhất{safe ? ', chặn luôn cả tụt lẫn vỡ' : ''}. Còn {farm.spice.left} lần.
					</p>
				{/if}
				{#if charms.length}
					<ul class="charms">
						{#each charms as id (id)}
							<li>
								<label>
									<ItemArt {id} size={36} />
									<span>
										<strong>{ITEMS[id].name}</strong>
										<small>
											{id === 'keep-charm' ? 'Không tụt cấp lần này.' : 'Không vỡ lần này.'} Có {farm.items[
												id
											]} cái.
										</small>
									</span>
									<Switch
										checked={id === 'keep-charm' ? keeps : lives}
										disabled={store.busy}
										onCheckedChange={(on) => (id === 'keep-charm' ? (keepCharm = on) : (lifeCharm = on))}
									/>
								</label>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="forge-go">
				{#if points}<p class="go-odds" aria-hidden="true">
						<span data-part="up">Lên <b>{percent(odds.up)}</b></span>
						{#if odds.drop}<span data-part="drop">Tụt <b>{percent(odds.drop)}</b></span>{/if}
						{#if odds.break}<span data-part="break">Vỡ <b>{percent(odds.break)}</b></span>{/if}
					</p>{/if}
				{#if pinned && !unlocked}
					<Button variant="outline" onclick={() => (unlocked = true)}>Mở khóa cho lần này</Button>
				{/if}
				{#if mustFill}
					<Button class="smash-button" disabled={store.busy || (pinned && !unlocked)} onclick={fillBar}>
						Bỏ đầy thanh
					</Button>
				{:else}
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
				{/if}
				<p class="play-note" role="status">
					{mustFill && !(pinned && !unlocked)
						? 'Tự lấy phôi rẻ nhất trước. Chưa đập ngay, bạn còn xem lại được.'
						: blocked ||
							(hint
								? 'Chưa đủ 2 giây nên búa chưa hạ. Giữ tới khi đầy nhé.'
								: 'Phôi mất dù trúng hay trượt.')}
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
			<p class="play-note">Chạm vào thẻ để bỏ từng con. Bản cuối cùng của mỗi con luôn được giữ lại.</p>
			<FodderPicker
				bind:this={picker}
				bind:picks
				{stock}
				points
				all={false}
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
