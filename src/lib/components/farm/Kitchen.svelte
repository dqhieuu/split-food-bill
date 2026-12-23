<script lang="ts">
	import { onMount } from 'svelte';
	import { ChefHat, PartyPopper } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { GachaState } from '$lib/domain/check-in';
	import { FEAST_GOALS } from '$lib/domain/farm/config';
	import { heldKeys, parseKey, spare } from '$lib/domain/farm/cards';
	import { FOODS, RECIPES, needsCopy, type FoodUse } from '$lib/domain/farm/food';
	import { cardPoints, fodderPoints } from '$lib/domain/farm/smash';
	import { RECIPE_IDS, type CardCount, type CardKey, type FarmState } from '$lib/domain/farm/types';
	import { CARDS } from '$lib/domain/gacha';
	import DogCard from './DogCard.svelte';
	import SparePicker from './SparePicker.svelte';
	import { BOX_NAMES, cardName, clockTime, percent, times, type Attempt } from './words';

	let {
		store,
		farm,
		collection,
		actor,
		attempt
	}: {
		store: FarmStore;
		farm: FarmState;
		collection: GachaState;
		actor: string;
		attempt: Attempt;
	} = $props();

	const SHELVES: { use: FoodUse; tab: string; name: string; hint: string }[] = [
		{
			use: 'meal',
			tab: 'Bữa của trại',
			name: 'Bữa của trại',
			hint: 'Cả đàn ăn no thì kiếm thêm xương trong 24 giờ. Mỗi ngày một bữa.'
		},
		{
			use: 'spice',
			tab: 'Gia vị lò',
			name: 'Gia vị lò',
			hint: 'Nêm vào lần Chó chặt kế tiếp, như quay nhiều lần rồi lấy lần tốt nhất.'
		},
		{
			use: 'guard',
			tab: 'Chó canh',
			name: 'Khẩu phần chó canh',
			hint: 'Chó canh no bụng thì tỉnh ngủ hơn trong 24 giờ.'
		},
		{
			use: 'drink',
			tab: 'Mồi nhậu',
			name: 'Mồi nhậu',
			hint: 'Bày ở cổng cho kẻ trộm sà vào, quên luôn chuyện trộm. Chó nhà mình không ăn món này.'
		}
	];
	/** More would only be slow to open. */
	const FIRST = 12;
	const dishName = (id: string) => CARDS.find((card) => card.id === id)?.name ?? 'Món lạ';

	let shelf = $state<FoodUse>('meal');
	let whole = $state<FoodUse[]>([]);
	let trying = $state(false);
	let mix = $state.raw<CardKey[]>([]);
	let giving = $state(false);
	let gifts = $state.raw<Partial<Record<CardKey, number>>>({});
	let groupError = $state('');

	const foods = $derived(heldKeys(collection, farm, 'food'));
	const spares = (key: CardKey) => spare(collection, farm, key);
	const dishOf = (key: CardKey) => parseKey(key)!.card.id;
	const ready = (use: FoodUse) =>
		foods.filter((key) => FOODS[dishOf(key)]?.use === use && (spares(key) > 0 || !needsCopy(farm, key)));

	function effect(key: CardKey): string {
		const id = dishOf(key);
		const { use, value } = FOODS[id];
		if (use === 'meal') return `Kiếm thêm ${percent(value)}`;
		if (use === 'spice')
			return `Tính như ${value.toLocaleString('vi-VN')} lần đập${id === 'thien-cau-an-trang' ? ', chặn tụt cấp và vỡ' : ''}`;
		if (value >= 50) return 'Lần trộm kế tiếp chắc chắn hụt';
		return `Khó trộm hơn ${value}%${id === 'mam-tom' ? ', lộ tên dù đeo khẩu trang' : ''}`;
	}
	/** Why this shelf waits, or ''. */
	function waits(use: FoodUse): string {
		if (use === 'meal' && farm.mealUntil > store.clock)
			return `Hôm nay cả trại ăn rồi. Bữa sau dọn từ ${clockTime(farm.mealUntil)}.`;
		if (use === 'spice' && farm.spice)
			return `Lò đang có gia vị ${times(farm.spice.power)}, còn ${farm.spice.left} lần đập. Đập xong hãy nêm tiếp.`;
		return '';
	}
	const drunk = (key: CardKey) => FOODS[dishOf(key)].value >= 50 && farm.drunkGate;
	const DONE: Record<FoodUse, string> = {
		meal: 'Cả đàn chén sạch trong 6 giây.',
		spice: 'Lò thơm phức, sẵn sàng đập.',
		guard: 'Chó canh ợ một tiếng rồi đứng thẳng lưng.',
		drink: 'Đã bày mâm ra cổng, chờ khách không mời.'
	};

	const mixable = $derived(foods.filter((key) => spares(key) > 0));
	const mixDishes = $derived(mix.map(dishOf));
	const recipe = $derived(
		mix.length === 3
			? RECIPE_IDS.find((id) => RECIPES[id].dishes.every((dish) => mixDishes.includes(dish)))
			: undefined
	);
	const canCook = (dishes: string[]) => dishes.every((dish) => mixable.some((key) => dishOf(key) === dish));
	async function cook(id: (typeof RECIPE_IDS)[number]) {
		const reply = await attempt(
			store.post('cook', { recipe: id }),
			`${RECIPES[id].name} ra lò: ${RECIPES[id].text}.`
		);
		if (reply) {
			mix = [];
			if (id === 'birthday') void loadGroup();
		}
	}

	async function loadGroup() {
		groupError = '';
		try {
			await store.loadGroup();
		} catch (cause) {
			groupError = (cause as Error).message;
		}
	}
	onMount(loadGroup);
	const points = $derived(
		Object.values(store.group?.feast.points ?? {}).reduce((sum, value) => sum + value, 0)
	);
	const mine = $derived(store.group?.feast.points[actor] ?? 0);
	const cart = $derived(
		(Object.entries(gifts) as [CardKey, number][]).flatMap(([key, count]): CardCount[] => {
			const some = Math.min(count, spares(key));
			return some > 0 ? [{ key, count: some }] : [];
		})
	);
	const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
	async function give() {
		const total = fodderPoints(cart);
		const reply = await attempt(
			store.post('feast', { cards: cart }),
			`Góp thêm ${number(total)} điểm vào bàn tiệc. Cả nhóm xoa bụng.`
		);
		if (!reply) return;
		gifts = {};
		giving = false;
		void loadGroup();
	}
</script>

<p class="farm-hint">Chỉ dùng được món dư. Bản có màu ăn được 2 lần, lấp lánh 3 lần, màu lấp lánh 5 lần.</p>

<div class="segmented-control" role="group" aria-label="Món để làm gì">
	{#each SHELVES as { use, tab } (use)}
		<button
			type="button"
			class:active={shelf === use}
			aria-pressed={shelf === use}
			onclick={() => (shelf = use)}
		>
			{tab}
		</button>
	{/each}
</div>

{#each SHELVES.filter(({ use }) => use === shelf) as { use, name, hint } (use)}
	{@const dishes = ready(use)}
	{@const wait = waits(use)}
	<section class="farm-block" aria-labelledby={`kitchen-${use}`}>
		<h3 id={`kitchen-${use}`}>{name}</h3>
		<p class="farm-hint">{hint}</p>
		{#if wait}<p class="farm-note">{wait}</p>{/if}
		{#if dishes.length}
			<ul class="dish-list">
				{#each whole.includes(use) ? dishes : dishes.slice(0, FIRST) as key (key)}
					<li>
						<DogCard cardKey={key}>
							<small>{effect(key)}</small>
							<small>
								{needsCopy(farm, key) ? `Dư ${spares(key)} bản` : `Đang ăn dở, còn ${farm.bites[key]} lần`}
							</small>
						</DogCard>
						<Button
							variant="outline"
							disabled={store.busy || !!wait || drunk(key)}
							aria-label={`Dọn ${cardName(key)}`}
							onclick={() => attempt(store.post('eat', { key }), DONE[use])}
						>
							{drunk(key) ? 'Đang bày' : 'Dọn ra'}
						</Button>
					</li>
				{/each}
			</ul>
			{#if dishes.length > FIRST && !whole.includes(use)}
				<Button variant="outline" onclick={() => (whole = [...whole, use])}>
					Xem hết {dishes.length} món
				</Button>
			{/if}
		{:else}
			<p class="farm-empty">Chưa có món dư nào cho mục này.</p>
		{/if}
	</section>
{/each}

<section class="farm-block" aria-labelledby="kitchen-recipes">
	<h3 id="kitchen-recipes"><ChefHat size={16} aria-hidden="true" /> Thực đơn bí truyền</h3>
	<p class="farm-hint">Ghép đúng 3 món thì ra thực đơn. Chưa ghép ra thì chỉ có cách đi hỏi hàng xóm.</p>
	<ul class="recipe-list">
		{#each RECIPE_IDS as id (id)}
			{@const known = farm.recipes.includes(id)}
			<li class:known>
				{#if known}
					<div>
						<strong>{RECIPES[id].name}</strong>
						<small>{RECIPES[id].dishes.map(dishName).join(' + ')}</small>
						<small>{RECIPES[id].text}</small>
					</div>
					<Button
						variant="outline"
						disabled={store.busy || !canCook(RECIPES[id].dishes)}
						aria-label={`Nấu ${RECIPES[id].name}`}
						onclick={() => cook(id)}
					>
						{canCook(RECIPES[id].dishes) ? 'Nấu' : 'Thiếu món'}
					</Button>
				{:else}
					<div><strong>???</strong><small>Món gì đó + món gì đó + món gì đó</small></div>
				{/if}
			</li>
		{/each}
	</ul>
	{#if !trying}
		<Button variant="outline" onclick={() => (trying = true)}>Thử ghép 3 món</Button>
	{:else}
		<div class="merge-bowl">
			<ul class="farm-chips" aria-label="Món dư để thử ghép">
				{#each mixable as key (key)}
					{@const on = mix.includes(key)}
					<li>
						<button
							type="button"
							class="farm-chip"
							aria-pressed={on}
							disabled={!on && (mix.length >= 3 || mixDishes.includes(dishOf(key)))}
							onclick={() => (mix = on ? mix.filter((other) => other !== key) : [...mix, key])}
						>
							{cardName(key)}
						</button>
					</li>
				{:else}<li class="farm-empty">Chưa có món nào dư để thử.</li>{/each}
			</ul>
			<p role="status" class="farm-note">
				{#if mix.length < 3}Đã chọn {mix.length}/3 món.
				{:else if recipe}Mùi thơm lạ lắm. Hình như ra món thật!
				{:else}Ba món này đặt cạnh nhau, đàn chó quay mặt đi.{/if}
			</p>
			<Button disabled={store.busy || !recipe} onclick={() => recipe && cook(recipe)}>Nấu thử</Button>
		</div>
	{/if}
</section>

<section class="farm-block" aria-labelledby="kitchen-feast">
	<h3 id="kitchen-feast"><PartyPopper size={16} aria-hidden="true" /> Bàn tiệc chung tuần này</h3>
	{#if store.group}
		{#if store.group.party && store.group.party.until > store.clock}
			<p class="farm-note">
				Đang có tiệc sinh nhật, cả nhóm kiếm thêm 10% tới {clockTime(store.group.party.until)}.
			</p>
		{/if}
		<p class="farm-hint">Cả nhóm góp món dư. Đủ mốc thì ai có góp đều được chia thùng.</p>
		<div
			class="farm-bar feast-bar"
			role="progressbar"
			aria-label="Điểm bàn tiệc"
			aria-valuemin={0}
			aria-valuemax={70}
			aria-valuenow={Math.min(70, points)}
		>
			<i style:--done={Math.min(1, points / 70)}></i>
		</div>
		<ol class="feast-goals">
			{#each FEAST_GOALS as goal (goal.points)}
				<li class:done={points >= goal.points}><strong>{goal.points} điểm</strong> {BOX_NAMES[goal.box]}</li>
			{/each}
		</ol>
		<p>Cả nhóm có {number(points)} điểm, bạn góp {number(mine)}.</p>
		{#if giving}
			<SparePicker {collection} {farm} kind="food" worth={cardPoints} unit="points" bind:picked={gifts} />
			<div class="farm-checkout">
				<span>{cart.length ? `Góp ${number(fodderPoints(cart))} điểm` : 'Chọn món để góp'}</span>
				<Button variant="ghost" onclick={() => (giving = false)}>Thôi</Button>
				<Button disabled={store.busy || !cart.length} onclick={give}>Góp vào bàn</Button>
			</div>
		{:else}
			<Button variant="outline" onclick={() => (giving = true)}>Góp món</Button>
		{/if}
	{:else if groupError}
		<div class="farm-empty">
			<p>{groupError}</p>
			<Button variant="outline" onclick={loadGroup}>Thử lại</Button>
		</div>
	{:else}<p class="farm-empty" role="status">Đang kê bàn…</p>{/if}
</section>
