<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Landmark, Lock, Star } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import type { GachaState } from '$lib/domain/check-in';
	import { heldKeys, parseKey } from '$lib/domain/farm/cards';
	import { NAME_LENGTH, UNLOCK } from '$lib/domain/farm/config';
	import { ERAS, inDays, trophyPrice } from '$lib/domain/farm/levels';
	import {
		COLLARS,
		DYES,
		HATS,
		TEMPLE_GOALS,
		WALLS,
		namePrice,
		openWalls,
		stylePrice,
		type StyleItem
	} from '$lib/domain/farm/style';
	import type { CardKey, FarmState } from '$lib/domain/farm/types';
	import Bones from './Bones.svelte';
	import DogCard from './DogCard.svelte';
	import FarmDog from './FarmDog.svelte';
	import { WEAR_FILE, shownEra } from './art';
	import { cardName, dogName, isShort, type Attempt } from './words';

	let {
		store,
		farm,
		collection,
		attempt
	}: { store: FarmStore; farm: FarmState; collection: GachaState; attempt: Attempt } = $props();

	type Part = 'hat' | 'collar' | 'dye';
	/** Dogs people can see come first. */
	const dogs = $derived(
		[...new Set([...farm.dogs, ...farm.guards, ...heldKeys(collection, farm, 'dog')])].filter(parseKey)
	);
	let picked = $state<CardKey | null>(null);
	let part = $state<Part>('hat');
	/** The last tab is about the farm itself, not about a dog. */
	let place = $state(false);
	let title = $state('');
	/** Tried on but not paid for. */
	let trial = $state.raw<{ part: Part; item: StyleItem } | null>(null);
	let all = $state(false);
	const dog = $derived(picked && dogs.includes(picked) ? picked : (dogs[0] ?? null));
	const worn = $derived((dog && farm.wear[dog]) || {});
	const shown = $derived(trial ? { ...worn, [trial.part]: trial.item.id } : worn);
	const shelf = $derived(part === 'hat' ? HATS : part === 'collar' ? COLLARS : DYES);
	const PARTS: { id: Part; name: string }[] = [
		{ id: 'hat', name: 'Mũ nón' },
		{ id: 'collar', name: 'Vòng cổ' },
		{ id: 'dye', name: 'Nhuộm lông' }
	];
	const STAGE = { x: 50, y: 96, size: 78, go: 0, time: 0, late: 0, row: 0 };

	/** Asking before what the dog wears is thrown away. */
	let leaving = $state(false);
	// Another dog, chosen or because this one left: what was typed and tried on belongs to the old one.
	$effect(() => {
		const key = dog;
		untrack(() => {
			title = (key && farm.names[key]) || '';
			trial = null;
			leaving = false;
		});
	});
	const wornItem = (of: Part) =>
		(of === 'hat' ? HATS : of === 'collar' ? COLLARS : DYES).find(({ id }) => id === worn[of]);
	const wornName = (of: Part) => (of === 'dye' ? 'màu ' : '') + (wornItem(of)?.name ?? 'này');
	const again = $derived.by(() => {
		const item = wornItem(part);
		return item ? ` với giá ${stylePrice(farm.level, item).toLocaleString('vi-VN')} xương` : '';
	});
	async function pay() {
		if (!dog || !trial) return;
		const { part, item } = trial;
		const text = part === 'dye' ? `đã nhuộm màu ${item.name}` : `đã có ${item.name}`;
		const price = stylePrice(farm.level, item);
		if (
			await attempt(
				store.post('wear', { key: dog, [part]: item.id, price }),
				`${dogName(farm, dog)} ${text}.`
			)
		)
			trial = null;
	}
	async function takeOff() {
		if (dog)
			await attempt(
				store.post('wear', { key: dog, [part]: null }),
				`${dogName(farm, dog)} trở lại tự nhiên.`
			);
		leaving = false;
	}

	let groupError = $state('');
	async function loadGroup() {
		groupError = '';
		try {
			await store.loadGroup();
		} catch (cause) {
			groupError = (cause as Error).message;
		}
	}
	onMount(loadGroup);
	const given = $derived(store.group?.temple ?? 0);
	const goal = $derived(TEMPLE_GOALS.findIndex((amount) => amount > given));
	const walls = $derived(openWalls(given));
	const gifts = $derived([0.1, 0.5, 1].map((days) => inDays(farm.level, days)));
	const star = $derived(trophyPrice(farm.trophies));
</script>

<div class="style-room">
	<div class="style-view">
		{#if dog}
			<div class="style-stage">
				<FarmDog
					dog={{ key: dog, plus: farm.plus[dog] ?? 0, name: farm.names[dog], wear: shown }}
					place={STAGE}
					lively
					onpick={() => {}}
				/>
			</div>
			<h3>{dogName(farm, dog)}</h3>
			<ul class="style-dogs" aria-label="Chọn chó">
				{#each all ? dogs : dogs.slice(0, 12) as key (key)}
					<li>
						<DogCard
							cardKey={key}
							name={farm.names[key]}
							plus={farm.plus[key]}
							pressed={key === dog}
							onclick={() => (picked = key)}
						/>
					</li>
				{/each}
				{#if !all && dogs.length > 12}
					<li><Button variant="outline" onclick={() => (all = true)}>Xem hết {dogs.length} con</Button></li>
				{/if}
			</ul>
		{:else}<p class="farm-empty">Chưa có con chó nào để mặc đồ.</p>{/if}
	</div>

	<div class="style-choices">
		<div class="segmented-control" role="group" aria-label="Loại đồ">
			{#each PARTS as { id, name } (id)}
				<button
					type="button"
					class:active={!place && part === id}
					aria-pressed={!place && part === id}
					onclick={() => {
						place = false;
						part = id;
						trial = null;
					}}
				>
					{name}
				</button>
			{/each}
			<button type="button" class:active={place} aria-pressed={place} onclick={() => (place = true)}>
				Cảnh trại
			</button>
		</div>
		{#if place}
			<section class="farm-block" aria-labelledby="style-scene">
				<h3 id="style-scene">Cảnh trại</h3>
				{#if farm.level < UNLOCK.era}
					<p class="farm-locked">
						<Lock size={16} aria-hidden="true" /> Đổi qua lại giữa các thời kỳ mở từ cấp {UNLOCK.era}
					</p>
				{:else}
					<div class="farm-chips" role="group" aria-label="Thời kỳ">
						{#each ERAS as { id, name, from } (id)}
							{#if farm.level >= from}
								<button
									type="button"
									class="farm-chip"
									aria-pressed={shownEra(farm.level, farm.era) === id}
									disabled={store.busy}
									onclick={() => attempt(store.post('era', { era: id }), `Trại quay về thời ${name}.`)}
								>
									{name}
								</button>
							{/if}
						{/each}
					</div>
				{/if}
				<h4>Cảnh của Đình làng</h4>
				<div class="farm-chips" role="group" aria-label="Cảnh của Đình làng">
					<button
						type="button"
						class="farm-chip"
						aria-pressed={!farm.wall}
						disabled={store.busy}
						onclick={() => attempt(store.post('era', { era: farm.era, wall: null }), 'Đã cất cảnh đình.')}
					>
						Không dùng
					</button>
					{#each WALLS as wall, index (wall.id)}
						{@const isOpen = walls.includes(wall)}
						<button
							type="button"
							class="farm-chip"
							aria-pressed={farm.wall === wall.id}
							disabled={store.busy || !isOpen}
							onclick={() =>
								attempt(
									store.post('era', { era: farm.era, wall: wall.id }),
									`Phía sau trại giờ là ${wall.name}.`
								)}
						>
							{wall.name}
							{#if !isOpen}<small>
									<Lock size={12} aria-hidden="true" />
									<Bones n={TEMPLE_GOALS[index]} />
								</small>{/if}
						</button>
					{/each}
				</div>
			</section>

			<section class="farm-block" aria-labelledby="style-temple">
				<h3 id="style-temple"><Landmark size={16} aria-hidden="true" /> Đình làng cún</h3>
				{#if store.group}
					<p>Cả nhóm đã góp <Bones n={given} />.</p>
					{#if goal >= 0}
						<div
							class="farm-bar"
							role="progressbar"
							aria-label="Tới mốc kế tiếp"
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={Math.floor((given / TEMPLE_GOALS[goal]) * 100)}
						>
							<i style:--done={given / TEMPLE_GOALS[goal]}></i>
						</div>
						<p class="farm-hint">
							Đủ <Bones n={TEMPLE_GOALS[goal]} /> thì cả nhóm được dùng cảnh {WALLS[goal].name}.
						</p>
					{:else}<p class="farm-hint">Đình đã xây xong hết. Góp thêm để lấy phúc.</p>{/if}
					<div class="farm-confirm farm-start">
						{#each gifts as gift (gift)}
							<Button
								variant="outline"
								disabled={store.busy || gift > farm.bones}
								onclick={async () => {
									if (
										await attempt(
											store.post('temple', { bones: gift }),
											'Đã góp. Cụ từ gật đầu, đàn chó gật theo.'
										)
									)
										void loadGroup();
								}}
							>
								Góp <Bones n={gift} />
							</Button>
						{/each}
					</div>
					{#if gifts.some(isShort)}
						<p class="farm-hint">
							Các mức góp:
							{#each gifts as gift, index (gift)}{index ? ', ' : ''}<Bones n={gift} full />{/each}
						</p>
					{/if}
				{:else if groupError}
					<div class="farm-empty">
						<p>{groupError}</p>
						<Button variant="outline" onclick={loadGroup}>Thử lại</Button>
					</div>
				{:else}<p class="farm-empty" role="status">Đang hỏi cụ từ…</p>{/if}
			</section>

			<section class="farm-block" aria-labelledby="style-stars">
				<h3 id="style-stars"><Star size={16} aria-hidden="true" /> Sao</h3>
				{#if farm.level < UNLOCK.trophy}
					<p class="farm-locked"><Lock size={16} aria-hidden="true" /> Gắn Sao mở từ cấp {UNLOCK.trophy}</p>
				{:else}
					<p>Bạn có {farm.trophies} Sao. Sao không làm gì cả, chỉ để hàng xóm nhìn.</p>
					<Button
						disabled={store.busy || star > farm.bones}
						onclick={() => attempt(store.post('trophy', { price: star }), 'Thêm một Sao lên cổng!')}
					>
						<Star /> Gắn 1 Sao <Bones n={star} />
					</Button>
					<p class="farm-hint">Giá <Bones n={star} full /></p>
				{/if}
			</section>
		{:else if farm.level < UNLOCK.dress}
			<p class="farm-locked">
				<Lock size={16} aria-hidden="true" /> Đặt tên và mặc đồ mở từ cấp {UNLOCK.dress}, nhuộm lông từ cấp {UNLOCK.dye}
			</p>
		{:else if dog}
			<form
				class="style-name"
				onsubmit={(event) => {
					event.preventDefault();
					if (dog)
						void attempt(
							store.post('name', { key: dog, name: title.trim(), price: namePrice(farm.level) }),
							title.trim() ? `Từ nay nó tên là ${title.trim()}.` : 'Nó lấy lại tên cũ.'
						);
				}}
			>
				<label for="dog-name">Tên riêng</label>
				<div>
					<Input id="dog-name" bind:value={title} maxlength={NAME_LENGTH} placeholder={cardName(dog)} />
					<Button
						type="submit"
						variant="outline"
						disabled={store.busy ||
							title.trim() === (farm.names[dog] ?? '') ||
							(!!title.trim() && farm.bones < namePrice(farm.level))}
					>
						{#if title.trim() || !farm.names[dog]}Đặt tên <Bones n={namePrice(farm.level)} />{:else}Bỏ tên
							riêng{/if}
					</Button>
				</div>
				{#if isShort(namePrice(farm.level))}
					<small class="farm-hint">Đặt tên giá <Bones n={namePrice(farm.level)} full /></small>
				{/if}
			</form>
			{#if part === 'dye' && farm.level < UNLOCK.dye}
				<p class="farm-locked"><Lock size={16} aria-hidden="true" /> Tiệm nhuộm mở từ cấp {UNLOCK.dye}</p>
			{:else}
				<ul class="style-shelf">
					{#each shelf as item (item.id)}
						<li>
							<button
								type="button"
								aria-pressed={shown[part] === item.id}
								onclick={() => (trial = worn[part] === item.id ? null : { part, item })}
							>
								{#if 'color' in item}<i style:background={String(item.color)}></i>
								{:else}<svg viewBox={part === 'hat' ? '0 0 64 48' : '0 0 64 32'} aria-hidden="true">
										<use href={`${WEAR_FILE}#${item.id}`} />
									</svg>{/if}
								<span>{item.name}</span>
								{#if worn[part] === item.id}<small>Đang dùng</small>
								{:else}<small><Bones n={stylePrice(farm.level, item)} /></small>{/if}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if trial}
				{@const price = stylePrice(farm.level, trial.item)}
				{#if worn[trial.part]}
					<p class="farm-warning">
						{trial.part === 'dye' ? 'Nhuộm màu này' : 'Lấy món này'} là mất luôn {wornName(trial.part)} đang dùng,
						muốn dùng lại phải mua lại.
					</p>
				{/if}
				{#if isShort(price)}<p class="farm-hint">Giá <Bones n={price} full /></p>{/if}
			{/if}
			<div class="farm-confirm">
				{#if worn[part]}
					<Button variant="outline" disabled={store.busy} onclick={() => (leaving = true)}>
						{part === 'dye' ? 'Tẩy màu' : 'Cởi ra'}
					</Button>
				{/if}
				{#if trial}
					{@const price = stylePrice(farm.level, trial.item)}
					<Button disabled={store.busy || price > farm.bones} onclick={pay}>
						{price > farm.bones ? 'Chưa đủ xương' : `Lấy ${trial.item.name}`}
						<Bones n={price} />
					</Button>
				{/if}
			</div>
		{/if}
	</div>
</div>

<Modal
	bind:open={leaving}
	title={part === 'dye' ? `Tẩy ${wornName(part)} thật chứ?` : `Cởi ${wornName(part)} ra thật chứ?`}
	description={part === 'dye'
		? `Tẩy là mất luôn, muốn có lại màu này phải nhuộm lại${again}.`
		: `Cởi ra là mất luôn, muốn ${part === 'hat' ? 'đội' : 'đeo'} lại phải mua lại${again}.`}
	compact
	locked={store.busy}
>
	<div class="farm-sheet farm-confirm">
		<Button variant="outline" onclick={() => (leaving = false)}>Cứ để vậy</Button>
		<Button disabled={store.busy} onclick={takeOff}>{part === 'dye' ? 'Tẩy màu' : 'Cởi ra'}</Button>
	</div>
</Modal>
