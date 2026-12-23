<script lang="ts">
	import { Gift, Lock } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { GachaState } from '$lib/domain/check-in';
	import { boxOdds, boxesReady, luckOf, nextKind } from '$lib/domain/farm/boxes';
	import { heldKeys } from '$lib/domain/farm/cards';
	import { UNLOCK, trapPlaces } from '$lib/domain/farm/config';
	import { ITEMS, ITEM_LIMIT, TIERS } from '$lib/domain/farm/items';
	import type { BoxKind, CardKey, FarmState, ItemId, ItemTier } from '$lib/domain/farm/types';
	import DogCard from './DogCard.svelte';
	import ItemArt from './ItemArt.svelte';
	import { ITEMS_FILE } from './art';
	import { BOX_NAMES, dogName, percent, timeLeft, type Attempt } from './words';

	let {
		store,
		farm,
		collection,
		attempt
	}: { store: FarmStore; farm: FarmState; collection: GachaState; attempt: Attempt } = $props();

	/** Taken along on a raid or added to a smash, so there is nothing to press here. */
	const ELSEWHERE: Partial<Record<ItemId, string>> = {
		sausage: 'Chọn mang theo lúc đi trộm, ở mục Hàng xóm.',
		sack: 'Chọn mang theo lúc đi trộm, ở mục Hàng xóm.',
		cutter: 'Chọn mang theo lúc đi trộm, ở mục Hàng xóm.',
		exciter: 'Chọn mang theo lúc đi trộm, ở mục Hàng xóm.',
		lofi: 'Chọn mang theo lúc đi trộm, ở mục Hàng xóm.',
		'keep-charm': 'Bỏ vào ở tab Chó chặt trong Lò.',
		'life-charm': 'Bỏ vào ở tab Chó chặt trong Lò.'
	};
	const FUN: Partial<Record<ItemId, string>> = {
		ball: 'Cả đàn đuổi theo quả bóng. Không con nào chịu trả lại.',
		confetti: 'Bụp! Cả đàn giật mình, rồi đòi bắn lại.',
		paint: 'Trại thơm mùi sơn mới. Có dấu chân chó trên tường.'
	};
	const GATE: ItemId[] = ['banana', 'sign', 'lock'];

	let opening = $state(false);
	let shaking = $state(false);
	let found = $state.raw<{ item: ItemId; kind: BoxKind; kept: number } | null>(null);
	let chosen = $state<ItemId | null>(null);
	let collar = $state(false);
	let merging = $state(false);
	let bowl = $state.raw<ItemId[]>([]);
	let merged = $state.raw<{ item: ItemId; kept: number } | null>(null);

	const boxes = $derived(boxesReady(farm, store.clock));
	const luck = $derived(luckOf(farm, store.clock));
	const kind = $derived(nextKind(farm, store.clock));
	const odds = $derived(boxOdds(luck, kind));
	const have = (item: ItemId) => farm.items[item] ?? 0;
	const total = $derived(Object.values(farm.items).reduce((sum, count) => sum + (count ?? 0), 0));
	const traps = $derived(trapPlaces(farm.level));
	const bowlTier = $derived<ItemTier | null>(bowl.length ? ITEMS[bowl[0]].tier : null);
	const inBowl = (item: ItemId) => bowl.filter((other) => other === item).length;

	async function openBox() {
		opening = true;
		found = null;
		shaking = true;
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const [reply] = await Promise.all([
			attempt(store.play('box')),
			new Promise((resolve) => setTimeout(resolve, calm ? 0 : 900))
		]);
		shaking = false;
		if (reply) found = reply.result;
		else opening = false;
	}
	/** Another one would start the same 24 hours again. */
	const running = (item: ItemId) =>
		item === 'stone-dog'
			? farm.wardUntil
			: item === 'fence'
				? farm.fenceUntil
				: item === 'mask'
					? farm.maskUntil
					: 0;
	/** Why it cannot be used right now, or ''. */
	function blocked(item: ItemId): string {
		if (ITEMS[item].use === 'trap' && !traps) return `Đồ giữ chó dùng được từ cấp ${UNLOCK.trap1}.`;
		if (running(item) > store.clock) return `Đang có tác dụng, còn ${timeLeft(running(item) - store.clock)}.`;
		if (GATE.includes(item) && farm.traps.length >= traps)
			return 'Cổng hết chỗ đặt bẫy, chờ kẻ trộm tới dẫm đã.';
		if ((item === 'whistle' || item === 'drum') && !farm.revenge) return 'Bạn chưa có món nợ nào để đòi.';
		if (item === 'flyer' && (!farm.revenge || farm.revenge.on))
			return 'Không có kẻ trộm giấu tên nào để tìm.';
		return '';
	}
	async function use(item: ItemId, key?: CardKey) {
		const reply = await attempt(
			store.post('use', { item, ...(key ? { key } : {}) }),
			FUN[item] ??
				(key ? `Đã đeo ${ITEMS[item].name} cho ${dogName(farm, key)}.` : `Đã dùng ${ITEMS[item].name}.`)
		);
		collar = false;
		if (reply && !have(item)) chosen = null;
	}
	async function merge() {
		const reply = await attempt(store.play('merge', { items: bowl }));
		if (!reply) return;
		merged = reply.result;
		bowl = [];
	}
	function put(item: ItemId) {
		merged = null;
		if (bowl.length < 3 && inBowl(item) < have(item) && (!bowlTier || bowlTier === ITEMS[item].tier))
			bowl = [...bowl, item];
	}
</script>

<div class="box-shelf">
	<svg class="box-picture" viewBox="0 0 64 64" aria-hidden="true"><use href={`${ITEMS_FILE}#box`} /></svg>
	<div>
		<h3>{boxes ? `${boxes} thùng chờ mở` : 'Chưa có thùng nào'}</h3>
		<p class="farm-hint">
			Cứ {farm.magnetUntil > store.clock ? '6' : '8'} giờ có một thùng, để dành được {farm.magnetUntil >
			store.clock
				? 4
				: 3} thùng. May mắn {Math.round(luck)}.
		</p>
		<Button disabled={store.busy || !boxes} onclick={openBox}><Gift /> Mở thùng</Button>
	</div>
	<details class="farm-details">
		<summary>Trong thùng có gì</summary>
		<p>
			Thùng kế tiếp là <strong>{BOX_NAMES[kind]}</strong>.
			{#if farm.fortune}Thần Tài: còn {farm.fortune} thùng tốt.{/if}
		</p>
		<ul class="odds-list">
			{#each TIERS as { id, name } (id)}
				<li data-tier={id}><span>{name}</span><strong>{percent(odds[id], 2)}</strong></li>
			{/each}
		</ul>
		<p class="farm-hint">
			Cùng độ hiếm thì món nào cũng ngang nhau. Thùng tốt bỏ đồ thường, thùng xịn chỉ có đồ hiếm trở lên.
		</p>
	</details>
</div>

<div class="farm-toolbar">
	<h3>Túi đồ <small>{total} món, mỗi loại tối đa {ITEM_LIMIT}</small></h3>
	{#if farm.level >= UNLOCK.merge}
		<Button
			variant="outline"
			aria-pressed={merging}
			onclick={() => {
				merging = !merging;
				bowl = [];
				merged = null;
			}}
		>
			{merging ? 'Thôi ghép' : 'Ghép 3 món'}
		</Button>
	{:else}
		<span class="farm-locked"><Lock size={16} aria-hidden="true" /> Ghép đồ mở từ cấp {UNLOCK.merge}</span>
	{/if}
</div>

{#if merging}
	<div class="merge-bowl">
		<p class="farm-hint">Bấm 3 món cùng độ hiếm. Ra 1 món ngẫu nhiên hiếm hơn một bậc.</p>
		<ol aria-label="Món bỏ vào để ghép">
			{#each { length: 3 } as _, index (index)}
				<li>
					{#if bowl[index]}
						<button
							type="button"
							aria-label={`Lấy ${ITEMS[bowl[index]].name} ra`}
							onclick={() => (bowl = bowl.filter((_, other) => other !== index))}
						>
							<ItemArt id={bowl[index]} size={44} />
						</button>
					{/if}
				</li>
			{/each}
		</ol>
		<Button disabled={store.busy || bowl.length < 3} onclick={merge}>
			{store.doing === 'merge' ? 'Đang ghép…' : 'Ghép'}
		</Button>
		{#if merged}
			<p class="merge-result" data-tier={ITEMS[merged.item].tier} role="status">
				<ItemArt id={merged.item} size={44} /> Ra <strong>{ITEMS[merged.item].name}</strong>
			</p>
		{/if}
	</div>
{/if}

{#if total}
	{#each TIERS as { id: tier, name, items } (tier)}
		{@const own = items.filter(have)}
		{#if own.length}
			<section class="farm-block" aria-labelledby={`bag-${tier}`}>
				<h3 id={`bag-${tier}`} class="tier-name" data-tier={tier}>{name}</h3>
				<ul class="item-grid">
					{#each own as item (item)}
						{@const full =
							merging && (tier === 'epic' || inBowl(item) >= have(item) || (bowlTier && bowlTier !== tier))}
						<li>
							<button
								type="button"
								class="item-card"
								data-tier={tier}
								aria-pressed={merging ? undefined : chosen === item}
								disabled={!!full}
								onclick={() => (merging ? put(item) : (chosen = item))}
							>
								<ItemArt id={item} size={56} />
								<strong>{ITEMS[item].name}</strong>
								<span class="item-count">×{have(item) - (merging ? inBowl(item) : 0)}</span>
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/each}
{:else}
	<p class="farm-empty">Túi trống trơn. Mở thùng là có đồ ngay.</p>
{/if}

<Modal bind:open={opening} title={found ? 'Trong thùng có…' : 'Đang cạy nắp thùng'} compact locked={shaking}>
	<div class="farm-sheet box-stage" class:shaking data-tier={found ? ITEMS[found.item].tier : undefined}>
		{#if found}
			<div class="box-prize"><ItemArt id={found.item} size={120} /></div>
			<div role="status">
				<small class="tier-name" data-tier={ITEMS[found.item].tier}>
					{TIERS.find(({ id }) => id === ITEMS[found!.item].tier)?.name}{found.kind && found.kind !== 'plain'
						? `, từ ${BOX_NAMES[found.kind]}`
						: ''}
				</small>
				<strong>{ITEMS[found.item].name}</strong>
				<p>
					{found.kept === 0
						? `Túi đã có đủ ${ITEM_LIMIT} cái rồi nên đàn chó tha đi chơi mất.`
						: ITEMS[found.item].text}
				</p>
			</div>
			<div class="farm-confirm">
				<Button variant="outline" onclick={() => (opening = false)}>Cất vào túi</Button>
				{#if boxes}<Button disabled={store.busy} onclick={openBox}>Mở tiếp, còn {boxes}</Button>{/if}
			</div>
		{:else}
			<svg class="box-picture" viewBox="0 0 64 64" aria-hidden="true"><use href={`${ITEMS_FILE}#box`} /></svg>
			<p role="status">Có tiếng lục cục bên trong…</p>
		{/if}
	</div>
</Modal>

{#if chosen && have(chosen) && !merging}
	{@const item = chosen}
	<section class="bag-foot" aria-label={ITEMS[item].name}>
		<ItemArt id={item} size={64} />
		<div role="status">
			<strong>{ITEMS[item].name}</strong> <small>Có {have(item)} cái</small>
			<p>{ITEMS[item].text}</p>
			{#if ELSEWHERE[item]}<p class="farm-hint">{ELSEWHERE[item]}</p>
			{:else if blocked(item)}<p class="farm-warning">{blocked(item)}</p>{/if}
		</div>
		{#if !ELSEWHERE[item]}
			<Button
				disabled={store.busy || !!blocked(item)}
				onclick={() => (item === 'gps' ? (collar = true) : use(item))}
			>
				{store.doing === 'use' ? 'Đang dùng…' : item === 'gps' ? 'Chọn chó' : 'Dùng 1 cái'}
			</Button>
		{/if}
	</section>
{/if}

<Modal bind:open={collar} title="Đeo cho con nào?" description={ITEMS.gps.text} wide>
	{#if collar}
		<div class="farm-sheet item-sheet">
			<ul class="kennel-grid">
				{#each heldKeys(collection, farm, 'dog') as key (key)}
					<li>
						<DogCard
							cardKey={key}
							name={farm.names[key]}
							plus={farm.plus[key]}
							tag={farm.gps === key ? 'Đang đeo' : farm.dogs.includes(key) ? 'Ngoài trại' : ''}
							disabled={store.busy}
							onclick={() => use('gps', key)}
						/>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</Modal>
