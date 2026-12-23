<script lang="ts">
	import '$lib/styles/views/farm.css';
	import '$lib/styles/views/farm-world.css';
	import '$lib/styles/views/farm-rooms.css';
	import { onDestroy, tick, untrack, type Component } from 'svelte';
	import { Tween, prefersReducedMotion } from 'svelte/motion';
	import {
		ArrowLeftRight,
		Backpack,
		Bone,
		CalendarCheck,
		Dices,
		Eye,
		EyeOff,
		Flame,
		FlaskConical,
		Library,
		Lock,
		MailOpen,
		Map as MapIcon,
		PawPrint,
		Pause,
		Play,
		ScrollText,
		Shield,
		Shirt,
		Soup,
		Sparkles,
		Store,
		Trophy,
		Users,
		X
	} from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { farmCheat } from '$lib/client/farm-cheat.svelte';
	import { isTestEnv, preferences } from '$lib/client/preferences.svelte';
	import { Button } from '$lib/components/ui/button';
	import { memberBadges } from '$lib/domain/achievements';
	import { cardStats } from '$lib/domain/card-stats';
	import { isChristmas } from '$lib/domain/christmas';
	import { boxesReady } from '$lib/domain/farm/boxes';
	import { held, heldKeys, parseKey, shownCollection } from '$lib/domain/farm/cards';
	import { BADGES_PER_DAY, BADGE_BONES, HOUR_MS, UNLOCK } from '$lib/domain/farm/config';
	import { dogIncome, farmRate, ready, settle } from '$lib/domain/farm/income';
	import { bestLayout, isValuable, suggestion } from '$lib/domain/farm/layout';
	import { LEVELS, shortBones, slotsAt, storageHours, walletCap } from '$lib/domain/farm/levels';
	import type { BoxKind, CardKey, FarmState, LogEntry, LogTab } from '$lib/domain/farm/types';
	import { isColored } from '$lib/domain/gacha';
	import { localDate } from '$lib/domain/ledger';
	import type { AppState, Member } from '$lib/domain/types';
	import AwayReport from './AwayReport.svelte';
	import Bones from './Bones.svelte';
	import CheckInPanel from '../gacha/CheckInPanel.svelte';
	import CollectionPanel from '../gacha/CollectionPanel.svelte';
	import RollPanel from '../gacha/RollPanel.svelte';
	import DogFocus from './DogFocus.svelte';
	import Island from './Island.svelte';
	import ItemArt from './ItemArt.svelte';
	import LevelUp from './LevelUp.svelte';
	import Kennel from './Kennel.svelte';
	import Room from './Room.svelte';
	import { ISLAND_GUARDS, LOOK, islandDogs, lookAt } from './island';
	import { BOX_NAMES, dogName, happened, knownCards, percent, timeLeft, type Attempt } from './words';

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

	type RoomId =
		| 'dogs'
		| 'bag'
		| 'kitchen'
		| 'shop'
		| 'diary'
		| 'forge'
		| 'village'
		| 'style'
		| 'roll'
		| 'market'
		| 'checkin'
		| 'album'
		| 'trophies'
		| 'road'
		| 'cheat';
	type RoomInfo = {
		name: string;
		icon: typeof PawPrint;
		kind: 'sheet' | 'scene' | 'book';
		/** The level that opens it. */
		from?: number;
	};
	const ROOMS: Record<RoomId, RoomInfo> = {
		dogs: { name: 'Đàn chó', icon: PawPrint, kind: 'sheet' },
		bag: { name: 'Kho đồ', icon: Backpack, kind: 'sheet' },
		kitchen: { name: 'Bếp', icon: Soup, kind: 'sheet' },
		shop: { name: 'Tiệm tạp hóa', icon: Store, kind: 'sheet', from: UNLOCK.shop },
		diary: { name: 'Nhật ký', icon: ScrollText, kind: 'sheet' },
		forge: { name: 'Lò đập phôi', icon: Flame, kind: 'book', from: UNLOCK.forge },
		village: { name: 'Hàng xóm', icon: Users, kind: 'book', from: UNLOCK.raid },
		style: { name: 'Làm đẹp', icon: Shirt, kind: 'book' },
		roll: { name: 'Quay thẻ', icon: Dices, kind: 'scene' },
		market: { name: 'Trao đổi thẻ', icon: ArrowLeftRight, kind: 'book', from: UNLOCK.trade },
		checkin: { name: 'Điểm danh', icon: CalendarCheck, kind: 'book' },
		album: { name: 'Bộ sưu tập', icon: Library, kind: 'book' },
		trophies: { name: 'Thành tựu', icon: Trophy, kind: 'book' },
		road: { name: 'Đường lên cấp 67', icon: MapIcon, kind: 'book' },
		cheat: { name: 'Cheat mode', icon: FlaskConical, kind: 'sheet' }
	};
	/** Round buttons, paper strips with a sticker, and what a member does every day. */
	const ROUND = ['dogs', 'bag', 'kitchen', 'village', 'style'] as const;
	const STRIPS = [
		{ id: 'forge', art: 'core', note: 'Cộng cấp cho chó' },
		{ id: 'shop', art: 'feed', note: 'Hàng mới mỗi ngày' },
		{ id: 'market', art: 'flyer', note: 'Đổi với người trong nhóm' }
	] as const;
	const DAILY = ['checkin', 'roll', 'album', 'trophies', 'diary'] as const;
	/** Shorter names where there is little room. */
	const SHORT: Partial<Record<RoomId, string>> = {
		forge: 'Lò',
		shop: 'Tiệm',
		market: 'Trao đổi',
		village: 'Xóm'
	};
	/** Fetched when they are first opened. */
	const LAZY = {
		bag: () => import('./Bag.svelte'),
		kitchen: () => import('./Kitchen.svelte'),
		shop: () => import('./Shop.svelte'),
		diary: () => import('./Diary.svelte'),
		forge: () => import('./Forge.svelte'),
		village: () => import('./Village.svelte'),
		style: () => import('./Wardrobe.svelte'),
		market: () => import('./Market.svelte'),
		trophies: () => import('./Trophies.svelte'),
		road: () => import('./Road.svelte'),
		cheat: () => import('./Cheat.svelte')
	};

	const loadSimulator = isTestEnv ? () => import('../gacha/PullSimulator.svelte') : null;
	let lab = $state(false);

	let tab = $state<RoomId | null>(null);
	let picked = $state.raw<CardKey | null>(null);
	let sheet = $state.raw<CardKey | null>(null);
	let fullWallet = $state(false);
	let away = $state(true);
	let notice = $state.raw<{ text: string; bad: boolean } | null>(null);
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;
	let gain = $state.raw<{ bones: number } | null>(null);
	/** Every button is put away to look at the farm. */
	let bare = $state(false);
	/** The slip with what waits for an answer. */
	let slip = $state(false);
	let world = $state<HTMLElement>();
	let screen = $state({ width: 0, height: 0 });
	onDestroy(() => clearTimeout(noticeTimer));

	const farm = $derived(store.farm);
	const level = $derived(farm ? (LEVELS[farm.level - 1] ?? LEVELS[LEVELS.length - 1]) : LEVELS[0]);
	const current = $derived(tab ? ROOMS[tab] : null);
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

	function openRoom(id: RoomId) {
		tab = id;
		bare = false;
		picked = null;
	}
	/** Back on the island, on the button the room was opened with. */
	async function closeRoom() {
		const id = tab;
		tab = null;
		sheet = null;
		await tick();
		const opener = world?.querySelector<HTMLElement>(`[data-open="${id}"]`);
		(opener ?? world)?.focus({ preventScroll: true });
	}
	function onkeydown(event: KeyboardEvent) {
		if (
			event.key !== 'Escape' ||
			event.defaultPrevented ||
			document.querySelector('[role="dialog"][data-state="open"]')
		)
			return;
		if (tab) void closeRoom();
		else if (picked) picked = null;
		else bare = false;
	}

	/* The dogs on the island, in the order the arrows of the close view go through them. */
	const visible = $derived(farm ? [...farm.dogs, ...farm.guards] : []);
	const focus = $derived(picked && visible.includes(picked) ? picked : null);
	function turn(step: 1 | -1) {
		if (focus) picked = visible[(visible.indexOf(focus) + step + visible.length) % visible.length];
	}
	const view = $derived.by(() => {
		if (tab && tab in LOOK) return LOOK[tab as keyof typeof LOOK];
		if (!farm || !focus || tab) return null;
		const at = farm.dogs.indexOf(focus);
		return lookAt(at >= 0 ? islandDogs(farm.dogs)[at] : ISLAND_GUARDS[farm.guards.indexOf(focus)]);
	});
	/** The middle of what a sheet leaves free: beside it, or above it on a phone. */
	const narrow = $derived(screen.width < 768);
	const aim = $derived(
		tab
			? narrow
				? { x: 0.5, y: Math.max(0.12, 1 - (600 + 90) / Math.max(700, screen.height)) }
				: { x: Math.max(0.2, (screen.width - 560) / 2 / Math.max(1, screen.width)), y: 0.55 }
			: { x: 0.5, y: 0.5 }
	);
	const slots = $derived(farm ? slotsAt(farm.level) : 0);
	const free = $derived(farm ? Math.max(0, slots - farm.dogs.length) : 0);
	const capacity = $derived(farm ? (rate * storageHours(farm.level, farm.clockUntil > store.clock)) / 24 : 0);
	const filled = $derived(capacity ? Math.min(1, waiting / capacity) : 0);
	/** The dog that earns most lends its face to the member. */
	const face = $derived.by(() => {
		const best = [...scene].sort((a, b) => b.income - a.income)[0];
		const printing = best && parseKey(best.key);
		return printing ? `/gacha/${printing.card.id}${isColored(printing.finish) ? '-color' : ''}.webp` : null;
	});
	const waits = $derived(
		Number(news.length > 0 || (longAway && (waiting > 0 || boxes > 0))) +
			Number(ask.length > 0) +
			Number(!!tip)
	);
	// News and a question open the slip by themselves; a tip only waits under its button.
	let answered = 0;
	$effect(() => {
		const urgent = waits - Number(!!tip);
		if (urgent > answered) slip = true;
		answered = urgent;
	});
	const moveIn = () => attempt(store.post('visit'), 'Chòi là của bạn. Chúc nuôi mát tay.');
	const upgrade = () => {
		const next = farm && LEVELS[farm.level];
		if (next)
			void attempt(
				store.post('upgrade', { level: next.level }),
				`Trại lên cấp ${next.level}, có thêm ${next.prop}!${next.unlock ? ` Mở khóa: ${next.unlock}.` : ''}`
			);
	};
	/** Everything the rooms that are fetched late may ask for; each takes what it knows. */
	const inside = $derived({
		store,
		farm,
		gacha,
		collection: gacha.state,
		members,
		actor,
		attempt,
		name: nameOf,
		seen,
		onSeen,
		canRevenge,
		onRevenge: () => openRoom('village'),
		badges,
		rewards,
		claimsLeft,
		walletFull,
		onclaim: () => void claim(),
		onupgrade: upgrade,
		onaway: () => (away = true),
		onreset: () => (tab = null)
	});

	const goDiary = () => {
		store.clearNews();
		away = false;
		openRoom('diary');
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
<svelte:window {onkeydown} bind:innerWidth={screen.width} bind:innerHeight={screen.height} />

{#snippet mark(id: RoomId)}
	{#if locked(ROOMS[id].from)}<i class="farm-lock"><Lock size={12} aria-hidden="true" /></i>
		<span class="sr-only">, mở từ cấp {ROOMS[id].from}</span>
	{:else if id === 'bag' && boxes}<b class="farm-count" aria-hidden="true">{boxes}</b>
		<span class="sr-only">, {boxes} thùng chờ mở</span>
	{:else if id === 'diary' && unread}<i class="farm-dot"></i><span class="sr-only">, có tin mới</span>
	{:else if id === 'village' && farm?.revenge}<i class="farm-dot"></i><span class="sr-only">
			, có thù chưa trả
		</span>
	{:else if id === 'roll' && isChristmas(gacha.today)}<b class="farm-count" aria-hidden="true">x2</b>
		<span class="sr-only">, thẻ Giáng sinh dễ ra gấp đôi</span>
	{:else if id === 'checkin' && gacha.due}<i class="farm-dot"></i><span class="sr-only">
			, chưa điểm danh
		</span>
	{:else if id === 'trophies' && rewards > 0 && claimsLeft}<i class="farm-dot"></i><span class="sr-only">
			, có thưởng chờ nhận
		</span>{/if}
{/snippet}

{#if !farm}
	<section class="farm-panel farm-world" aria-label="Khu trại">
		<Island
			level={1}
			era={null}
			wall={null}
			dogs={[]}
			guards={[]}
			boxes={0}
			ready={false}
			glitter={false}
			{calm}
			view={narrow ? { ...LOOK.shop, zoom: 1 } : null}
			aim={{ x: 0.5, y: 0.3 }}
			onpick={() => {}}
			onboxes={() => {}}
			oncollect={() => {}}
		/>
		<a class="hud-round first-leave" href="/overview" aria-label="Rời trại">
			<X size={26} aria-hidden="true" />
		</a>
		<div class="farm-first">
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
			<div class="first-actions">
				<Button disabled={store.busy} onclick={moveIn}>
					{store.busy ? 'Đang dọn vào…' : 'Nhận chòi'}
				</Button>
				{#if preferences.testView}
					<Button
						variant="outline"
						disabled={store.busy}
						onclick={async () => {
							if (await moveIn()) openRoom('cheat');
						}}
					>
						<FlaskConical aria-hidden="true" /> Nhận chòi và mở cheat mode
					</Button>
				{/if}
			</div>
		</div>
	</section>
{:else}
	<section
		class="farm-panel farm-world"
		class:night={farm.wall === 'dem-hoa-dang'}
		aria-label="Khu trại"
		tabindex="-1"
		bind:this={world}
	>
		<Island
			level={farm.level}
			era={farm.era}
			wall={farm.wall}
			dogs={scene}
			guards={farm.guards}
			{boxes}
			ready={waiting >= 1}
			glitter={farm.glitterUntil > store.clock}
			{calm}
			{view}
			{aim}
			dim={!!focus || current?.kind === 'book'}
			onpick={(key) => {
				if (tab) sheet = key;
				else picked = key;
			}}
			onboxes={() => openRoom('bag')}
			oncollect={collect}
		/>

		{#if !bare && (!current || current.kind === 'sheet')}
			<header class="farm-plate" class:beside={!!tab}>
				<span class="plate-face" aria-hidden="true">
					{#if face}<img src={face} alt="" width="360" height="480" />{:else}<PawPrint size={36} />{/if}
				</span>
				<div class="farm-title">
					<div>
						<h2>Trại của {names.get(actor) ?? 'bạn'}</h2>
						<span class="plate-level">Cấp {farm.level}</span>
					</div>
					<div class="plate-road" aria-hidden="true"><i style:--done={farm.level / 67}></i></div>
					<div>
						<span class="plate-era">
							{level.eraName}{#if farm.trophies}, {farm.trophies} Sao{/if}
						</span>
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
					</div>
				</div>
				{#if !tab}
					<a class="plate-leave" href="/overview" aria-label="Rời trại"><X size={26} aria-hidden="true" /></a>
				{/if}
			</header>
		{/if}

		{#if !tab}
			<div class="hud-tools">
				{#if !bare}
					<button
						type="button"
						class="hud-round"
						aria-pressed={!!focus}
						aria-label="Xem gần đàn chó"
						title={focus ? 'Về toàn cảnh' : 'Xem gần đàn chó'}
						disabled={!visible.length}
						onclick={() => (picked = focus ? null : visible[0])}
					>
						<ArrowLeftRight size={20} aria-hidden="true" />
					</button>
				{/if}
				<button
					type="button"
					class="hud-round"
					aria-pressed={bare}
					aria-label="Ẩn các nút"
					title={bare ? 'Hiện các nút' : 'Ẩn các nút'}
					onclick={() => (bare = !bare)}
				>
					{#if bare}<Eye size={20} aria-hidden="true" />{:else}<EyeOff size={20} aria-hidden="true" />{/if}
				</button>
				{#if !bare}
					<button
						type="button"
						class="hud-round"
						aria-pressed={calm}
						aria-label="Cho đàn chó đứng yên"
						title={calm ? 'Cho đàn chó chạy tiếp' : 'Cho đàn chó đứng yên'}
						onclick={() => {
							calm = !calm;
							remember(CALM, calm ? '1' : '0');
						}}
					>
						{#if calm}<Play size={18} aria-hidden="true" />{:else}<Pause size={18} aria-hidden="true" />{/if}
					</button>
					{#if preferences.testView}
						<button
							type="button"
							class="hud-round"
							data-open="cheat"
							aria-pressed={!!farmCheat.luck}
							aria-label="Cheat mode"
							title="Cheat mode"
							onclick={() => openRoom('cheat')}
						>
							<FlaskConical size={20} aria-hidden="true" />
						</button>
					{/if}
				{/if}
			</div>
		{/if}

		{#if focus && !tab}
			<DogFocus
				{farm}
				dog={focus}
				{bare}
				lively={!calm}
				onturn={turn}
				onforge={() => openRoom('forge')}
				onstyle={() => openRoom('style')}
				onmanage={() => {
					sheet = focus;
					openRoom('dogs');
				}}
				onclose={() => (picked = null)}
			/>
		{/if}

		{#if !tab && !bare}
			<nav class="farm-daily" aria-label="Việc hằng ngày">
				{#each DAILY as id (id)}
					{@const { name, icon: Icon } = ROOMS[id]}
					<button type="button" data-open={id} onclick={() => openRoom(id)}>
						<Icon size={24} aria-hidden="true" /><span>{name}</span>{@render mark(id)}
					</button>
				{/each}
				<a href="/overview" aria-label="Rời trại"><X size={30} aria-hidden="true" /></a>
			</nav>

			<nav class="farm-round" aria-label="Việc ở trại">
				{#each ROUND as id (id)}
					{@const { name, icon: Icon, from } = ROOMS[id]}
					<button type="button" data-open={id} class:locked={locked(from)} onclick={() => openRoom(id)}>
						<span class="round-face"><Icon size={30} aria-hidden="true" /></span>
						<span class="round-name">
							{#if SHORT[id]}<span class="long">{name}</span><span class="short">
									{SHORT[id]}
								</span>{:else}{name}{/if}
						</span>{@render mark(id)}
					</button>
				{/each}
			</nav>

			<div class="farm-dial">
				{#if waiting > space}
					<p class="farm-warning">
						{#if space}Ví chỉ còn chỗ cho <Bones n={space} />, thu bây giờ là rơi mất
							<Bones n={waiting - space} />.
						{:else}Ví đầy rồi, thu bây giờ là rơi hết. Tiêu bớt rồi hãy thu.{/if}
					</p>
				{/if}
				<button
					type="button"
					class="dial"
					disabled={store.busy || waiting < 1}
					aria-label={`Thu ${waiting.toLocaleString('vi-VN')} xương, kho đầy ${Math.round(filled * 100)}%`}
					style:--done={filled}
					onclick={collect}
				>
					<svg viewBox="0 0 120 120" aria-hidden="true">
						<circle cx="60" cy="60" r="53" />
						<circle cx="60" cy="60" r="53" pathLength="100" />
					</svg>
					<span aria-hidden="true">
						<Bone size={26} />
						<strong>Thu</strong>
						<b>{shortBones(waiting)}</b>
					</span>
				</button>
				<small>
					{#if hoursLeft === null}Chưa có con nào ra trại
					{:else if hoursLeft === 0}<b>Kho đầy rồi, thu đi thôi</b>
					{:else}Đầy sau {timeLeft(hoursLeft)}{/if}
				</small>
			</div>

			<div class="hud-level">
				<LevelUp
					{farm}
					busy={store.busy}
					onroad={() => openRoom('road')}
					onupgrade={upgrade}
					onstars={() => openRoom('style')}
				/>
			</div>

			{#if !focus}
				<div class="farm-strips" role="group" aria-label="Cửa hàng và lò">
					{#each STRIPS as { id, art, note } (id)}
						<button
							type="button"
							data-open={id}
							class:locked={locked(ROOMS[id].from)}
							onclick={() => openRoom(id)}
						>
							<span class="strip-art"><ItemArt id={art} size={88} /></span>
							<strong>
								<span class="long">{ROOMS[id].name}</span><span class="short">{SHORT[id]}</span>
							</strong>
							<small>{note}</small>{@render mark(id)}
						</button>
					{/each}
					<button type="button" class="phone-only" data-open="style" onclick={() => openRoom('style')}>
						<span class="strip-art"><ItemArt id="paint" size={88} /></span>
						<strong>Làm đẹp</strong>
					</button>
				</div>

				<section class="farm-state" aria-label="Tình hình trại">
					<p class="state-rate">
						<strong>{shortBones(rate)}</strong> <small>xương/ngày</small>
					</p>
					<ul class="farm-effects">
						<li>
							<PawPrint size={16} aria-hidden="true" /><b>{farm.dogs.length}/{slots}</b><small>
								đang kiếm
							</small>
						</li>
						{#if farm.guards.length}<li>
								<Shield size={16} aria-hidden="true" /><b>{farm.guards.length}</b><small>canh cổng</small>
							</li>{/if}
						{#if farm.traps.length}<li>
								<ItemArt id="banana" size={20} /><b>{farm.traps.length}</b><small>bẫy ở cổng</small>
							</li>{/if}
						{#if farm.drunkGate}<li>
								<Soup size={16} aria-hidden="true" /><small>Mâm cầy tơ chờ khách</small>
							</li>{/if}
						{#each effects as { id, text, until } (id)}
							<li>
								<Sparkles size={16} aria-hidden="true" /><b class="words">{text}</b>
								<small>còn {timeLeft(until - store.clock)}</small>
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if !focus}
				<div class="farm-slip">
					{#if waits}
						<button
							type="button"
							class="slip-pill"
							aria-expanded={slip}
							aria-controls="farm-slip"
							onclick={() => (slip = !slip)}
						>
							<span><MailOpen size={17} aria-hidden="true" /></span>{waits} chuyện chờ bạn
						</button>
					{:else if free}
						<button type="button" class="slip-pill" onclick={() => openRoom('dogs')}>
							<span><PawPrint size={17} aria-hidden="true" /></span>Còn trống {free} chỗ
						</button>
					{/if}
					{#if waits && slip}
						<div id="farm-slip" class="slip-paper">
							{#if news.length || (longAway && (waiting > 0 || boxes > 0))}
								<AwayReport
									entries={news}
									{away}
									{waiting}
									{boxes}
									name={nameOf}
									{canRevenge}
									onRevenge={() => openRoom('village')}
									onDiary={goDiary}
									onClose={() => {
										store.clearNews();
										away = false;
									}}
								/>
							{/if}
							{#if ask.length}
								{@const key = ask[0]}
								<div class="farm-banner">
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
													openRoom('dogs');
												} else takeTip();
											}}
										>
											{tip.out ? 'Đổi' : 'Thả ra'}
										</Button>
									</div>
								</div>
							{/if}
						</div>
					{/if}
				</div>
			{/if}
		{/if}

		{#if tab && current}
			{#key tab}
				<Room
					id={tab}
					kind={locked(current.from) ? 'book' : current.kind}
					title={current.name}
					note={tab === 'road' ? 'Mỗi cấp trại có thêm một món, và cả đàn kiếm thêm 4%.' : ''}
					icon={current.icon}
					bones={farm.bones}
					onclose={closeRoom}
				>
					{#if locked(current.from)}
						<div class="farm-empty">
							<Lock size={28} aria-hidden="true" />
							<p>{current.name} mở từ cấp {current.from}. Trại đang cấp {farm.level}, cố lên chút nữa.</p>
						</div>
					{:else if tab === 'dogs'}
						<Kennel {store} {farm} collection={gacha.state} {attempt} bind:selected={sheet} />
					{:else if tab === 'checkin'}<CheckInPanel store={gacha} />
					{:else if tab === 'roll'}
						<RollPanel store={gacha} oncheckin={() => openRoom('checkin')} />
						{#if loadSimulator && preferences.testView}
							<details class="roll-lab" bind:open={lab}>
								<summary>Thử nghiệm: giả lập quay thẻ</summary>
								{#if lab}
									{#await loadSimulator() then { default: PullSimulator }}<PullSimulator />{/await}
								{/if}
							</details>
						{/if}
					{:else if tab === 'album'}<CollectionPanel
							collection={shownCollection(gacha.state, farm)}
							today={gacha.today}
						/>
					{:else}
						{#await LAZY[tab]()}
							<p class="farm-empty" role="status">Đang mở cửa…</p>
						{:then { default: Inside }}
							{@const Any = Inside as unknown as Component<Record<string, unknown>>}
							<Any {...inside} />
						{:catch}
							<p class="farm-empty" role="alert">Cửa bị kẹt. Vui lòng tải lại trang rồi thử lại.</p>
						{/await}
					{/if}
				</Room>
			{/key}
		{/if}
	</section>
{/if}

<p class="sr-only" role="status">{collected}</p>
<div class="farm-notice-area" role="status">
	{#if notice}<p class="farm-notice" class:bad={notice.bad}>{notice.text}</p>{/if}
</div>
