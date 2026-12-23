<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { onDestroy, tick } from 'svelte';
	import { Flame, Minus, Plus } from '@lucide/svelte';
	import type { FarmPlays, FarmStore } from '$lib/client/farm-store.svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { FINISH_IDS, type FinishId } from '$lib/domain/check-in';
	import { heldKeys, keyOf, parseKey, spare } from '$lib/domain/farm/cards';
	import { MAX_POT_CARDS } from '$lib/domain/farm/config';
	import { lowNeed, potBonus, potOdds } from '$lib/domain/farm/pot';
	import type { CardCount, CardKey, FarmState, PotCard, PotReply } from '$lib/domain/farm/types';
	import { RANKS, finishOf, rankOf, type RankId } from '$lib/domain/gacha';
	import GachaCard from '../gacha/GachaCard.svelte';
	import FodderPicker, { byWorth, cardOf, fullName, picked, total, type Picks } from './FodderPicker.svelte';
	import KeyGuard from './KeyGuard.svelte';
	import Precious from './Precious.svelte';
	import OddsBar, { calm, isLost, percent, refocus, said } from './OddsBar.svelte';

	let { store, gacha, farm }: { store: FarmStore; gacha: GachaStore; farm: FarmState } = $props();

	const toCard = (key: CardKey): PotCard => {
		const { card, finish } = parseKey(key)!;
		return { cardId: card.id, finish };
	};
	const toKey = ({ cardId, finish }: PotCard) => keyOf(cardId, finish);
	const isUr = (key: CardKey) => cardOf(key)?.rank === 'UR';

	let fire = $state<'high' | 'low'>('high');
	let picks = $state.raw<Picks>({});
	let top = $state<HTMLElement>();
	let error = $state('');
	/** Sends the very same request again after a lost reply. */
	let again = $state.raw<(() => void) | null>(null);

	const stock = $derived(
		heldKeys(gacha.state, farm)
			.map((key) => ({ key, count: spare(gacha.state, farm, key) }))
			.filter(({ count }) => count)
	);

	/* Filling. */
	const chosen = $derived(picked(picks, stock));
	const size = $derived(total(chosen));
	const ranks = $derived(
		RANKS.map(({ id, name }) => {
			const cards = stock.filter(({ key }) => cardOf(key)?.rank === id);
			const inside = total(picked(picks, cards));
			return { id, name, cards, inside, count: total(cards) };
		}).filter(({ count }) => count)
	);
	/** Throws a whole rank in, or takes it out again when all of it is in. */
	const toggleRank = ({ cards, inside, count }: (typeof ranks)[number]) =>
		(picks = {
			...picks,
			...Object.fromEntries(cards.map((card) => [card.key, inside === count ? 0 : card.count]))
		});
	/** On a phone the list of single cards would bury the pot, and whole ranks are what most people throw in. */
	const roomy = matchMedia('(min-width: 64rem)').matches;

	/** Cards with the same rank and printing share one row of chances. */
	function rowsOf(cards: CardCount[], potSize: number) {
		const rows = new Map<string, { name: string; count: number; key: CardKey }>();
		for (const { key, count } of cards.toSorted((a, b) => byWorth(a.key, b.key))) {
			const { card, finish } = parseKey(key)!;
			const id = `${card.rank}:${finish}`;
			const row = rows.get(id);
			if (row) row.count += count;
			else
				rows.set(id, {
					key,
					count,
					name: `${rankOf(card.rank).name}, ${finishOf(finish).name.toLowerCase()}`
				});
		}
		return [...rows].map(([id, row]) => ({ id, ...row, odds: potOdds(toCard(row.key), potSize) }));
	}
	type Row = ReturnType<typeof rowsOf>[number];
	/** What one boil does to all of these together: shares of the pot, and how many cards that is. */
	function sumOf(rows: Row[]) {
		const count = rows.reduce((sum, row) => sum + row.count, 0);
		const share = (id: keyof Row['odds']) =>
			rows.reduce((sum, row) => sum + row.odds[id] * row.count, 0) / count;
		const odds = {
			rank: share('rank'),
			finish: share('finish'),
			both: share('both'),
			stay: share('stay'),
			burn: share('burn')
		};
		return { count, odds, up: (odds.rank + odds.finish + odds.both) * count, burn: odds.burn * count };
	}
	const about = (count: number) =>
		count.toLocaleString('vi-VN', { maximumFractionDigits: count < 10 ? 1 : 0 });
	const partsOf = ({ odds }: Pick<Row, 'odds'>) =>
		odds.stay === 1
			? [{ id: 'stay', label: 'Đỉnh rồi, không cháy', chance: 1 }]
			: [
					{ id: 'rank', label: 'Lên bậc', chance: odds.rank },
					{ id: 'finish', label: 'Lên kiểu in', chance: odds.finish },
					{ id: 'both', label: 'Lên cả hai', chance: odds.both },
					{ id: 'stay', label: 'Đứng yên', chance: odds.stay },
					{ id: 'burn', label: 'Cháy', chance: odds.burn }
				].filter(({ chance }) => chance);

	/* A pot on the fire. The text keeps the choice through reloads that change nothing in the pot. */
	const potText = $derived(farm.pot ? JSON.stringify(farm.pot) : '');
	const pot = $derived(potText ? (JSON.parse(potText) as NonNullable<FarmState['pot']>) : null);
	const piles = $derived.by(() => {
		const counts = new Map<CardKey, number>();
		for (const card of pot?.cards ?? []) counts.set(toKey(card), (counts.get(toKey(card)) ?? 0) + 1);
		return [...counts]
			.filter(([key]) => parseKey(key))
			.map(([key, count]) => ({ key, count }))
			.sort((a, b) => byWorth(b.key, a.key));
	});
	/** Copies that come out. A card that reached UR is out unless the member dares. */
	let out = $derived<Picks>(
		Object.fromEntries(piles.flatMap(({ key, count }) => (isUr(key) ? [[key, count]] : [])))
	);
	const taking = $derived(total(picked(out, piles)));
	const staying = $derived((pot?.cards.length ?? 0) - taking);
	const boiling = $derived(
		piles.map(({ key, count }) => ({ key, count: count - (out[key] ?? 0) })).filter(({ count }) => count)
	);
	const setOut = (key: CardKey, count: number) => (out = { ...out, [key]: count });

	/** Most of the time the good ranks come out and the rest boils on. */
	const potRanks = $derived(
		RANKS.map(({ id, name }) => {
			const cards = piles.filter(({ key }) => cardOf(key)?.rank === id);
			return { id, name, cards, count: total(cards), away: total(picked(out, cards)) };
		})
			.filter(({ count }) => count)
			.toReversed()
	);
	const toggleOut = ({ cards, count, away }: (typeof potRanks)[number]) =>
		(out = {
			...out,
			...Object.fromEntries(cards.map((card) => [card.key, away === count ? 0 : card.count]))
		});

	let highGuard = $state<ReturnType<typeof Precious>>();
	let lowGuard = $state<ReturnType<typeof Precious>>();
	function startIt() {
		const body = {
			cards: chosen.flatMap(({ key, count }) => Array.from({ length: count }, () => toCard(key)))
		};
		highGuard?.ask(() => void send('pot', body));
	}
	function boilOn() {
		const left = { ...out };
		const keep = pot!.cards.flatMap((card, index) => {
			const key = toKey(card);
			if (!left[key]) return [index];
			left[key]!--;
			return [];
		});
		// The places in `keep` mean nothing in another pot, or in this one a round later.
		void send('boil', { keep, at: pot!.at, round: pot!.round });
	}

	/* Low heat: one rank and one printing at a time. */
	let goal = $state<'rank' | 'finish'>('rank');
	let lowRank = $state<RankId | null>(null);
	let lowFinish = $state<FinishId | null>(null);
	let lowPicks = $state.raw<Picks>({});
	type Batch = { rank: RankId; finish: FinishId; cards: CardCount[]; count: number };
	const batches = $derived.by(() => {
		const found: Batch[] = [];
		for (const { id: rank } of RANKS)
			for (const finish of FINISH_IDS) {
				const cards = stock.filter(({ key }) => {
					const printing = parseKey(key);
					return printing?.card.rank === rank && printing.finish === finish;
				});
				const isTop =
					cards.length && needOf(cards, 'rank') === Infinity && needOf(cards, 'finish') === Infinity;
				if (cards.length && !isTop) found.push({ rank, finish, cards, count: total(cards) });
			}
		return found;
	});
	const needOf = (cards: CardCount[], way: 'rank' | 'finish') => lowNeed(toCard(cards[0].key), way);
	/** The fullest one until the member chooses. */
	const batch = $derived.by(() => {
		const inRank = batches.filter(({ rank }) => rank === lowRank);
		return (
			inRank.find(({ finish }) => finish === lowFinish) ??
			(inRank.length ? inRank : batches).toSorted((a, b) => b.count - a.count).at(0)
		);
	});
	const lowRanks = $derived(
		RANKS.map(({ id, name }) => {
			const inRank = batches.filter(({ rank }) => rank === id);
			return { id, name, count: inRank.reduce((sum, { count }) => sum + count, 0) };
		}).filter(({ count }) => count)
	);
	const lowFinishes = $derived(batches.filter(({ rank }) => rank === batch?.rank));
	const lowCards = $derived(batch ? picked(lowPicks, batch.cards) : []);
	const lowCount = $derived(total(lowCards));
	const lowFace = $derived(
		(lowCards.length ? lowCards : (batch?.cards ?? [])).toSorted((a, b) => b.count - a.count).at(0)
	);
	const need = $derived(batch ? needOf(batch.cards, goal) : Infinity);
	const sure = $derived(Math.floor(lowCount / need));
	const extra = $derived(lowCount / need - sure);
	/** The fewest cards with which the sure ones stay just as many. */
	const fewest = $derived.by(() => {
		if (!sure || !extra) return lowCount;
		const least = Math.ceil(sure * need);
		return Math.floor(least / need) < sure ? least + 1 : least;
	});
	/** Takes surplus copies off the biggest piles, so every kind of card stays in as long as it can. */
	function justEnough() {
		const left = lowCards.map((card) => ({ ...card }));
		for (let count = lowCount; count > fewest; count--)
			left.reduce((most, card) => (card.count > most.count ? card : most)).count--;
		lowPicks = Object.fromEntries(left.map(({ key, count }) => [key, count]));
	}
	const lowDogs = $derived(total(lowCards.filter(({ key }) => cardOf(key)?.kind === 'dog')));
	const nextName = $derived.by(() => {
		if (!batch || !lowCards.length || need === Infinity) return '';
		if (goal === 'rank')
			return `${RANKS[RANKS.findIndex(({ id }) => id === batch.rank) + 1].name} ngẫu nhiên, ${finishOf(batch.finish).name.toLowerCase()}`;
		const which =
			lowCards.length === 1 ? cardOf(lowCards[0].key)?.name : `một trong ${lowCards.length} loại đã bỏ vào`;
		return `${which}, bản ${finishOf(FINISH_IDS[FINISH_IDS.indexOf(batch.finish) + 1]).name.toLowerCase()}`;
	});
	function pickBatch(rank: RankId, finish: FinishId | null) {
		[lowRank, lowFinish] = [rank, finish];
		if (batch && needOf(batch.cards, goal) === Infinity) goal = goal === 'rank' ? 'finish' : 'rank';
	}

	/* The show: equal results lie on one pile, so five hundred cards are never five hundred pictures. */
	type Kind = 'burn' | 'stay' | 'finish' | 'rank' | 'both' | 'made';
	const KINDS: Record<Kind, string> = {
		burn: 'Cháy',
		stay: 'Đứng yên',
		finish: 'Lên kiểu in',
		rank: 'Lên bậc',
		both: 'Lên cả hai',
		made: 'Ra lò'
	};
	const ORDER: Kind[] = ['burn', 'stay', 'finish', 'rank', 'both', 'made'];
	type Pile = { id: string; kind: Kind; before: CardKey; after: CardKey; count: number };
	type Show = { title: string; piles: Pile[]; taken: number; note: string };
	let show = $state.raw<Show | null>(null);
	let shown = $state(0);
	let grid = $state<HTMLElement>();
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));
	const done = $derived(!!show && shown >= show.piles.length);
	/** The best comes last while it plays and first when it is over. */
	const onShow = $derived(done ? show!.piles.toReversed() : (show?.piles.slice(0, shown) ?? []));
	$effect(() => {
		if (done) grid?.scrollTo({ top: 0 });
	});
	const tally = $derived(
		ORDER.map((kind) => ({
			kind,
			count: total(
				(show?.piles ?? [])
					.slice(0, shown)
					.filter((pile) => pile.kind === kind)
					.map(({ after, count }) => ({ key: after, count }))
			)
		})).filter(({ kind }) => show?.piles.some((pile) => pile.kind === kind))
	);

	function kindOf(before: PotCard, after: PotCard): Kind {
		if (after.burnt) return 'burn';
		if (before.cardId !== after.cardId) return before.finish === after.finish ? 'rank' : 'both';
		return before.finish === after.finish ? 'stay' : 'finish';
	}
	function pileUp(results: { before: PotCard; after: PotCard; kind: Kind }[]): Pile[] {
		const found = new Map<string, Pile>();
		for (const { before, after, kind } of results) {
			const [from, to] = [toKey(before), toKey(after)];
			const id = `${kind} ${from} ${to}`;
			const pile = found.get(id);
			if (pile) pile.count++;
			else found.set(id, { id, kind, before: from, after: to, count: 1 });
		}
		return [...found.values()]
			.filter(({ after }) => parseKey(after))
			.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || byWorth(a.after, b.after));
	}

	function open(next: Show) {
		show = next;
		shown = 0;
		if (calm()) shown = next.piles.length;
		else timer = setTimeout(reveal, 1400);
	}
	/** Many piles come faster, so a big pot takes hardly longer than a small one. */
	async function reveal() {
		if (!show || done) return;
		shown++;
		timer = setTimeout(reveal, Math.min(260, 3400 / show.piles.length));
		await tick();
		if (!done) grid?.lastElementChild?.scrollIntoView({ block: 'nearest' });
	}
	function skip() {
		clearTimeout(timer);
		shown = show?.piles.length ?? 0;
	}
	function close() {
		if (!done) return skip();
		show = null;
		refocus(() => top);
		top?.scrollIntoView({ block: 'nearest' });
	}

	async function attempt(run: () => Promise<Show | null>, retry: () => void) {
		if (store.busy) return;
		error = '';
		again = null;
		gachaSound.unlock();
		try {
			const next = await run();
			if (next) open(next);
		} catch (cause) {
			error = said(cause);
			again = isLost(cause) ? retry : null;
		}
	}
	const showOf = ({ results, taken, pot: left }: PotReply): Show => ({
		title: 'Nồi đang sôi',
		piles: pileUp(results.map((result) => ({ ...result, kind: kindOf(result.before, result.after) }))),
		taken: taken.length,
		note: left
			? 'Giờ chọn thẻ nào vớt ra, thẻ nào đun tiếp.'
			: results.some(({ after }) => !after.burnt)
				? 'Nồi đã tắt lửa.'
				: 'Nồi trống trơn. Chỉ còn mùi khét.'
	});
	type Bodies = {
		pot: FarmPlays['pot'][0];
		boil: FarmPlays['boil'][0];
	};
	function send<A extends keyof Bodies>(action: A, body: Bodies[A]): Promise<void> {
		return attempt(
			async () => {
				const reply = await (action === 'pot'
					? store.play('pot', body as Bodies['pot'])
					: store.play('boil', body as Bodies['boil']));
				picks = {};
				return showOf(reply);
			},
			() => void send(action, body)
		);
	}
	const takeAll = (): Promise<void> =>
		attempt(
			async () => {
				await store.play('take');
				return null;
			},
			() => void takeAll()
		);
	type LowBody = { cards: CardCount[]; goal: 'rank' | 'finish' };
	function cookIt() {
		const body = { cards: lowCards, goal };
		lowGuard?.ask(() => void cookLow(body));
	}
	const cookLow = (body: LowBody): Promise<void> =>
		attempt(
			async () => {
				const { made, used } = await store.play('low', body);
				lowPicks = {};
				const from = toCard(body.cards[0].key);
				return {
					title: 'Lửa nhỏ liu riu',
					piles: pileUp(
						made.map((after) => ({
							before: body.goal === 'rank' ? from : { ...after, finish: from.finish },
							after,
							kind: 'made'
						}))
					),
					taken: 0,
					note: made.length
						? `Dùng ${used} thẻ, ra ${made.length} thẻ.`
						: `Dùng ${used} thẻ, lần này chưa ra thẻ nào.`
				};
			},
			() => void cookLow(body)
		);
</script>

{#snippet tooMany()}
	<p class="play-warn">Nồi chỉ chứa {MAX_POT_CARDS.toLocaleString('vi-VN')} thẻ. Lấy bớt ra nhé.</p>
{/snippet}
{#snippet chances(rows: Row[])}
	{@const sum = sumOf(rows)}
	<div class="pot-sum">
		<p>
			Trung bình một lượt đun {sum.count} thẻ:
			<strong data-part="rank">{about(sum.up)} thẻ lên</strong>,
			<strong data-part="burn">{about(sum.burn)} thẻ cháy</strong>.
		</p>
		<OddsBar label="Trung bình cả nồi" parts={partsOf(sum)} />
	</div>
	{#if rows.length > 1}
		<details class="pot-detail">
			<summary>Cơ hội riêng của từng loại thẻ</summary>
			<ul class="pot-rows">
				{#each rows as row (row.id)}
					<li>
						<h4><strong class="number">{row.count}</strong> thẻ {row.name}</h4>
						<OddsBar small label={`Cơ hội của mỗi thẻ ${row.name}`} parts={partsOf(row)} />
					</li>
				{/each}
			</ul>
		</details>
	{/if}
{/snippet}

<div class="pot-room" class:cooking={!!pot} bind:this={top} tabindex="-1">
	{#if !pot}
		<div class="segmented-control play-modes" role="group" aria-label="Lửa">
			<button
				type="button"
				class:active={fire === 'high'}
				aria-pressed={fire === 'high'}
				onclick={() => (fire = 'high')}
			>
				Lửa lớn
			</button>
			<button
				type="button"
				class:active={fire === 'low'}
				aria-pressed={fire === 'low'}
				onclick={() => (fire = 'low')}
			>
				Lửa nhỏ
			</button>
		</div>
	{/if}

	{#if pot}
		{@const rows = rowsOf(boiling, pot.size)}
		<div class="pot-banner">
			<span class="pot-icon"><Flame aria-hidden="true" /></span>
			<p>
				<strong>Nồi đang có {pot.cards.length} thẻ, đã đun {pot.round} lượt.</strong>
				Sức nồi vẫn giữ {percent(potBonus(pot.size))} như lúc đầu có {pot.size} thẻ. Thoát ra vào lại nồi vẫn còn
				đây.
			</p>
		</div>
		<h3>Vớt ra hay đun tiếp?</h3>
		<p class="play-note">Bật bậc nào thì vớt hết bậc đó về kho. Thẻ đã lên UR được vớt sẵn.</p>
		<div class="farm-chips" role="group" aria-label="Vớt cả bậc ra">
			{#each potRanks as rank (rank.id)}
				<button
					type="button"
					class="farm-chip"
					aria-pressed={rank.away === rank.count}
					disabled={store.busy}
					onclick={() => toggleOut(rank)}
				>
					{rank.name}
					<small class="number">
						{rank.away && rank.away < rank.count ? `${rank.away}/${rank.count}` : rank.count}
					</small>
				</button>
			{/each}
		</div>
		<details class="pot-each" open={roomy}>
			<summary>Chọn từng thẻ</summary>
			<ul class="pot-piles">
				{#each piles as { key, count } (key)}
					{@const { card, finish } = parseKey(key)!}
					{@const away = Math.min(out[key] ?? 0, count)}
					<li class:taken={away === count}>
						<div class="pot-pile">
							<GachaCard {card} {finish} /><span class="fodder-count">×{count}</span>
						</div>
						<span class="fodder-name">{card.name}<small>{card.rank} · {finishOf(finish).name}</small></span>
						{#if count === 1}
							<button
								type="button"
								class="pot-toggle"
								aria-pressed={away === 1}
								aria-label={`Vớt ${fullName(key)}`}
								disabled={store.busy}
								onclick={() => setOut(key, away ? 0 : 1)}
							>
								{away ? 'Vớt ra' : 'Đun tiếp'}
							</button>
						{:else}
							<div class="play-stepper" role="group" aria-label={`Số bản vớt ra của ${fullName(key)}`}>
								<button
									type="button"
									aria-label="Vớt bớt đi một"
									disabled={store.busy || !away}
									onclick={() => setOut(key, away - 1)}
								>
									<Minus size={16} aria-hidden="true" />
								</button>
								<button
									type="button"
									class="play-stepper-all"
									aria-label={away === count ? 'Cho cả chồng đun tiếp' : 'Vớt cả chồng'}
									disabled={store.busy}
									onclick={() => setOut(key, away === count ? 0 : count)}
								>
									Vớt {away}/{count}
								</button>
								<button
									type="button"
									aria-label="Vớt thêm một"
									disabled={store.busy || away === count}
									onclick={() => setOut(key, away + 1)}
								>
									<Plus size={16} aria-hidden="true" />
								</button>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</details>
		{#if rows.length}
			<h3>Nếu đun tiếp</h3>
			{@render chances(rows)}
		{/if}
		<div class="play-buttons pot-go">
			<Button disabled={store.busy || !staying} onclick={boilOn}>
				<Flame aria-hidden="true" />{taking
					? `Vớt ${taking}, đun tiếp ${staying}`
					: `Đun tiếp cả ${staying} thẻ`}
			</Button>
			<Button variant="outline" disabled={store.busy} onclick={() => void takeAll()}>
				Vớt hết {pot.cards.length} thẻ
			</Button>
		</div>
	{:else if fire === 'high'}
		<div class="pot-columns">
			<div class="pot-throw">
				<h3>Ném thẻ trùng theo bậc</h3>
				{#if ranks.length}
					<div class="farm-chips" role="group" aria-label="Ném cả bậc vào nồi">
						{#each ranks as rank (rank.id)}
							<button
								type="button"
								class="farm-chip"
								aria-pressed={rank.inside === rank.count}
								disabled={store.busy}
								onclick={() => toggleRank(rank)}
							>
								{rank.name}
								<small class="number">
									{rank.inside && rank.inside < rank.count ? `${rank.inside}/${rank.count}` : rank.count}
								</small>
							</button>
						{/each}
					</div>
				{/if}
				<p class="play-note">
					Mỗi thẻ tự quay một lần: lên bậc, lên kiểu in, lên cả hai, hoặc cháy mất. Bản cuối cùng của mỗi thẻ
					luôn được giữ lại.
				</p>
			</div>
			<div class="pot-fire">
				<div class="pot-view ember">
					<svg class="pot-art" class:lit={size > 0} viewBox="0 0 240 190" aria-hidden="true">
						<path
							class="pot-flame"
							d="M62 186c-22-22 2-32 0-52 20 14 26 34 14 52ZM104 188c-26-26 6-38 6-62 26 18 34 42 16 62ZM156 186c-22-22 2-32 0-52 20 14 26 34 14 52Z"
						/>
						<path
							class="iron"
							d="M34 48h172c10 0 10 14 0 16-2 52-24 94-86 94S36 116 34 64c-10-2-10-16 0-16Z"
						/>
						<path class="glint" d="M56 78c4 30 14 46 32 56" />
						{#if size}<text x="120" y="118" text-anchor="middle">{size}</text>{/if}
					</svg>
					{#if size}
						{@render chances(rowsOf(chosen, size))}
						<p class="play-note pot-power">
							Sức nồi <strong>{percent(potBonus(size))}</strong>: càng nhiều thẻ thì thẻ nào cũng càng dễ lên.
							Gấp đôi số thẻ thì được {percent(potBonus(size * 2))}.
						</p>
					{:else}
						<p class="play-note">Chọn bậc muốn ném để xem trước lên được mấy thẻ, cháy mấy thẻ.</p>
					{/if}
				</div>
				<Precious
					bind:this={highGuard}
					cards={chosen}
					title="Ném đồ xịn vào nồi thật chứ?"
					risk="Mỗi thẻ đều có thể cháy, mà cháy là mất hẳn."
				/>
				{#if size > MAX_POT_CARDS}{@render tooMany()}{/if}
				<div class="play-buttons pot-go">
					<Button disabled={store.busy || !size || size > MAX_POT_CARDS} onclick={startIt}>
						<Flame aria-hidden="true" />{size ? `Châm lửa, đun ${size} thẻ` : 'Nồi đang trống'}
					</Button>
				</div>
			</div>
			<details class="pot-pick" open={roomy}>
				<summary>Chọn từng thẻ</summary>
				<FodderPicker
					bind:picks
					{stock}
					disabled={store.busy}
					empty="Chưa có thẻ trùng nào để ném vào nồi."
				/>
			</details>
		</div>
	{:else}
		<div class="pot-low">
			<p class="play-note">
				Ít may rủi hơn lửa lớn: thẻ cùng bậc, cùng kiểu in nấu chung, biết trước chắc chắn ra mấy thẻ. Đổi lại
				lợi ít hơn.
			</p>
			{#if batch}
				<div class="farm-chips" role="group" aria-label="Bậc thẻ">
					{#each lowRanks as { id, name, count } (id)}
						<button
							type="button"
							class="farm-chip"
							aria-pressed={id === batch.rank}
							disabled={store.busy}
							onclick={() => pickBatch(id, lowFinish)}
						>
							{name} <small class="number">{count}</small>
						</button>
					{/each}
				</div>
				<div class="farm-chips" role="group" aria-label="Kiểu in">
					{#each lowFinishes as { rank, finish, count } (finish)}
						<button
							type="button"
							class="farm-chip"
							aria-pressed={finish === batch.finish}
							disabled={store.busy}
							onclick={() => pickBatch(rank, finish)}
						>
							{finishOf(finish).name} <small class="number">{count}</small>
						</button>
					{/each}
				</div>
				<div class="low-plan">
					<div class="low-card">
						{#if lowFace}{@const { card, finish } = parseKey(lowFace.key)!}<GachaCard {card} {finish} />{/if}
					</div>
					<div>
						<h3 role="status">
							{lowCount
								? `Đang bỏ ${lowCount} thẻ ${rankOf(batch.rank).name}, ${finishOf(batch.finish).name.toLowerCase()}`
								: 'Nồi đang trống'}
						</h3>
						<div class="segmented-control play-modes" role="group" aria-label="Muốn lên gì">
							{#each [{ id: 'rank', label: 'Lên bậc' }, { id: 'finish', label: 'Lên kiểu in' }] as const as option (option.id)}
								<button
									type="button"
									class:active={goal === option.id}
									aria-pressed={goal === option.id}
									onclick={() => (goal = option.id)}
								>
									{option.label}
								</button>
							{/each}
						</div>
						{#if need === Infinity}
							<p class="play-warn">Thẻ này đã ở mức cao nhất của kiểu đó. Chọn hướng còn lại nhé.</p>
						{:else}
							{#if lowCount}
								<p class="low-result">
									{#if sure}<strong>Chắc chắn {sure} thẻ</strong>{#if extra}, thêm <strong>
												{percent(extra)}
											</strong>
											được thẻ thứ {sure + 1}{/if}.
									{:else}<strong>{percent(extra)}</strong> được 1 thẻ, <strong>{percent(1 - extra)}</strong> không
										được gì.{/if}
								</p>
								{#if fewest < lowCount}
									<Button variant="outline" disabled={store.busy} onclick={justEnough}>
										Chỉ nấu {fewest} thẻ cho chắc {sure}
									</Button>
								{/if}
							{/if}
							<p class="play-note">
								{#if nextName}Ra {nextName}.{/if} Trung bình cứ {need.toLocaleString('vi-VN', {
									maximumFractionDigits: 2
								})} thẻ được một thẻ.
								{#if goal === 'finish' && lowCards.length > 1}
									Loại nào bỏ nhiều bản hơn thì dễ ra hơn.
								{:else if goal === 'rank' && lowDogs && lowDogs < lowCount}
									Mỗi thẻ ra lò có {percent(lowDogs / lowCount)} là chó, {percent(1 - lowDogs / lowCount)} là đồ
									ăn.
								{/if}
							</p>
						{/if}
						<Precious
							bind:this={lowGuard}
							cards={lowCards}
							title="Nấu đồ xịn thật chứ?"
							risk="Thẻ bỏ vào là đi hẳn, chỉ ra lại vài thẻ mới."
						/>
					</div>
				</div>
				<h3>Nấu thẻ nào?</h3>
				{#key batch.rank + batch.finish}
					<FodderPicker
						bind:picks={lowPicks}
						stock={batch.cards}
						filters={false}
						all={lowCount > 0 && lowCount < batch.count}
						disabled={store.busy}
						empty="Chưa có thẻ trùng nào để nấu."
					/>
				{/key}
				{#if lowCount > MAX_POT_CARDS}{@render tooMany()}{/if}
				<div class="play-buttons pot-go">
					{#if lowCount}
						<Button disabled={store.busy || need === Infinity || lowCount > MAX_POT_CARDS} onclick={cookIt}>
							<Flame aria-hidden="true" />Nấu {lowCount} thẻ
						</Button>
					{:else}
						<Button
							disabled={store.busy}
							onclick={() =>
								(lowPicks = Object.fromEntries(batch.cards.map(({ key, count }) => [key, count])))}
						>
							Bỏ hết {batch.count} thẻ này
						</Button>
					{/if}
				</div>
			{:else}
				<p class="play-empty">Chưa có thẻ trùng nào để nấu.</p>
			{/if}
		</div>
	{/if}

	{#if error}
		<div class="play-error" role="alert">
			<p>{error}</p>
			{#if again}<Button variant="outline" disabled={store.busy} onclick={again}>
					Thử lại đúng lần đó
				</Button>{/if}
		</div>
	{/if}
</div>

{#if show}
	<KeyGuard />
	<Dialog.Root open onOpenChange={(isOpen) => !isOpen && close()}>
		<Dialog.Content fullscreen showCloseButton={false} class="chase-dialog">
			<Dialog.Title class="sr-only">{show.title}</Dialog.Title>
			<Dialog.Description class="sr-only">Chạm để xem ngay kết quả.</Dialog.Description>
			<div class="show pot-show" class:done class:boiling={!shown && !done}>
				<svg class="cauldron" viewBox="0 0 240 190" aria-hidden="true">
					<g class="flames">
						<path d="M62 182c-14-18 4-26 2-44 16 12 20 28 12 44Z" />
						<path d="M104 184c-18-22 6-32 6-54 20 16 26 36 12 54Z" />
						<path d="M156 182c-14-18 4-26 2-44 16 12 20 28 12 44Z" />
					</g>
					<g class="bubbles">
						<circle cx="86" cy="42" r="10" /><circle cx="122" cy="34" r="14" /><circle
							cx="156"
							cy="44"
							r="8"
						/>
					</g>
					<path class="iron" d="M34 48h172c10 0 10 14 0 16-2 52-24 94-86 94S36 116 34 64c-10-2-10-16 0-16Z" />
					<path class="glint" d="M56 78c4 30 14 46 32 56" />
				</svg>
				<ul class="pot-tally" aria-live="off">
					{#each tally as { kind, count } (kind)}
						<li data-part={kind}><strong class="number">{count}</strong>{KINDS[kind]}</li>
					{/each}
				</ul>
				<ul class="pot-results" bind:this={grid}>
					{#each onShow as { id, kind, before, after, count } (id)}
						{@const from = parseKey(before)!}
						{@const to = parseKey(after)!}
						<li data-part={kind}>
							<div class="pot-pile">
								<GachaCard card={to.card} finish={to.finish} eager />
								{#if count > 1}<span class="fodder-count">×{count}</span>{/if}
							</div>
							<span class="fodder-name">
								{#if kind === 'burn'}{from.card.name}<small>Cháy</small>
								{:else}{to.card.name}<small>
										{from.card.rank === to.card.rank ? to.card.rank : `${from.card.rank} → ${to.card.rank}`} · {finishOf(
											to.finish
										).name}
									</small>{/if}
							</span>
						</li>
					{/each}
				</ul>
				{#if !done}<button type="button" class="show-tap" aria-label="Xem ngay" onclick={skip}></button>{/if}
				<div class="show-text" role="status">
					{#if done}
						{#if show.taken}<p>Đã vớt {show.taken} thẻ về kho.</p>{/if}
						<p>{show.note}</p>
						<Button class="show-close" onclick={() => close()}>{farm.pot ? 'Xem nồi' : 'Xong'}</Button>
					{:else}
						<p>{show.title}…</p>
					{/if}
				</div>
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}
