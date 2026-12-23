<script lang="ts">
	import { Home, Lock, Pin, PinOff, Plus, Search, Shield, Sparkles, Trees } from '@lucide/svelte';
	import type { FarmActions, FarmStore } from '$lib/client/farm-store.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Switch } from '$lib/components/ui/switch';
	import type { GachaState } from '$lib/domain/check-in';
	import { held, heldKeys, parseKey, spare } from '$lib/domain/farm/cards';
	import { UNLOCK } from '$lib/domain/farm/config';
	import { dogIncome, sellPrice } from '$lib/domain/farm/income';
	import { bestLayout, guardSlots, isValuable } from '$lib/domain/farm/layout';
	import { slotsAt, walletCap } from '$lib/domain/farm/levels';
	import type { CardCount, CardKey, FarmState } from '$lib/domain/farm/types';
	import type { CardKind } from '$lib/domain/gacha';
	import GachaCard from '../gacha/GachaCard.svelte';
	import Bones from './Bones.svelte';
	import DogCard from './DogCard.svelte';
	import SparePicker from './SparePicker.svelte';
	import { dogName, finishName, knownCards, rankName, type Attempt } from './words';

	let {
		store,
		farm,
		collection,
		attempt,
		selected = $bindable(null)
	}: {
		store: FarmStore;
		farm: FarmState;
		collection: GachaState;
		attempt: Attempt;
		/** The dog whose sheet is open. */
		selected: CardKey | null;
	} = $props();
	type Change = FarmActions['layout'][0];
	const FIRST = 18;

	let view = $state<'dogs' | 'sell'>('dogs');
	const KINDS: { name: string; kind?: CardKind }[] = [
		{ name: 'Tất cả' },
		{ name: 'Chó', kind: 'dog' },
		{ name: 'Món ăn', kind: 'food' }
	];
	let kind = $state<CardKind | undefined>();
	let more = $state(false);
	let picked = $state.raw<Partial<Record<CardKey, number>>>({});
	let selling = $state(false);
	/** A valuable dog waiting for the yes before it goes where thieves can reach it. */
	let asking = $state.raw<{ change: Change; done: string } | null>(null);

	const slots = $derived(slotsAt(farm.level));
	const gate = $derived(guardSlots(farm.level));
	const income = (key: CardKey) => dogIncome(farm, key);
	const jobs = $derived(new Set([...farm.dogs, ...farm.guards, farm.sniffer]));
	const indoors = $derived(
		heldKeys(collection, farm, 'dog')
			.filter((key) => !jobs.has(key))
			.sort((a, b) => income(b) - income(a))
	);
	const best = $derived(bestLayout(collection, farm).dogs);
	const isBest = $derived(best.every((key) => farm.dogs.includes(key)));

	const layout = (change: Change, done: string) => attempt(store.post('layout', knownCards(change)), done);
	const without = (list: CardKey[], key: CardKey) => list.filter((other) => other !== key);

	const open = $derived(selected !== null);
	const dog = $derived(selected && parseKey(selected));
	const copies = $derived(selected ? held(collection, farm, selected) : 0);
	const job = $derived(
		!selected
			? ''
			: farm.pinned.includes(selected)
				? 'pinned'
				: farm.dogs.includes(selected)
					? 'out'
					: farm.guards.includes(selected)
						? 'guard'
						: farm.sniffer === selected
							? 'sniffer'
							: farm.home.includes(selected)
								? 'home'
								: ''
	);
	const JOBS: Record<string, string> = {
		pinned: 'Thả trong trại, đã ghim',
		out: 'Thả trong trại',
		guard: 'Canh cổng',
		sniffer: 'Đi đánh hơi',
		home: 'Giữ trong nhà',
		'': 'Nghỉ trong nhà'
	};
	/** The dog that makes room when the farm is full. */
	const weakest = $derived(
		farm.dogs
			.filter((key) => !farm.pinned.includes(key))
			.reduce<CardKey | null>((low, key) => (low && income(low) <= income(key) ? low : key), null)
	);

	function goOut(key: CardKey, pin: boolean) {
		const full = !farm.dogs.includes(key) && farm.dogs.length >= slots;
		const rest = full && weakest ? without(farm.dogs, weakest) : farm.dogs;
		const change: Change = pin
			? { pinned: [...farm.pinned, key], ...(farm.autoFill ? {} : { dogs: [...without(rest, key), key] }) }
			: { dogs: [...rest, key] };
		const done = `${dogName(farm, key)} ra trại kiếm xương.`;
		if (isValuable(farm, key) && !farm.allowed.includes(key) && !farm.dogs.includes(key))
			asking = { change, done };
		else void layout(change, done);
	}
	const comeIn = (key: CardKey) =>
		layout(
			{ dogs: without(farm.dogs, key), pinned: without(farm.pinned, key) },
			`${dogName(farm, key)} vào nhà nghỉ.`
		);
	const guard = (key: CardKey) =>
		layout({ guards: [...farm.guards, key].slice(-gate) }, `${dogName(farm, key)} ra canh cổng.`);

	const spares = (key: CardKey) => spare(collection, farm, key);
	const cart = $derived(
		(Object.entries(picked) as [CardKey, number][]).flatMap(([key, count]): CardCount[] => {
			const some = Math.min(count, spares(key));
			return some > 0 ? [{ key, count: some }] : [];
		})
	);
	const cartCount = $derived(cart.reduce((sum, { count }) => sum + count, 0));
	const cartWorth = $derived(cart.reduce((sum, { key, count }) => sum + sellPrice(farm, key) * count, 0));
	const room = $derived(walletCap(farm) - farm.bones);
	const prized = $derived(
		cart.reduce(
			(sum, { key, count }) =>
				sum + (['SR', 'SSR', 'UR'].includes(parseKey(key)?.card.rank ?? '') ? count : 0),
			0
		)
	);
	async function sell() {
		const sold = cartCount;
		const total = cartWorth;
		const reply = await attempt(
			store.post('sell', { cards: cart }),
			`Bán xong ${sold} thẻ, được ${total.toLocaleString('vi-VN')} xương.`
		);
		selling = false;
		if (reply) picked = {};
	}
	function sellThis(key: CardKey) {
		picked = { [key]: spares(key) };
		view = 'sell';
		selected = null;
	}
</script>

{#snippet card(key: CardKey, tag = '')}
	<li>
		<DogCard
			cardKey={key}
			name={farm.names[key]}
			plus={farm.plus[key]}
			count={held(collection, farm, key)}
			{tag}
			onclick={() => (selected = key)}
		>
			<small class="kennel-income"><Bones n={income(key)} />/ngày</small>
		</DogCard>
	</li>
{/snippet}

<div class="farm-toolbar">
	<div class="segmented-control" role="group" aria-label="Xem đàn chó hoặc thẻ dư">
		<button
			type="button"
			class:active={view === 'dogs'}
			aria-pressed={view === 'dogs'}
			onclick={() => (view = 'dogs')}
		>
			Đàn chó
		</button>
		<button
			type="button"
			class:active={view === 'sell'}
			aria-pressed={view === 'sell'}
			onclick={() => (view = 'sell')}
		>
			Bán thẻ dư
		</button>
	</div>
	{#if view === 'dogs'}
		<label class="farm-switch">
			<Switch
				checked={farm.autoFill}
				disabled={store.busy}
				onCheckedChange={(on) =>
					layout(
						{ autoFill: on },
						on ? 'Trại sẽ tự thả những con kiếm nhiều nhất.' : 'Từ giờ bạn tự xếp đàn chó.'
					)}
			/>
			Tự xếp
		</label>
		{#if !farm.autoFill}
			<Button
				variant="outline"
				disabled={store.busy || isBest}
				onclick={() => layout({ dogs: best }, 'Đã xếp đội kiếm nhiều xương nhất.')}
			>
				<Sparkles />
				{isBest ? 'Đội này tốt nhất rồi' : 'Xếp tốt nhất'}
			</Button>
		{/if}
	{/if}
</div>

{#if view === 'dogs'}
	<section class="farm-block" aria-labelledby="kennel-out">
		<h3 id="kennel-out">Thả trong trại <small>{farm.dogs.length}/{slots} chỗ</small></h3>
		<p class="farm-hint">Kiếm xương, nhưng kẻ trộm bắt được là mất thật.</p>
		{#if !farm.dogs.length}<p class="farm-empty">Sân đang vắng tanh, không ai kiếm xương cả.</p>{/if}
		<ul class="kennel-grid">
			{#each farm.dogs as key (key)}{@render card(key, farm.pinned.includes(key) ? 'Ghim' : '')}{/each}
			{#if farm.dogs.length < slots && indoors.length}
				<li>
					<button type="button" class="kennel-free" onclick={() => (selected = indoors[0])}>
						<Plus size={26} aria-hidden="true" />Thả thêm
					</button>
				</li>
			{/if}
		</ul>
	</section>

	<div class="farm-pair">
		<section class="farm-block" aria-labelledby="kennel-gate">
			<h3 id="kennel-gate">
				<Shield size={16} aria-hidden="true" /> Canh cổng {#if gate}<small>
						{farm.guards.length}/{gate}
					</small>{/if}
			</h3>
			{#if !gate}<p class="farm-locked"><Lock size={16} aria-hidden="true" /> Mở từ cấp {UNLOCK.guard}</p>
			{:else if farm.guards.length}
				<ul class="kennel-grid">
					{#each farm.guards as key (key)}{@render card(key)}{/each}
				</ul>
			{:else}<p class="farm-empty">Cổng đang bỏ ngỏ. Bấm vào một con chó rồi chọn Canh cổng.</p>{/if}
		</section>
		<section class="farm-block" aria-labelledby="kennel-nose">
			<h3 id="kennel-nose"><Search size={16} aria-hidden="true" /> Đánh hơi</h3>
			{#if farm.level < UNLOCK.sniffer}
				<p class="farm-locked"><Lock size={16} aria-hidden="true" /> Mở từ cấp {UNLOCK.sniffer}</p>
			{:else if farm.sniffer}
				<ul class="kennel-grid">{@render card(farm.sniffer)}</ul>
			{:else}<p class="farm-empty">Cử một con đi ngửi thì thùng ra đồ xịn hơn.</p>{/if}
		</section>
	</div>

	<section class="farm-block" aria-labelledby="kennel-in">
		<h3 id="kennel-in">
			<Home size={16} aria-hidden="true" /> Trong nhà <small>{indoors.length} con</small>
		</h3>
		<p class="farm-hint">An toàn tuyệt đối, đổi lại không kiếm được xương.</p>
		{#if indoors.length}
			<ul class="kennel-grid">
				{#each more ? indoors : indoors.slice(0, FIRST) as key (key)}
					{@render card(key, farm.home.includes(key) ? 'Giữ lại' : '')}
				{/each}
			</ul>
			{#if !more && indoors.length > FIRST}
				<Button variant="outline" onclick={() => (more = true)}>Xem hết {indoors.length} con</Button>
			{/if}
		{:else}
			<p class="farm-empty">Không còn con nào trong nhà. Quay thêm thẻ để rủ bạn về.</p>
		{/if}
	</section>
{:else}
	<section class="farm-block" aria-label="Bán thẻ dư">
		<p class="farm-hint">Bán cả chó lẫn đồ ăn dư. Mỗi thẻ luôn giữ lại 1 bản, cấp cộng không tính vào giá.</p>
		<div class="segmented-control" role="group" aria-label="Loại thẻ dư">
			{#each KINDS as option (option.name)}
				<button
					type="button"
					class:active={kind === option.kind}
					aria-pressed={kind === option.kind}
					onclick={() => (kind = option.kind)}
				>
					{option.name}
				</button>
			{/each}
		</div>
		<SparePicker {collection} {farm} {kind} worth={(key) => sellPrice(farm, key)} unit="bones" bind:picked />
		{#if cartCount}
			<div class="farm-checkout">
				<span>{cartCount} thẻ, được <Bones n={cartWorth} /></span>
				<Button disabled={store.busy} onclick={() => (selling = true)}>Bán</Button>
			</div>
		{/if}
	</section>
{/if}

<Modal
	bind:open={() => open, (next) => next || (selected = null)}
	title={selected ? dogName(farm, selected) : ''}
	description={selected ? [rankName(selected), finishName(selected)].filter(Boolean).join(', ') : ''}
	wide
>
	{#if selected && dog}
		{@const key = selected}
		<div class="farm-sheet dog-sheet">
			<div class="dog-sheet-card"><GachaCard card={dog.card} finish={dog.finish} eager live /></div>
			<div>
				{#if copies}
					<dl class="farm-facts">
						<div>
							<dt>Đang làm gì</dt>
							<dd>{JOBS[job]}</dd>
						</div>
						<div>
							<dt>Kiếm được khi thả</dt>
							<dd><Bones n={income(key)} />/ngày</dd>
						</div>
						<div>
							<dt>Cấp cộng</dt>
							<dd>+{farm.plus[key] ?? 0}</dd>
						</div>
						<div>
							<dt>Số bản</dt>
							<dd>{copies}{copies > 1 ? `, dư ${copies - 1}` : ''}</dd>
						</div>
					</dl>
					<div class="dog-actions">
						{#if job === 'out' || job === 'pinned'}
							{#if job === 'pinned'}
								<Button
									variant="outline"
									disabled={store.busy}
									onclick={() =>
										layout({ pinned: without(farm.pinned, key) }, `Đã bỏ ghim ${dogName(farm, key)}.`)}
								>
									<PinOff /> Bỏ ghim
								</Button>
							{:else}
								<Button
									variant="outline"
									disabled={store.busy}
									onclick={() =>
										layout(
											{ pinned: [...farm.pinned, key] },
											`${dogName(farm, key)} được ghim, luôn ở ngoài trại.`
										)}
								>
									<Pin /> Ghim ngoài trại
								</Button>
							{/if}
							{#if !farm.autoFill}
								<Button variant="outline" disabled={store.busy} onclick={() => comeIn(key)}>
									<Home /> Cho vào nghỉ
								</Button>
							{/if}
						{:else if farm.autoFill}
							<Button
								variant="outline"
								disabled={store.busy || farm.pinned.length >= slots}
								onclick={() => goOut(key, true)}
							>
								<Pin /> Ghim ngoài trại
							</Button>
						{:else}
							<Button
								variant="outline"
								disabled={store.busy || (farm.dogs.length >= slots && !weakest)}
								onclick={() => goOut(key, false)}
							>
								<Trees />
								{farm.dogs.length >= slots && weakest
									? `Thả ra thay ${dogName(farm, weakest)}`
									: 'Thả ra trại'}
							</Button>
						{/if}
						{#if job === 'home'}
							<Button
								variant="outline"
								disabled={store.busy}
								onclick={() =>
									layout({ home: without(farm.home, key) }, `${dogName(farm, key)} được phép ra ngoài.`)}
							>
								<Trees /> Thôi giữ trong nhà
							</Button>
						{:else}
							<Button
								variant="outline"
								disabled={store.busy}
								onclick={() =>
									layout(
										{ home: [...farm.home, key] },
										`${dogName(farm, key)} ở yên trong nhà, không ai trộm được.`
									)}
							>
								<Home /> Giữ trong nhà
							</Button>
						{/if}
						{#if job === 'guard'}
							<Button
								variant="outline"
								disabled={store.busy}
								onclick={() =>
									layout({ guards: without(farm.guards, key) }, `${dogName(farm, key)} hết ca gác.`)}
							>
								<Shield /> Thôi canh cổng
							</Button>
						{:else}
							<Button variant="outline" disabled={store.busy || !gate} onclick={() => guard(key)}>
								<Shield />
								{!gate
									? `Canh cổng: mở từ cấp ${UNLOCK.guard}`
									: farm.guards.length >= gate
										? `Canh cổng thay ${dogName(farm, farm.guards[0])}`
										: 'Canh cổng'}
							</Button>
						{/if}
						{#if job === 'sniffer'}
							<Button
								variant="outline"
								disabled={store.busy}
								onclick={() => layout({ sniffer: null }, `${dogName(farm, key)} thôi đi ngửi.`)}
							>
								<Search /> Thôi đánh hơi
							</Button>
						{:else}
							<Button
								variant="outline"
								disabled={store.busy || farm.level < UNLOCK.sniffer}
								onclick={() => layout({ sniffer: key }, `${dogName(farm, key)} đi ngửi đồ.`)}
							>
								<Search />
								{farm.level < UNLOCK.sniffer ? `Đánh hơi: mở từ cấp ${UNLOCK.sniffer}` : 'Đi đánh hơi'}
							</Button>
						{/if}
						{#if copies > 1}
							<Button variant="outline" onclick={() => sellThis(key)}>Bán {copies - 1} bản dư</Button>
						{/if}
					</div>
				{:else}
					<p class="farm-empty">Con này không còn ở nhà bạn nữa. Xem nhật ký để biết nó đi đâu.</p>
				{/if}
			</div>
		</div>
	{/if}
</Modal>

<Modal
	bind:open={() => asking !== null, (next) => next || (asking = null)}
	title="Thả ra ngoài thật chứ?"
	description="Con này quý. Ra trại thì kiếm được nhiều xương, nhưng kẻ trộm bắt được là mất luôn, không chuộc lại được. Trại chỉ hỏi một lần."
	compact
>
	<div class="farm-sheet farm-confirm">
		<Button variant="outline" onclick={() => (asking = null)}>Để trong nhà</Button>
		<Button
			disabled={store.busy}
			onclick={async () => {
				if (asking) await layout(asking.change, asking.done);
				asking = null;
			}}
		>
			Thả ra
		</Button>
	</div>
</Modal>

<Modal
	bind:open={selling}
	title={`Bán ${cartCount} thẻ dư?`}
	description="Bán rồi không lấy lại được. Bản cuối cùng của mỗi thẻ vẫn ở với bạn."
	compact
	locked={store.busy}
>
	<div class="farm-sheet">
		<p class="farm-total"><Bones n={cartWorth} full /></p>
		{#if prized}<p class="farm-warning">Trong đó có {prized} thẻ từ Super Rare trở lên.</p>{/if}
		{#if cartWorth > room}
			<p class="farm-warning">
				Ví chỉ còn chỗ cho <Bones n={Math.max(0, room)} />. Bớt vài thẻ rồi bán tiếp sau nhé.
			</p>
		{/if}
		<div class="farm-confirm">
			<Button variant="outline" disabled={store.busy} onclick={() => (selling = false)}>Khoan đã</Button>
			<Button disabled={store.busy || !cartCount || cartWorth > room} onclick={sell}>
				{store.doing === 'sell' ? 'Đang bán…' : 'Bán hết chỗ này'}
			</Button>
		</div>
	</div>
</Modal>
