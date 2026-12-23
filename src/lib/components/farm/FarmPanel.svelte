<script lang="ts">
	import '$lib/styles/views/farm.css';
	import { onDestroy, untrack } from 'svelte';
	import { Tween, prefersReducedMotion } from 'svelte/motion';
	import {
		ArrowLeftRight,
		Backpack,
		Flame,
		Lock,
		PawPrint,
		Pause,
		Play,
		RefreshCw,
		ScrollText,
		Shirt,
		Soup,
		Store,
		Trophy,
		Users
	} from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import { memberBadges } from '$lib/domain/achievements';
	import { cardStats } from '$lib/domain/card-stats';
	import { boxesReady } from '$lib/domain/farm/boxes';
	import { held, heldKeys, parseKey } from '$lib/domain/farm/cards';
	import { BADGES_PER_DAY, BADGE_BONES, HOUR_MS, UNLOCK } from '$lib/domain/farm/config';
	import { dogIncome, farmRate, ready, settle } from '$lib/domain/farm/income';
	import { bestLayout, isValuable, suggestion } from '$lib/domain/farm/layout';
	import { LEVELS, storageHours, walletCap } from '$lib/domain/farm/levels';
	import type { BoxKind, CardKey, FarmState, LogEntry, LogTab } from '$lib/domain/farm/types';
	import { localDate } from '$lib/domain/ledger';
	import type { AppState, Member } from '$lib/domain/types';
	import AwayReport from './AwayReport.svelte';
	import Bag from './Bag.svelte';
	import Bones from './Bones.svelte';
	import Diary from './Diary.svelte';
	import FarmScene from './FarmScene.svelte';
	import Kennel from './Kennel.svelte';
	import Kitchen from './Kitchen.svelte';
	import Shop from './Shop.svelte';
	import Upgrade from './Upgrade.svelte';
	import Wardrobe from './Wardrobe.svelte';
	import {
		BOX_NAMES,
		dogName,
		happened,
		isShort,
		knownCards,
		percent,
		timeLeft,
		type Attempt
	} from './words';

	let {
		store,
		gacha,
		members,
		history,
		actor,
		groupId
	}: {
		store: FarmStore;
		gacha: GachaStore;
		members: Member[];
		/** What the achievements are counted from. */
		history: Pick<AppState, 'bills' | 'ledger'>;
		actor: string;
		groupId: string;
	} = $props();

	type TabId = 'dogs' | 'bag' | 'shop' | 'kitchen' | 'forge' | 'village' | 'market' | 'style' | 'diary';
	const TABS: { id: TabId; name: string; icon: typeof PawPrint; from?: number }[] = [
		{ id: 'dogs', name: 'Đàn chó', icon: PawPrint },
		{ id: 'bag', name: 'Kho đồ', icon: Backpack },
		{ id: 'kitchen', name: 'Bếp', icon: Soup },
		{ id: 'forge', name: 'Lò', icon: Flame, from: UNLOCK.forge },
		{ id: 'shop', name: 'Tiệm', icon: Store, from: UNLOCK.shop },
		{ id: 'village', name: 'Hàng xóm', icon: Users, from: UNLOCK.raid },
		{ id: 'market', name: 'Trao đổi', icon: ArrowLeftRight, from: UNLOCK.trade },
		{ id: 'style', name: 'Làm đẹp', icon: Shirt },
		{ id: 'diary', name: 'Nhật ký', icon: ScrollText }
	];
	/** Fetched when their tab is first opened. */
	const ROOMS = {
		forge: () => import('./Forge.svelte'),
		village: () => import('./Village.svelte'),
		market: () => import('./Market.svelte')
	};

	let tab = $state<TabId | null>(null);
	let picked = $state.raw<CardKey | null>(null);
	let sheet = $state.raw<CardKey | null>(null);
	let fullWallet = $state(false);
	let away = $state(true);
	let notice = $state.raw<{ text: string; bad: boolean } | null>(null);
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;
	let gain = $state.raw<{ bones: number } | null>(null);
	let body = $state<HTMLElement>();
	onDestroy(() => clearTimeout(noticeTimer));

	const farm = $derived(store.farm);
	const level = $derived(farm ? (LEVELS[farm.level - 1] ?? LEVELS[LEVELS.length - 1]) : LEVELS[0]);
	const current = $derived(TABS.find(({ id }) => id === tab));
	const names = $derived(new Map(members.map(({ id, name }) => [id, name])));
	const nameOf = (uid: string) => (uid === actor ? 'bạn' : (names.get(uid) ?? 'Người đã rời nhóm'));

	function say(text: string, bad = false) {
		clearTimeout(noticeTimer);
		notice = { text, bad };
		noticeTimer = setTimeout(() => (notice = null), bad ? 7000 : 4500);
	}
	const attempt: Attempt = async (work, done) => {
		// An old complaint must not stand beside the answer to the next try.
		if (notice?.bad) notice = null;
		try {
			const result = await work;
			if (done) say(typeof done === 'string' ? done : done(result));
			return { result };
		} catch (cause) {
			say(cause instanceof Error ? cause.message : 'Chưa làm được. Vui lòng thử lại.', true);
			return null;
		}
	};

	/* Memory of this device: a convenience, so blocked storage is fine. */
	const seenPath = $derived(`farm-diary:${groupId}:${actor}`);
	const CALM = 'farm-calm';
	function recall(key: string): string | null {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	}
	function remember(key: string, value: string) {
		try {
			localStorage.setItem(key, value);
		} catch {
			// Forgotten with the page.
		}
	}
	let calm = $state(recall(CALM) === '1');
	function readSeen(): Partial<Record<LogTab, number>> {
		try {
			return JSON.parse(recall(untrack(() => seenPath)) ?? '{}') ?? {};
		} catch {
			return {};
		}
	}
	let seen = $state.raw(readSeen());
	function onSeen(which: LogTab, at: number) {
		if (at <= (seen[which] ?? 0)) return;
		seen = { ...seen, [which]: at };
		remember(seenPath, JSON.stringify(seen));
	}
	const isNews = (entry: LogEntry) => happened(entry, actor);
	const news = $derived(store.news.filter(isNews));
	const longAway = $derived(away && !!store.lastSeen && store.now() - store.lastSeen > HOUR_MS);
	const unread = $derived(
		[...news, ...(store.log ?? []), ...(store.group?.feed ?? [])].some(
			(entry) => isNews(entry) && entry.at > (seen[entry.tab] ?? 0)
		)
	);

	const waiting = $derived(farm ? ready(farm, store.clock) : 0);
	const rate = $derived(farm ? farmRate(farm, store.clock) : 0);
	const boxes = $derived(farm ? boxesReady(farm, store.clock) : 0);
	const hoursLeft = $derived.by(() => {
		if (!farm?.dogs.length) return null;
		const { filled } = settle(farm, store.clock);
		return Math.max(0, storageHours(farm.level, farm.clockUntil > store.clock) * HOUR_MS - filled);
	});
	const space = $derived(farm ? Math.max(0, walletCap(farm) - farm.bones) : 0);
	const wallet = new Tween(untrack(() => store.farm?.bones ?? 0));
	$effect(() => {
		const bones = farm?.bones ?? 0;
		untrack(() => void wallet.set(bones, { duration: prefersReducedMotion.current ? 0 : 700 }));
	});

	/** For screen readers, which do not see the number pop up. */
	let collected = $state('');
	async function collect() {
		collected = '';
		const reply = await attempt(store.post('collect'));
		if (!reply?.result) return;
		const { bones, lost } = reply.result;
		gain = { bones };
		collected = `Thu được ${bones.toLocaleString('vi-VN')} xương.`;
		if (lost) say(`Ví đầy rồi, rơi mất ${lost.toLocaleString('vi-VN')} xương.`, true);
	}

	const scene = $derived(
		(farm?.dogs ?? []).map((key) => ({
			key,
			plus: farm!.plus[key] ?? 0,
			name: farm!.names[key],
			wear: farm!.wear[key],
			income: dogIncome(farm!, key)
		}))
	);

	/** What is working right now, strongest of each kind. */
	const effects = $derived.by(() => {
		if (!farm) return [];
		const now = store.clock;
		const list: { id: string; text: string; until: number }[] = [];
		const add = (id: string, text: string, until: number) => {
			if (until > now) list.push({ id, text, until });
		};
		for (const kind of ['income', 'guard'] as const) {
			const top = farm.buffs
				.filter((buff) => buff.kind === kind && buff.until > now)
				.sort((a, b) => b.value - a.value)[0];
			if (top)
				add(
					kind,
					kind === 'income' ? `Kiếm thêm ${percent(top.value)}` : `Khó trộm hơn ${top.value}%`,
					top.until
				);
		}
		add('ward', 'Không ai trộm được', farm.wardUntil);
		// The village drum gets a thief past the shield.
		if (farm.shieldUntil > farm.wardUntil) add('shield', 'Được bảo vệ', farm.shieldUntil);
		add('fence', 'Hàng rào kẽm gai', farm.fenceUntil);
		add('luck', 'May mắn +40', farm.luckUntil);
		add('blessed', 'Thầy phong thủy phù hộ', farm.blessedUntil);
		add('magnet', 'Nam châm hút thùng', farm.magnetUntil);
		add('clock', 'Kho chứa thêm 12 giờ', farm.clockUntil);
		add('mask', 'Đang đeo khẩu trang', farm.maskUntil);
		return list;
	});

	const ask = $derived(farm?.autoFill ? bestLayout(gacha.state, farm).asks : []);
	const tip = $derived(farm ? suggestion(gacha.state, farm) : null);
	const answer = (key: CardKey, out: boolean) =>
		attempt(
			store.post(
				'layout',
				knownCards(out ? { allowed: [...farm!.allowed, key] } : { home: [...farm!.home, key] })
			),
			out ? `${dogName(farm!, key)} ra trại kiếm xương.` : `${dogName(farm!, key)} ở yên trong nhà.`
		);
	const takeTip = () => {
		if (!farm || !tip) return;
		const { out, in: comes } = tip;
		void attempt(
			store.post('layout', knownCards({ dogs: [...farm.dogs.filter((key) => key !== out), comes] })),
			`${dogName(farm, comes)} ra trại kiếm xương.`
		);
	};

	const badges = $derived(memberBadges(history, actor, cardStats(gacha.state)));
	/** Levels reached now but not paid yet, as the server will count them. */
	const rewards = $derived(
		farm
			? badges.reduce(
					(sum, { achievement, level }) => sum + Math.max(0, level - (farm.claimed[achievement.id] ?? 0)),
					0
				)
			: 0
	);
	const walletFull = $derived(!!farm && walletCap(farm) - farm.bones < BADGE_BONES);
	const claimsLeft = $derived(
		farm && farm.claims.date === localDate(new Date(store.clock))
			? Math.max(0, BADGES_PER_DAY - farm.claims.count)
			: BADGES_PER_DAY
	);
	const claim = () =>
		attempt(store.post('claim'), ({ claimed }) => {
			if (!claimed.length) return 'Chưa có cấp thành tựu nào mới để nhận.';
			const total = claimed.reduce((sum, { bones }) => sum + bones, 0);
			const kinds = Object.entries(BOX_NAMES).flatMap(([kind, name]) => {
				const count = claimed.filter(({ box }) => box === (kind as BoxKind)).length;
				return count ? [`${count} ${name}`] : [];
			});
			return `Nhận thưởng ${claimed.length} cấp thành tựu: ${total.toLocaleString('vi-VN')} xương, ${kinds.join(', ')}.`;
		});

	const canRevenge = (entry: LogEntry) =>
		entry.type === 'robbed' &&
		!!farm?.revenge &&
		farm.revenge.key === entry.key &&
		farm.revenge.until > store.clock;

	function openTab(id: TabId) {
		tab = id;
		requestAnimationFrame(() => {
			body?.focus({ preventScroll: true });
			body?.scrollIntoView({
				block: 'nearest',
				behavior: prefersReducedMotion.current ? 'instant' : 'smooth'
			});
		});
	}
	const goDiary = () => {
		store.clearNews();
		away = false;
		openTab('diary');
	};

	/** The team fills itself on the server, so new cards ask for a visit. */
	let rolled = untrack(() => gacha.state.totalRolls);
	$effect(() => {
		const total = gacha.state.totalRolls;
		if (total === rolled) return;
		rolled = total;
		void store.load();
	});
	/** A dog of the farm that the card record lacks was pulled on another device. */
	const stranger = $derived(
		!!farm &&
			[...farm.dogs, ...farm.guards, farm.sniffer].some(
				(key) => key && parseKey(key) && held(gacha.state, farm, key) < 1
			)
	);
	let doubted: FarmState | null = null;
	$effect(() => {
		if (!stranger || farm === doubted) return;
		doubted = farm;
		void gacha.load();
	});

	/** The loudspeaker of the group, for the red dot. */
	const listen = () => void store.loadGroup().catch(() => {});
	const settled = $derived(!!farm);
	$effect(() => {
		if (settled) untrack(listen);
	});

	const STALE_MS = 60_000;
	let left = 0;
	async function wake() {
		if (document.hidden) {
			left = Date.now();
			return;
		}
		const gone = left ? Date.now() - left : 0;
		if (gone <= STALE_MS) return;
		left = 0;
		void gacha.load();
		if (farm) listen();
		await store.load();
		if (gone > HOUR_MS) away = true;
	}
	const locked = (from?: number) => !!farm && !!from && farm.level < from;
</script>

<svelte:document onvisibilitychange={wake} />

<section class="panel farm-panel" aria-label="Khu trại">
	{#if !store.ready}
		<div class="farm-closed" class:known={store.known && !store.error}>
			{#if store.error}
				<h2>Cổng trại đang kẹt</h2>
				<p role="alert">{store.error} Điểm danh, quay thẻ và bộ sưu tập bên dưới vẫn dùng bình thường.</p>
				<Button onclick={() => void store.load()}><RefreshCw /> Thử lại</Button>
			{:else}
				<p role="status">Đang gọi đàn chó dậy…</p>
			{/if}
		</div>
	{:else if !farm}
		<div class="farm-first">
			<div class="farm-stage">
				<FarmScene
					level={1}
					era={null}
					wall={null}
					dogs={[]}
					guards={[]}
					boxes={0}
					glitter={false}
					onpick={() => {}}
					{calm}
				/>
			</div>
			<div>
				<h2>Tặng bạn một cái chòi rách</h2>
				<p>
					Mái hơi dột, cổng hơi lệch, nhưng là của bạn. Đàn chó sẽ ở đây kiếm xương cả khi bạn tắt trang, còn
					bạn thì nâng nó lên thành cung điện, đủ 67 cấp.
				</p>
				<p>
					{#if heldKeys(gacha.state, { cards: {} }, 'dog').length}
						Chó bạn đã quay được sẽ tự dọn vào ở.
					{:else}
						Chưa có con nào cũng không sao: điểm danh, quay thẻ, chó tự tìm tới.
					{/if}
				</p>
				<Button
					disabled={store.busy}
					onclick={() => attempt(store.post('visit'), 'Chòi là của bạn. Chúc nuôi mát tay.')}
				>
					{store.busy ? 'Đang dọn vào…' : 'Nhận chòi'}
				</Button>
			</div>
		</div>
	{:else}
		<div class="farm-layout">
			<header class="farm-head">
				<div class="farm-title">
					<h2>{level.eraName}</h2>
					<span class="gacha-pill active">Cấp {farm.level}</span>
					{#if farm.trophies}<span class="gacha-pill">{farm.trophies} Sao</span>{/if}
				</div>
				<button
					type="button"
					class="farm-wallet"
					aria-label={`Bạn có ${farm.bones.toLocaleString('vi-VN')} xương. Bấm để xem số ${fullWallet ? 'gọn' : 'đầy đủ'}`}
					onclick={() => (fullWallet = !fullWallet)}
				>
					<Bones n={Math.round(wallet.current)} full={fullWallet} />
					{#if gain}{#key gain}<span class="farm-pop" aria-hidden="true">
								<Bones n={gain.bones} signed />
							</span>{/key}{/if}
				</button>
				<div class="farm-collect">
					<Button disabled={store.busy || waiting < 1} onclick={collect}>
						Thu <Bones n={waiting} />
					</Button>
					{#if waiting > space}
						<small class="farm-warning">
							{#if space}Ví chỉ còn chỗ cho <Bones n={space} />, thu bây giờ là rơi mất
								<Bones n={waiting - space} />. Tiêu bớt rồi hãy thu.
							{:else}Ví đầy rồi, thu bây giờ là rơi hết. Tiêu bớt rồi hãy thu.{/if}
						</small>
					{/if}
					{#if isShort(waiting)}<small>Trong kho có <Bones n={waiting} full /></small>{/if}
					<small>
						{#if hoursLeft === null}Chưa có con nào ra trại
						{:else if hoursLeft === 0}<b>Kho đầy rồi, thu đi thôi</b>
						{:else}<Bones n={rate} />/ngày, đầy sau {timeLeft(hoursLeft)}{/if}
					</small>
				</div>
			</header>

			<div class="farm-stage">
				<FarmScene
					level={farm.level}
					era={farm.era}
					wall={farm.wall}
					dogs={scene}
					guards={farm.guards}
					{boxes}
					glitter={farm.glitterUntil > store.clock}
					onpick={(key) => (picked = key)}
					{calm}
				/>
				<button
					type="button"
					class="farm-calm"
					aria-pressed={calm}
					aria-label="Cho đàn chó đứng yên"
					title={calm ? 'Cho đàn chó chạy tiếp' : 'Cho đàn chó đứng yên'}
					onclick={() => {
						calm = !calm;
						remember(CALM, calm ? '1' : '0');
					}}
				>
					{#if calm}<Play size={16} aria-hidden="true" />{:else}<Pause size={16} aria-hidden="true" />{/if}
				</button>
			</div>

			<div class="farm-body">
				{#if picked}
					{@const key = picked}
					<div class="farm-banner" role="status">
						<p>
							<strong>{dogName(farm, key)}</strong>
							{#if farm.guards.includes(key)}đang canh cổng, mặt rất nghiêm.
							{:else if farm.dogs.includes(key)}kiếm <Bones n={dogIncome(farm, key)} />/ngày.
							{:else}không còn ở ngoài trại.{/if}
						</p>
						<div>
							<Button variant="ghost" onclick={() => (picked = null)}>Thôi</Button>
							<Button
								variant="outline"
								onclick={() => {
									sheet = key;
									tab = 'dogs';
									picked = null;
								}}
							>
								Quản lý
							</Button>
						</div>
					</div>
				{/if}
				{#if news.length || (longAway && (waiting > 0 || boxes > 0))}
					<AwayReport
						entries={news}
						{away}
						{waiting}
						{boxes}
						name={nameOf}
						{canRevenge}
						onRevenge={() => openTab('village')}
						onDiary={goDiary}
						onClose={() => {
							store.clearNews();
							away = false;
						}}
					/>
				{/if}
				{#if ask.length}
					{@const key = ask[0]}
					<div class="farm-banner warm">
						<p>
							<strong>Thả {dogName(farm, key)} ra trại chứ?</strong>
							Nó kiếm <Bones n={dogIncome(farm, key)} />/ngày, nhưng bị trộm là mất thật.
							{#if ask.length > 1}Còn {ask.length - 1} con quý nữa đang chờ hỏi.{/if}
						</p>
						<div>
							<Button variant="outline" disabled={store.busy} onclick={() => answer(key, false)}>
								Giữ trong nhà
							</Button>
							<Button disabled={store.busy} onclick={() => answer(key, true)}>Thả ra</Button>
						</div>
					</div>
				{/if}
				{#if tip}
					<div class="farm-banner">
						<p>
							{#if tip.out}Đổi {dogName(farm, tip.out)} lấy {dogName(farm, tip.in)}:
							{:else}Trại còn chỗ, thả {dogName(farm, tip.in)} ra:{/if}
							<Bones n={tip.gain} signed />/ngày
						</p>
						<div>
							<Button
								variant="outline"
								disabled={store.busy}
								onclick={() => {
									// Its sheet asks first, because this dog is worth stealing.
									if (isValuable(farm, tip.in) && !farm.allowed.includes(tip.in)) {
										sheet = tip.in;
										tab = 'dogs';
									} else takeTip();
								}}
							>
								{tip.out ? 'Đổi' : 'Thả ra'}
							</Button>
						</div>
					</div>
				{/if}

				{#if effects.length || farm.traps.length || farm.drunkGate}
					<ul class="farm-effects" aria-label="Đang có tác dụng">
						{#each effects as { id, text, until } (id)}
							<li>{text} <small>còn {timeLeft(until - store.clock)}</small></li>
						{/each}
						{#if farm.traps.length}<li>{farm.traps.length} bẫy ở cổng</li>{/if}
						{#if farm.drunkGate}<li>Mâm cầy tơ chờ khách</li>{/if}
					</ul>
				{/if}

				<Upgrade {store} {farm} {attempt} />

				{#if rewards > 0}
					<div class="farm-banner">
						<p>
							<Trophy size={16} aria-hidden="true" />
							{claimsLeft && walletFull
								? 'Có thưởng thành tựu chờ nhận, nhưng ví đầy rồi. Tiêu bớt xương đã nhé.'
								: claimsLeft
									? `Có thưởng thành tựu chờ nhận, hôm nay nhận được ${Math.min(rewards, claimsLeft)} cấp.`
									: `Hôm nay nhận đủ ${BADGES_PER_DAY} cấp thành tựu rồi, mai nhận tiếp.`}
						</p>
						{#if claimsLeft && !walletFull}
							<div>
								<Button variant="outline" disabled={store.busy} onclick={claim}>
									{store.doing === 'claim' ? 'Đang đếm…' : 'Nhận thưởng'}
								</Button>
							</div>
						{/if}
					</div>
				{/if}
			</div>
			<div class="farm-tabs" role="group" aria-label="Việc ở trại">
				{#each TABS as { id, name, icon: Icon, from } (id)}
					<button
						type="button"
						aria-expanded={tab === id}
						aria-controls="farm-room"
						class:locked={locked(from)}
						onclick={() => (tab = tab === id ? null : id)}
					>
						<span class="farm-tab-icon">
							<Icon size={22} aria-hidden="true" />
							{#if locked(from)}<i class="farm-lock"><Lock size={12} aria-hidden="true" /></i>
							{:else if id === 'bag' && boxes}<b aria-hidden="true">{boxes}</b>
							{:else if (id === 'diary' && unread) || (id === 'village' && farm.revenge)}<i class="farm-dot"
								></i>{/if}
						</span>
						{name}
						{#if locked(from)}<span class="sr-only">, mở từ cấp {from}</span>
						{:else if id === 'bag' && boxes}<span class="sr-only">, {boxes} thùng chờ mở</span>
						{:else if id === 'diary' && unread}<span class="sr-only">, có tin mới</span>
						{:else if id === 'village' && farm.revenge}<span class="sr-only">, có thù chưa trả</span>{/if}
					</button>
				{/each}
			</div>
		</div>
		<div
			id="farm-room"
			class="farm-room"
			role="region"
			aria-label={current?.name ?? 'Việc ở trại'}
			tabindex="-1"
			bind:this={body}
			hidden={!tab}
		>
			{#if current && locked(current.from)}
				<div class="farm-empty">
					<Lock size={28} aria-hidden="true" />
					<p>{current.name} mở từ cấp {current.from}. Trại đang cấp {farm.level}, cố lên chút nữa.</p>
				</div>
			{:else if tab === 'dogs'}
				<Kennel {store} {farm} collection={gacha.state} {attempt} bind:selected={sheet} />
			{:else if tab === 'bag'}<Bag {store} {farm} collection={gacha.state} {attempt} />
			{:else if tab === 'shop'}<Shop {store} {farm} {attempt} />
			{:else if tab === 'kitchen'}<Kitchen {store} {farm} collection={gacha.state} {actor} {attempt} />
			{:else if tab === 'style'}<Wardrobe {store} {farm} collection={gacha.state} {attempt} />
			{:else if tab === 'diary'}
				<Diary
					{store}
					{farm}
					name={nameOf}
					{actor}
					{seen}
					{onSeen}
					{canRevenge}
					onRevenge={() => openTab('village')}
				/>
			{:else if tab}
				{#await ROOMS[tab]()}
					<p class="farm-empty" role="status">Đang mở cửa…</p>
				{:then { default: Room }}
					<Room {store} {gacha} {members} {actor} />
				{:catch}
					<p class="farm-empty" role="alert">Cửa bị kẹt. Vui lòng tải lại trang rồi thử lại.</p>
				{/await}
			{/if}
		</div>
	{/if}
</section>

<p class="sr-only" role="status">{collected}</p>
<div class="farm-notice-area" role="status">
	{#if notice}<p class="farm-notice" class:bad={notice.bad}>{notice.text}</p>{/if}
</div>
