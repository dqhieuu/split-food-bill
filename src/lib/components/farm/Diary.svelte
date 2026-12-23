<script lang="ts">
	import { onDestroy, onMount, untrack, type ComponentProps } from 'svelte';
	import { Megaphone, Play, RefreshCw, Swords } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import { Button } from '$lib/components/ui/button';
	import { parseKey } from '$lib/domain/farm/cards';
	import { sentence, weekly } from '$lib/domain/farm/log';
	import type { FarmState, LogEntry, LogTab } from '$lib/domain/farm/types';
	import { dateLabel, localDate } from '$lib/domain/ledger';
	import { ITEMS } from '$lib/domain/farm/items';
	import Bones from './Bones.svelte';
	import ItemArt from './ItemArt.svelte';
	import type RaidPlay from './RaidPlay.svelte';
	import type SmashPlay from './SmashPlay.svelte';
	import { cardName, clockTime, happened } from './words';

	let {
		store,
		farm,
		actor,
		name,
		seen,
		onSeen,
		canRevenge,
		onRevenge
	}: {
		store: FarmStore;
		farm: FarmState;
		actor: string;
		name: (uid: string) => string;
		/** Time of the newest line read, for each tab. */
		seen: Partial<Record<LogTab, number>>;
		onSeen: (tab: LogTab, at: number) => void;
		canRevenge: (entry: LogEntry) => boolean;
		onRevenge: () => void;
	} = $props();

	type Filter = { id: string; name: string; types: string[] };
	const TABS: { id: LogTab; name: string; empty: string; filters: Filter[] }[] = [
		{
			id: 'farm',
			name: 'Trại của tôi',
			empty: 'Chưa có gì xảy ra. Đàn chó đang bàn bạc.',
			filters: [
				{ id: 'event', name: 'Chuyện nhảm', types: ['event', 'letter'] },
				{ id: 'bones', name: 'Xương', types: ['collect', 'sell', 'badge', 'upgrade', 'temple', 'trophy'] },
				{ id: 'items', name: 'Đồ đạc', types: ['box', 'box-lost', 'use', 'merge', 'buy'] },
				{ id: 'team', name: 'Đàn chó', types: ['auto-in', 'auto-out', 'layout', 'name', 'dress', 'dye'] },
				{ id: 'food', name: 'Ăn uống', types: ['eat', 'cook', 'feast', 'feast-prize'] },
				{
					id: 'trade',
					name: 'Trao đổi',
					types: ['trade-offer', 'trade-asked', 'trade-done', 'trade-declined', 'trade-cancelled']
				}
			]
		},
		{
			id: 'raid',
			name: 'Trộm cắp',
			empty: 'Xóm yên bình, chưa ai trộm ai. Lạ thật.',
			filters: [
				{
					id: 'mine',
					name: 'Tôi đi trộm',
					types: ['raid-won', 'raid-revenge', 'raid-lost', 'raid-escaped', 'raid-cancelled', 'raid-gift']
				},
				{
					id: 'theirs',
					name: 'Nhà tôi bị trộm',
					types: ['robbed', 'guarded', 'bite', 'review', 'unmasked', 'flyer', 'gps']
				}
			]
		},
		{
			id: 'forge',
			name: 'Lò',
			empty: 'Lò còn nguội. Chưa con nào bị đem ra đập.',
			filters: [
				{ id: 'smash', name: 'Chó chặt', types: ['smash-up', 'smash-keep', 'smash-drop', 'smash-break'] },
				{ id: 'pot', name: 'Lẩu chó', types: ['pot-start', 'pot-boil', 'pot-burn', 'pot-take', 'low'] },
				{ id: 'swap', name: 'Bạc', types: ['swap-won', 'swap-lost'] }
			]
		},
		{
			id: 'bones',
			name: 'Sổ xương',
			empty: 'Sổ còn trắng. Thu mẻ xương đầu tiên là có dòng ngay.',
			filters: []
		},
		{
			id: 'feed',
			name: 'Loa phường',
			empty: 'Loa phường đang rè, chưa có tin gì.',
			filters: [
				{ id: 'theft', name: 'Trộm cắp', types: ['feed-robbed', 'feed-revenge'] },
				{ id: 'forge', name: 'Lò', types: ['feed-plus', 'feed-broken', 'feed-ur'] },
				{ id: 'news', name: 'Chuyện xóm', types: ['feed-event', 'feed-party', 'feed-temple', 'feed-trade'] }
			]
		}
	];
	const PAGE = 40;

	let tab = $state<LogTab>('farm');
	let filter = $state('');
	let most = $state(PAGE);
	let error = $state('');
	/** What was read before this tab was opened, so its new lines stay marked while it is open. */
	let before = $state(untrack(() => seen.farm ?? 0));
	const current = $derived(TABS.find(({ id }) => id === tab)!);
	const linesOf = (id: LogTab): LogEntry[] =>
		id === 'feed' ? (store.group?.feed ?? []) : (store.log ?? []).filter((entry) => entry.tab === id);
	const lines = $derived(linesOf(tab));
	const types = $derived(current.filters.find(({ id }) => id === filter)?.types);
	const matching = $derived(types ? lines.filter(({ type }) => types.includes(type)) : lines);
	const days = $derived.by(() => {
		const list: { date: string; entries: LogEntry[] }[] = [];
		for (const entry of matching.slice(0, most)) {
			const date = localDate(new Date(entry.at));
			if (list.at(-1)?.date !== date) list.push({ date, entries: [] });
			list.at(-1)!.entries.push(entry);
		}
		return list;
	});
	/** Shown below the newest lines, where the older ones would be. */
	const old = $derived(
		(tab === 'farm' || tab === 'bones') && !filter && matching.length <= most ? store.logDays : []
	);
	const loaded = $derived(tab === 'feed' ? store.group : store.log);
	const isNew = (id: LogTab) =>
		id !== tab && linesOf(id).some((entry) => happened(entry, actor) && entry.at > (seen[id] ?? 0));

	async function load() {
		error = '';
		try {
			await Promise.all([store.loadLog(), store.loadGroup()]);
		} catch (cause) {
			error = (cause as Error).message;
		}
	}
	onMount(load);
	// Whatever the member does while reading writes new lines.
	let known = untrack(() => farm);
	$effect(() => {
		if (farm === known) return;
		known = farm;
		void store.loadLog().catch(() => {});
	});

	/* Watching a raid or a smash again. */
	const REPLAYS = /^(raid-(won|revenge|lost|escaped|cancelled)|robbed|guarded|smash-(up|keep|drop|break))$/;
	const canReplay = ({ tab: where, type, key, chance }: LogEntry) =>
		where !== 'feed' && REPLAYS.test(type) && chance !== undefined && !!parseKey(key ?? '');
	type Replay =
		| { kind: 'raid'; Player: typeof RaidPlay; props: Omit<ComponentProps<typeof RaidPlay>, 'onDone'> }
		| { kind: 'smash'; Player: typeof SmashPlay; props: Omit<ComponentProps<typeof SmashPlay>, 'onDone'> };
	let replay = $state.raw<Replay | null>(null);
	let replayError = $state('');
	let watched: HTMLElement | null = null;
	/** The shows load only when somebody wants to see one. */
	async function watch(entry: LogEntry, line: HTMLElement) {
		replayError = '';
		watched = line;
		gachaSound.unlock();
		const back = 'Về nhật ký';
		try {
			if (entry.type.startsWith('smash-')) {
				const { default: Player, smashOf } = await import('./SmashPlay.svelte');
				const smash = smashOf(entry);
				if (smash) replay = { kind: 'smash', Player, props: { ...smash, back } };
			} else {
				const { default: Player, raidOf } = await import('./RaidPlay.svelte');
				const raid = raidOf(entry);
				if (!raid) return;
				const uid = raid.atHome ? entry.who : entry.other;
				const unknown = raid.atHome ? 'Kẻ lạ mặt' : 'hàng xóm';
				replay = { kind: 'raid', Player, props: { ...raid, name: uid ? name(uid) : unknown, back } };
			}
		} catch {
			replayError = 'Không mở được đoạn diễn. Vui lòng thử lại.';
		}
	}
	function endReplay() {
		replay = null;
		// The closing dialog moves the focus once more, a moment later.
		setTimeout(() => watched?.focus({ preventScroll: true }), 80);
	}

	const markRead = () => {
		if (lines.length) onSeen(tab, lines[0].at);
	};
	function turnTo(id: LogTab) {
		markRead();
		tab = id;
		before = seen[id] ?? 0;
		filter = '';
		most = PAGE;
	}
	onDestroy(markRead);

	const news = $derived(store.group ? weekly(store.group.feed, store.now()) : null);
	const bulletin = $derived(
		news
			? [
					['Kẻ trộm của tuần', news.thief && name(news.thief)],
					['Nạn nhân của tuần', news.victim && name(news.victim)],
					[
						'Cấp cộng cao nhất',
						news.top &&
							`${cardName(news.top.key ?? '')} +${news.top.value ?? 0} của ${name(news.top.who ?? '')}`
					],
					[
						'Ra đi đáng tiếc nhất',
						news.saddest &&
							`${cardName(news.saddest.key ?? '')}${news.saddest.value ? ` +${news.saddest.value}` : ''}`
					],
					['Người xui nhất', news.unlucky && name(news.unlucky)]
				].filter((row): row is [string, string] => !!row[1])
			: []
	);
	const isMonday = $derived(new Date(`${localDate(new Date(store.now()))}T00:00:00Z`).getUTCDay() === 1);
</script>

<div class="farm-toolbar">
	<div class="segmented-control diary-tabs" role="group" aria-label="Loại nhật ký">
		{#each TABS as { id, name: title } (id)}
			<button type="button" class:active={tab === id} aria-pressed={tab === id} onclick={() => turnTo(id)}>
				{title}{#if isNew(id)}<i class="farm-dot"></i><span class="sr-only">, có tin mới</span>{/if}
			</button>
		{/each}
	</div>
</div>

{#if tab === 'feed' && store.group}
	<details class="farm-bulletin" open={isMonday}>
		<summary><Megaphone size={18} aria-hidden="true" /> Bản tin Loa phường tuần trước</summary>
		{#if bulletin.length}
			<dl>
				{#each bulletin as [label, value] (label)}<div>
						<dt>{label}</dt>
						<dd>{value}</dd>
					</div>{/each}
			</dl>
		{:else}<p>Tuần trước cả xóm ngủ sớm, loa không có gì để đọc.</p>{/if}
	</details>
{/if}

{#if current.filters.length && lines.length}
	<div class="farm-chips" role="group" aria-label="Lọc nhật ký">
		{#each [{ id: '', name: 'Tất cả' }, ...current.filters] as option (option.id)}
			<button
				type="button"
				class="farm-chip"
				aria-pressed={filter === option.id}
				onclick={() => {
					filter = option.id;
					most = PAGE;
				}}
			>
				{option.name}
			</button>
		{/each}
	</div>
{/if}

{#if replayError}<p class="farm-empty" role="alert">{replayError}</p>{/if}

{#if days.length}
	{#each days as { date, entries } (date)}
		<section class="diary-day">
			<h3>{dateLabel(date)}</h3>
			<ol>
				{#each entries as entry (entry.id)}
					<li class:fresh={entry.at > before && happened(entry, actor)}>
						<time datetime={new Date(entry.at).toISOString()}>{clockTime(entry.at)}</time>
						<p>
							{#if canReplay(entry)}
								<button
									type="button"
									class="diary-replay"
									onclick={(event) => void watch(entry, event.currentTarget)}
								>
									{sentence(entry, name)}<span class="sr-only"> Xem lại.</span>
									<Play size={14} aria-hidden="true" />
								</button>
							{:else}{sentence(entry, name)}{/if}
							{#if entry.tools?.length}
								{@const tools = entry.tools.filter((id) => ITEMS[id])}
								<span class="diary-tools">
									<span class="sr-only">Mang theo {tools.map((id) => ITEMS[id].name).join(', ')}.</span>
									{#each tools as id (id)}<ItemArt {id} size={28} />{/each}
								</span>
							{/if}
							{#if canRevenge(entry)}
								<Button size="sm" variant="destructive" onclick={onRevenge}><Swords /> Trả thù</Button>
							{/if}
						</p>
						{#if entry.bones}
							<span class="diary-bones" class:gain={entry.bones > 0} class:loss={entry.bones < 0}>
								<Bones n={entry.bones} signed />
								{#if entry.balance !== undefined}<small>còn <Bones n={entry.balance} /></small>{/if}
							</span>
						{/if}
					</li>
				{/each}
			</ol>
		</section>
	{/each}
	{#if matching.length > most}
		<Button variant="outline" onclick={() => (most += PAGE)}>Xem thêm</Button>
	{/if}
{:else if error}
	<div class="farm-empty" role="alert">
		<p>{error}</p>
		<Button variant="outline" onclick={load}><RefreshCw /> Thử lại</Button>
	</div>
{:else if !loaded}
	<p class="farm-empty" role="status">Đang lật sổ…</p>
{:else if !old.length}
	<p class="farm-empty">{filter ? 'Không có dòng nào thuộc loại này.' : current.empty}</p>
{/if}

{#if old.length}
	<details class="farm-details">
		<summary>Những ngày cũ hơn</summary>
		<ul class="diary-old">
			{#each old as day (day.date)}
				<li>
					<span>{dateLabel(day.date)} <small>{day.lines} dòng</small></span>
					<span>
						{#if day.made}<span class="gain"><Bones n={day.made} signed /></span>{/if}
						{#if day.burnt}<span class="loss"><Bones n={-day.burnt} /></span>{/if}
					</span>
				</li>
			{/each}
		</ul>
	</details>
{/if}

{#if replay?.kind === 'raid'}
	<replay.Player {...replay.props} onDone={endReplay} />
{:else if replay}
	<replay.Player {...replay.props} onDone={endReplay} />
{/if}

<style>
	.diary-replay {
		display: inline;
		padding: 0;
		border: 0;
		font: inherit;
		text-align: left;
		color: inherit;
		background: none;
		cursor: pointer;
	}

	/* The whole line can be tapped. */
	.diary-replay::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 0.375rem;
	}

	.diary-replay:focus-visible {
		outline: none;
	}

	.diary-replay:focus-visible::after {
		outline: 2px solid var(--md-sys-color-primary);
	}

	@media (hover: hover) {
		.diary-replay:hover::after {
			background: var(--app-state-hover);
		}
	}

	.diary-replay :global(svg) {
		display: inline-block;
		vertical-align: -0.125em;
		color: var(--md-sys-color-primary);
	}

	li :global(:is([data-slot='button'], button.bones)) {
		position: relative;
		z-index: 1;
	}
</style>
