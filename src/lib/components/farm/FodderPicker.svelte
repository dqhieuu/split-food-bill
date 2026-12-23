<script lang="ts" module>
	import { FINISH_IDS } from '$lib/domain/check-in';
	import { parseKey } from '$lib/domain/farm/cards';
	import { cardPoints } from '$lib/domain/farm/smash';
	import { RANKS, finishOf, type GachaCard as Card } from '$lib/domain/gacha';
	import type { CardCount, CardKey } from '$lib/domain/farm/types';

	export type Picks = Partial<Record<CardKey, number>>;
	export const RANK_IDS = RANKS.map(({ id }) => id);

	/** Only what is still there: a pick may outlive its card. */
	export const picked = (picks: Picks, stock: CardCount[]): CardCount[] =>
		stock.flatMap(({ key, count }) => {
			const taken = Math.min(picks[key] ?? 0, count);
			return taken ? [{ key, count: taken }] : [];
		});
	export const total = (cards: CardCount[]): number => cards.reduce((sum, { count }) => sum + count, 0);
	export const cardOf = (key: string): Card | undefined => parseKey(key)?.card;
	export const finishName = (key: string): string => {
		const printing = parseKey(key);
		return printing ? finishOf(printing.finish).name.toLowerCase() : '';
	};
	/** "Cún samurai, lấp lánh", for reading aloud. */
	export const fullName = (key: string): string =>
		`${cardOf(key)?.name ?? 'Thẻ lạ'}, bản ${finishName(key) || 'lạ'}`;

	/** Worth a question before they go into a fire. */
	export const preciousOf = (cards: CardCount[]): CardCount[] =>
		cards.filter(({ key }) => {
			const printing = parseKey(key);
			return (
				printing &&
				(['SSR', 'UR'].includes(printing.card.rank) || ['foil', 'prism'].includes(printing.finish))
			);
		});

	/** Lowest rank first, then the plainest printing. */
	export function byWorth(a: CardKey, b: CardKey): number {
		const [x, y] = [parseKey(a), parseKey(b)];
		if (!x || !y) return 0;
		return (
			RANK_IDS.indexOf(x.card.rank) - RANK_IDS.indexOf(y.card.rank) ||
			FINISH_IDS.indexOf(x.finish) - FINISH_IDS.indexOf(y.finish)
		);
	}

	/** Cheapest copies first until it is enough, then takes out every copy that turned out not to be needed. */
	export function cheapest(stock: CardCount[], enough: (points: number) => boolean): Picks {
		const sorted = stock
			.map(({ key, count }) => ({ key, count, each: cardPoints(key) }))
			.sort((a, b) => a.each - b.each);
		const picks: Picks = {};
		let points = 0;
		for (const { key, count, each } of sorted)
			for (let copy = 0; copy < count && !enough(points); copy++) {
				picks[key] = (picks[key] ?? 0) + 1;
				points += each;
			}
		if (enough(points))
			for (const { key, each } of sorted.toReversed())
				while ((picks[key] ?? 0) > 0 && enough(points - each)) {
					picks[key]!--;
					points -= each;
				}
		return picks;
	}
</script>

<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { Minus } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { FINISHES, type RankId } from '$lib/domain/gacha';
	import type { FinishId } from '$lib/domain/check-in';
	import GachaCard from '../gacha/GachaCard.svelte';

	const STEP = 24;
	let {
		stock,
		picks = $bindable(),
		disabled = false,
		points = false,
		filters = true,
		all = true,
		empty
	}: {
		/** Spare copies that may go in. The last copy of a printing is never among them. */
		stock: CardCount[];
		picks: Picks;
		disabled?: boolean;
		/** Shows what each card is worth as fodder. */
		points?: boolean;
		/** Off when every card on offer has the same rank and printing anyway. */
		filters?: boolean;
		/** Off where throwing in everything would be a waste, or where another button offers it already. */
		all?: boolean;
		/** Said when there is nothing to choose from. */
		empty: string;
	} = $props();

	let rank = $state<RankId | ''>('');
	let finish = $state<FinishId | ''>('');
	let limit = $state(STEP);
	const matching = $derived(
		stock
			.filter(({ key }) => {
				const printing = parseKey(key);
				return printing && (!rank || printing.card.rank === rank) && (!finish || printing.finish === finish);
			})
			.sort((a, b) => byWorth(a.key, b.key))
	);
	const chosen = $derived(total(picked(picks, stock)));
	const uid = $props.id();
	const set = (key: CardKey, count: number) => (picks = { ...picks, [key]: count });

	/** Replaces the choice with the cheapest cards among those on show. */
	export function fill(enough: (points: number) => boolean) {
		picks = cheapest(matching, enough);
	}
	const addAll = () =>
		(picks = { ...picks, ...Object.fromEntries(matching.map(({ key, count }) => [key, count])) });
</script>

{#if stock.length}
	<div class="fodder">
		<div class="fodder-tools">
			{#if filters}
				<label>
					<span>Bậc</span>
					<select bind:value={rank} onchange={() => (limit = STEP)}>
						<option value="">Mọi bậc</option>
						{#each RANKS as { id, name } (id)}<option value={id}>{name}</option>{/each}
					</select>
				</label>
				<label>
					<span>Kiểu in</span>
					<select bind:value={finish} onchange={() => (limit = STEP)}>
						<option value="">Mọi kiểu</option>
						{#each FINISHES as { id, name } (id)}<option value={id}>{name}</option>{/each}
					</select>
				</label>
			{/if}
			{#if all}<Button variant="outline" disabled={disabled || !matching.length} onclick={addAll}>
					Bỏ hết {total(matching)} thẻ này
				</Button>{/if}
			{#if chosen}<Button variant="outline" {disabled} onclick={() => (picks = {})}>Lấy ra hết</Button>{/if}
		</div>
		<ul class="fodder-grid" aria-label="Bản trùng">
			{#each matching.slice(0, limit) as { key, count } (key)}
				{@const { card, finish: printing } = parseKey(key)!}
				{@const taken = Math.min(picks[key] ?? 0, count)}
				<li class:taken={taken > 0}>
					<button
						type="button"
						class="fodder-card"
						disabled={disabled || taken >= count}
						aria-label={`Bỏ vào ${fullName(key)}`}
						aria-describedby={`${uid}-${key}`}
						onclick={() => set(key, taken + 1)}
					>
						<GachaCard {card} finish={printing} />
					</button>
					<span class="fodder-count" id={`${uid}-${key}`}>
						<span class="sr-only">Đã bỏ</span>{taken}/{count}
					</span>
					<span class="fodder-name">
						{card.name}<small>
							{card.rank}{printing === 'plain' ? '' : `, ${finishName(key)}`}{points
								? `, ${cardPoints(key).toLocaleString('vi-VN')} điểm`
								: ''}
						</small>
					</span>
					<span class="fodder-steps">
						{#if taken}<button
								type="button"
								aria-label={`Lấy bớt ${fullName(key)}`}
								{disabled}
								onclick={() => set(key, taken - 1)}
							>
								<Minus size={16} aria-hidden="true" />
							</button>{/if}
						<button
							type="button"
							aria-label={`Bỏ hết ${count} bản trùng của ${fullName(key)}`}
							disabled={disabled || taken >= count}
							onclick={() => set(key, count)}
						>
							Hết
						</button>
					</span>
				</li>
			{:else}
				<li class="fodder-none">Không có bản trùng nào ở mục này.</li>
			{/each}
		</ul>
		{#if matching.length > limit}
			<Button variant="outline" class="fodder-more" onclick={() => (limit += STEP * 2)}>
				Xem thêm {matching.length - limit} loại
			</Button>
		{/if}
	</div>
{:else}
	<p class="play-empty">{empty}</p>
{/if}
