<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { onMount, tick } from 'svelte';
	import { ArrowLeft, HatGlasses, RefreshCw, Shield, Star } from '@lucide/svelte';
	import type { FarmPlays, FarmStore } from '$lib/client/farm-store.svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import { parseKey } from '$lib/domain/farm/cards';
	import { combine } from '$lib/domain/farm/chance';
	import { FEE_DAYS, UNLOCK } from '$lib/domain/farm/config';
	import { LETTERS } from '$lib/domain/farm/events';
	import { ITEMS, TOOL_LIMIT } from '$lib/domain/farm/items';
	import { LEVELS, inDays } from '$lib/domain/farm/levels';
	import { bullyFactor, canRob, guardPoints, raidChance, rarityFactor } from '$lib/domain/farm/raid';
	import { medalRank } from '$lib/domain/farm/smash';
	import type { CardKey, FarmState, ItemId, Neighbour, RaidReply } from '$lib/domain/farm/types';
	import { localDate } from '$lib/domain/ledger';
	import type { Member } from '$lib/domain/types';
	import Avatar from '../Avatar.svelte';
	import GachaCard from '../gacha/GachaCard.svelte';
	import Bones from './Bones.svelte';
	import FarmScene from './FarmScene.svelte';
	import { cardOf, finishName, fullName } from './FodderPicker.svelte';
	import ItemArt from './ItemArt.svelte';
	import { isLost, percent, refocus, said } from './OddsBar.svelte';
	import PlusBoard from './PlusBoard.svelte';
	import PlusMedal from './PlusMedal.svelte';
	import RaidPlay from './RaidPlay.svelte';
	import { timeLeft } from './words';

	let { store, members, actor }: { store: FarmStore; gacha: GachaStore; members: Member[]; actor: string } =
		$props();
	/** `chance` is the one on the page; the server asks again when the house got harder since. */
	type Body = FarmPlays['raid'][0];

	const memberOf = (uid: string) => members.find(({ id }) => id === uid);
	const nameOf = (uid: string) => memberOf(uid)?.name ?? 'Người đã rời nhóm';
	const farm = $derived(store.farm);
	const farms = $derived(
		(store.neighbours ?? []).filter(({ uid }) => uid !== actor).toSorted((a, b) => b.level - a.level)
	);
	const spent = $derived(
		!!farm && farm.raids.date === localDate(new Date(store.clock)) && farm.raids.count >= 1
	);
	/** The rules of the server, fed with the little that others may see. Whatever is hidden it finds out itself. */
	function whyNot(owner: Neighbour, revenge: boolean): string | null {
		if (!farm) return null;
		const now = store.clock;
		const seen = {
			uid: owner.uid,
			level: owner.level,
			seenAt: owner.closed ? -Infinity : now,
			dogs: owner.dogs.map(({ key }) => key),
			shieldUntil: owner.shieldUntil,
			wardUntil: 0
		} as unknown as FarmState;
		// The day's attempt is said once for the whole street.
		return canRob({ ...farm, raids: { date: '', count: 0 } }, seen, now, revenge);
	}
	const debt = $derived(farm?.revenge && farm.revenge.until > store.clock ? farm.revenge : null);
	const debtFarm = $derived(debt ? farms.find(({ uid }) => uid === debt.on) : undefined);
	const debtDog = $derived(debt && debtFarm?.dogs.find(({ key }) => key === debt.key));
	const letters = $derived((store.log ?? []).filter(({ type }) => type === 'letter').slice(0, 5));

	let error = $state('');
	let lost = $state.raw<Body | null>(null);
	let loading = $state(false);
	async function refresh() {
		loading = true;
		error = '';
		try {
			await store.loadNeighbours();
		} catch (cause) {
			error = said(cause);
			lost = null;
		} finally {
			loading = false;
		}
	}
	onMount(() => {
		void refresh();
		// Only for the letters; the street works without them.
		store.loadLog().catch(() => {});
	});

	/** With room for it the street stays beside the gate, and the first good house is already in view. */
	let wide = $state(0);
	const beside = $derived(wide >= 1040);
	$effect(() => {
		if (!beside || at || show || !farms.length) return;
		const first = farms.find((owner) => !owner.closed && !whyNot(owner, false)) ?? farms[0];
		at = first.uid;
	});

	/* Standing at somebody's gate. */
	let at = $state<string | null>(null);
	let revenge = $state(false);
	let aim = $state<CardKey | null>(null);
	let tools = $state.raw<ItemId[]>([]);
	let gate = $state<HTMLElement>();
	let street = $state<HTMLElement>();
	const host = $derived(farms.find(({ uid }) => uid === at));
	const barred = $derived(host ? whyNot(host, revenge) : null);
	const victim = $derived(host?.dogs.find(({ key }) => key === aim));
	const masked = $derived(!!farm && farm.maskUntil > store.clock);
	const bag = $derived(
		(Object.keys(ITEMS) as ItemId[]).filter(
			(id) => ITEMS[id].use === 'tool' && farm?.items[id] && !(id === 'mask' && masked)
		)
	);
	const carried = $derived(tools.filter((id) => bag.includes(id)));
	const chase = $derived(
		revenge && farm ? combine(farm.revengeBonus, farm.gps === aim ? (ITEMS.gps.points ?? 0) : 0) : 0
	);
	const chanceFor = ({ key, plus }: Neighbour['dogs'][number], with_: ItemId[] = carried) =>
		farm && host && parseKey(key)
			? raidChance({
					guard: guardPoints(host),
					traps: [],
					fence: false,
					tools: with_,
					revenge: chase,
					key,
					plus,
					thiefLevel: farm.level,
					ownerLevel: host.level
				})
			: 0;
	const nameOfDog = ({ key, name }: Neighbour['dogs'][number]) => name || cardOf(key)?.name || 'Chó lạ';

	async function visit(owner: Neighbour, back?: CardKey) {
		at = owner.uid;
		revenge = !!back;
		aim = back ?? null;
		tools = [];
		error = '';
		await tick();
		gate?.focus({ preventScroll: true });
		if (!beside) gate?.scrollIntoView({ block: 'start' });
	}
	const pick = (key: CardKey) => {
		// Guards stay where they are, and a debt is about one dog only.
		if (!revenge && host?.dogs.some((dog) => dog.key === key)) aim = key;
	};
	const pack = (id: ItemId) =>
		(tools = carried.includes(id)
			? carried.filter((other) => other !== id)
			: [...carried, id].slice(-TOOL_LIMIT));

	/* The raid itself. */
	let show = $state.raw<{ reply: RaidReply; host: Neighbour; revenge: boolean } | null>(null);
	async function send(body: Body, owner: Neighbour) {
		if (store.busy) return;
		error = '';
		lost = null;
		gachaSound.unlock();
		try {
			show = { host: owner, revenge: body.revenge, reply: await store.play('raid', body) };
		} catch (cause) {
			error = said(cause);
			lost = isLost(cause) ? body : null;
			// Somebody may have been faster, so look at the street again.
			if (!lost) store.loadNeighbours().catch(() => {});
		}
	}
	const raid = () =>
		host &&
		victim &&
		void send({ uid: host.uid, key: victim.key, tools: carried, revenge, chance: chanceFor(victim) }, host);
	function home() {
		show = null;
		at = null;
		aim = null;
		void refresh();
		store.loadLog().catch(() => {});
		refocus(() => street);
	}
	const prepare = (item: ItemId) =>
		void store.post('use', { item }).then(
			() => (error = ''),
			(cause) => ((error = said(cause)), (lost = null))
		);
</script>

{#snippet failure()}
	{#if error}
		<div class="play-error" role="alert">
			<p>{error}</p>
			{#if lost && host}
				{@const body = lost}
				{@const owner = host}
				<Button variant="outline" disabled={store.busy} onclick={() => void send(body, owner)}>
					Thử lại đúng chuyến đó
				</Button>
			{:else if !store.neighbours}
				<Button variant="outline" onclick={() => void refresh()}>
					<RefreshCw aria-hidden="true" />Thử lại
				</Button>
			{/if}
		</div>
	{/if}
{/snippet}

<div class="village-room" bind:clientWidth={wide}>
	{#if farm && host}
		<section class="gate" bind:this={gate} tabindex="-1" aria-labelledby="gate-title">
			<div class="gate-yard">
				<Button variant="outline" class="gate-back" onclick={() => (at = null)}>
					<ArrowLeft aria-hidden="true" />Về xóm
				</Button>
				<h3 id="gate-title">{revenge ? 'Đòi nợ ở nhà' : 'Rình nhà'} {nameOf(host.uid)}</h3>
				<FarmScene
					level={host.level}
					era={host.era}
					wall={host.wall}
					dogs={host.dogs}
					guards={host.guards}
					boxes={0}
					glitter={false}
					onpick={pick}
					calm={false}
				/>
				{#if barred}
					<p class="play-warn">
						{barred}{#if host.shieldUntil > store.clock}{' '}Còn {timeLeft(
								host.shieldUntil - store.clock
							)}.{/if}
					</p>
				{/if}
				<h4>{revenge ? 'Con phải đòi về' : 'Bắt con nào?'}</h4>
				<ul class="target-list">
					{#each revenge ? host.dogs.filter(({ key }) => key === aim) : host.dogs as dog (dog.key)}
						{@const printing = parseKey(dog.key)}
						{#if printing}
							<li>
								<button
									type="button"
									aria-pressed={dog.key === aim}
									disabled={store.busy}
									onclick={() => pick(dog.key)}
								>
									<span class="target-card"><GachaCard card={printing.card} finish={printing.finish} /></span>
									<span class="fodder-name">
										{nameOfDog(dog)}{#if dog.plus}<b class="plus-tag">+{dog.plus}</b>{/if}
										<small>{printing.card.rank} · {finishName(dog.key)}</small>
										<strong class="number">{percent(chanceFor(dog))}</strong>
									</span>
								</button>
							</li>
						{/if}
					{/each}
				</ul>
				{#if host.guards.length}
					<p class="play-note">
						Đang canh cổng: {host.guards.map((key) => cardOf(key)?.name ?? 'chó lạ').join(', ')}. Chó canh thì
						không bắt được.
					</p>
				{/if}
			</div>
			<div class="gate-plan">
				{#if revenge && (farm.items.whistle || farm.items.drum)}
					<div class="play-buttons">
						{#each ['whistle', 'drum'] as const as item (item)}
							{#if farm.items[item]}
								<Button
									variant="outline"
									disabled={store.busy || farm.revengeBonus >= ITEMS[item].points!}
									onclick={() => prepare(item)}
								>
									<ItemArt id={item} size={24} />Dùng {ITEMS[item].name}, +{ITEMS[item].points}%
								</Button>
							{/if}
						{/each}
					</div>
				{/if}

				<h4>Mang theo gì? <span class="number">{carried.length}/{TOOL_LIMIT}</span></h4>
				{#if bag.length}
					<ul class="tool-list">
						{#each bag as id (id)}
							<li>
								<button
									type="button"
									aria-pressed={carried.includes(id)}
									disabled={store.busy || (carried.length >= TOOL_LIMIT && !carried.includes(id))}
									onclick={() => pack(id)}
								>
									<ItemArt {id} size={40} />
									<span>
										<strong>{ITEMS[id].name}</strong> <small>×{farm.items[id]}</small><small>
											{ITEMS[id].text}
										</small>
									</span>
								</button>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="play-note">Túi không có đồ nghề nào. Đi tay không cũng được, chỉ hơi run.</p>
				{/if}
				{#if masked}<p class="play-note">
						Đang đeo khẩu trang, còn {timeLeft(farm.maskUntil - store.clock)}.
					</p>{/if}

				{#if victim}
					<div class="raid-plan">
						<p class="raid-chance">
							<strong class="number">{percent(chanceFor(victim))}</strong> bắt được {nameOfDog(victim)}
						</p>
						<ul class="raid-why">
							<li>
								Chó canh: {host.guards.length ? `khó hơn ${percent(guardPoints(host) / 100, 0)}` : 'không có'}
							</li>
							<li>
								Độ quý của con này: x{rarityFactor(victim.key, victim.plus).toLocaleString('vi-VN', {
									maximumFractionDigits: 2
								})}
							</li>
							{#if bullyFactor(farm.level, host.level) < 1}
								<li>
									Trại bạn hơn {farm.level - host.level} cấp, bắt nạt thì khó: x{bullyFactor(
										farm.level,
										host.level
									).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}
								</li>
							{/if}
							{#if chase}<li>Đi đòi nợ: dễ hơn {percent(chase / 100, 0)}</li>{/if}
						</ul>
						<p class="play-note">
							Chưa tính bẫy và đồ phòng thủ, vì chủ nhà giấu kỹ. Trên đường cũng có thể gặp chuyện. Trộm hụt
							thì đền <Bones n={Math.min(farm.bones, inDays(farm.level, FEE_DAYS.raid))} />{carried.includes(
								'exciter'
							)
								? ', nhưng có Exciter nên chạy kịp'
								: ''}.
						</p>
					</div>
				{/if}
				{@render failure()}
				<div class="play-buttons">
					<Button class="raid-go" disabled={store.busy || !victim || !!barred || spent} onclick={raid}>
						<HatGlasses aria-hidden="true" />
						{store.doing === 'raid'
							? 'Đang trèo tường…'
							: spent
								? 'Hôm nay đã đi trộm rồi'
								: victim
									? `Trộm ${nameOfDog(victim)}`
									: 'Chọn một con đã'}
					</Button>
				</div>
			</div>
		</section>
	{/if}
	{#if farm && (!host || beside)}
		<section class="village" bind:this={street} tabindex="-1" aria-label="Hàng xóm">
			{#if farm.level < UNLOCK.raid}
				<p class="play-tip">
					Trại lên cấp {UNLOCK.raid} mới đi trộm được. Cứ ngó nghiêng trước cho quen đường.
				</p>
			{:else}
				<p class="play-tip">
					{spent
						? 'Hôm nay đã đi trộm rồi. Mai lại đi tiếp.'
						: 'Còn một lượt trộm hôm nay. Bắt được là được thật, mất cũng là mất thật.'}
				</p>
			{/if}

			{#if debt}
				<div class="debt">
					<div class="debt-card">
						{#if parseKey(debt.key)}{@const { card, finish } = parseKey(debt.key)!}<GachaCard
								{card}
								{finish}
							/>{/if}
					</div>
					<div>
						<h3>
							{debt.on ? nameOf(debt.on) : 'Kẻ lạ mặt'} đang giữ {cardOf(debt.key)?.name ?? 'chó của bạn'}
						</h3>
						<p class="play-note">
							{!debt.on
								? 'Nó đeo khẩu trang nên chưa biết là ai. Tờ rơi sẽ làm lộ mặt.'
								: !debtFarm
									? 'Chưa thấy trại nhà đó.'
									: !debtDog
										? 'Nó đang bị giấu trong nhà. Giấu thì nó cũng không kiếm được xương cho người ta.'
										: (whyNot(debtFarm, true) ?? 'Nó đang ở ngoài sân. Không tính giới hạn 7 ngày.')}
							Còn {timeLeft(debt.until - store.clock)} để đòi.
						</p>
						{#if debt.on}
							<Button
								disabled={!debtFarm || !debtDog}
								onclick={() => debtFarm && void visit(debtFarm, debt.key)}
							>
								Trả thù
							</Button>
						{:else}
							<Button disabled={store.busy || !farm.items.flyer} onclick={() => prepare('flyer')}>
								<ItemArt id="flyer" size={24} />{farm.items.flyer ? 'Dán Tờ rơi' : 'Chưa có Tờ rơi'}
							</Button>
						{/if}
					</div>
				</div>
			{/if}

			{#if letters.length}
				<details class="letters" open>
					<summary>Thư của chó đi xa</summary>
					<ul>
						{#each letters as { id, key, value } (id)}
							<li>
								<p>"{LETTERS[value ?? 0] ?? LETTERS[0]}"</p>
								<small>{cardOf(key ?? '')?.name ?? 'Một con chó'}</small>
							</li>
						{/each}
					</ul>
				</details>
			{/if}

			{@render failure()}
			{#if !store.neighbours}
				{#if !error}<p class="play-empty" role="status">Đang ngó sang nhà hàng xóm…</p>{/if}
			{:else if !farms.length}
				<PlusBoard people={[{ uid: actor, best: farm.best }]} {actor} {memberOf} />
				<p class="play-empty">Cả xóm chưa ai dựng trại. Rủ mọi người vào cho có người để trộm.</p>
			{:else}
				<PlusBoard people={[{ uid: actor, best: farm.best }, ...farms]} {actor} {memberOf} />
				<ul class="street">
					{#each farms as owner (owner.uid)}
						{@const why = whyNot(owner, false)}
						<li class:closed={owner.closed} class:here={owner.uid === at}>
							<header>
								<Avatar member={memberOf(owner.uid)} />
								<div>
									<h3>{nameOf(owner.uid)}</h3>
									<p class="play-note">
										Cấp {owner.level}, {LEVELS[owner.level - 1]?.eraName}
									</p>
								</div>
								{#if owner.best}
									{@const step = medalRank(owner.best)}
									<span class="honours">
										{#if step}<PlusMedal rank={step} size={32} /><span class="sr-only">
												Búa Vô Cực bậc {step},
											</span>{/if}
										<span class="plus-tag" title="Cấp cộng cao nhất">
											<span class="sr-only">Cấp cộng cao nhất</span>+{owner.best}
										</span>
									</span>
								{/if}
								{#if owner.trophies}<span class="stars">
										<Star size={14} aria-hidden="true" />{owner.trophies}<span class="sr-only"> Sao</span>
									</span>{/if}
							</header>
							<ul class="yard" aria-label={`Chó ngoài sân, ${owner.dogs.length} con`}>
								{#each owner.dogs as dog (dog.key)}
									{@const printing = parseKey(dog.key)}
									{#if printing}
										<li data-rank={printing.card.rank}>
											<GachaCard card={printing.card} finish={printing.finish} />
											{#if dog.plus}<span class="plus-tag">+{dog.plus}</span>{/if}
											<span class="sr-only">{fullName(dog.key)}</span>
										</li>
									{/if}
								{:else}
									<li class="play-note">Sân trống trơn.</li>
								{/each}
							</ul>
							<p class="play-note">
								{owner.guards.length
									? `Canh cổng: ${owner.guards.map((key) => cardOf(key)?.name ?? 'chó lạ').join(', ')}.`
									: 'Cổng không có chó canh.'}
							</p>
							<div class="street-foot">
								{#if owner.robAgainAt > store.clock && !owner.closed}
									<span class="status">Trộm lại được sau {timeLeft(owner.robAgainAt - store.clock)}</span>
								{:else if owner.shieldUntil > store.clock && !owner.closed}
									<span class="status">
										<Shield size={16} aria-hidden="true" />Được bảo vệ, còn {timeLeft(
											owner.shieldUntil - store.clock
										)}
									</span>
								{:else if why}<span class="status">{why}</span>{/if}
								<Button variant={why || spent ? 'outline' : 'default'} onclick={() => void visit(owner)}>
									{why || spent ? 'Ngó sang' : 'Rình nhà này'}<span class="sr-only">
										, nhà {nameOf(owner.uid)}
									</span>
								</Button>
							</div>
						</li>
					{/each}
				</ul>
				<Button variant="outline" disabled={loading} onclick={() => void refresh()}>
					<RefreshCw aria-hidden="true" />{loading ? 'Đang ngó…' : 'Ngó lại cả xóm'}
				</Button>
			{/if}

			<details class="rules">
				<summary>Con nào không trộm được, vì sao?</summary>
				<ul>
					<li><strong>Giữ trong nhà:</strong> cửa khóa, không ai vào được. Đổi lại nó không kiếm xương.</li>
					<li><strong>Canh cổng:</strong> nó đang thức và đang nhìn bạn.</li>
					<li><strong>Đi đánh hơi:</strong> không có ở sân.</li>
					<li><strong>Bản trùng trong kho:</strong> thẻ nằm trong kho thì không ra sân.</li>
					<li>
						Trại vừa mất chó được bảo vệ 48 giờ. Mỗi nhà chỉ trộm lại sau 7 ngày. Còn 2 con ngoài sân thì tha.
					</li>
				</ul>
			</details>
		</section>
	{/if}
</div>

{#if show}
	<RaidPlay
		reply={show.reply}
		host={show.host}
		revenge={show.revenge}
		name={nameOf(show.host.uid)}
		onDone={() => home()}
	/>
{/if}
