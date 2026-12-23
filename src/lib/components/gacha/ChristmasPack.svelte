<!-- What the Christmas event brings: all of its cards at once, and which of them are home already. -->
<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { CHRISTMAS, CHRISTMAS_CARDS, isChristmas } from '$lib/domain/christmas';
	import type { GachaState } from '$lib/domain/check-in';
	import { CARDS, cardRate, copiesOf } from '$lib/domain/gacha';
	import GachaCard from './GachaCard.svelte';

	let { today, owned }: { today: string; owned: GachaState['cards'] } = $props();
	const open = $derived(isChristmas(today));
	const cards = CHRISTMAS_CARDS.flatMap((id) => CARDS.find((card) => card.id === id) ?? []);
	const home = $derived(cards.filter(({ id }) => copiesOf(owned[id]) > 0).length);
	const percent = new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: 2 });
</script>

<section class="christmas" aria-labelledby="christmas-title">
	<div class="ribbon">
		<div class="title">
			<h3 id="christmas-title">Pack Giáng sinh</h3>
			<span>{open ? 'Đang mở' : 'Sắp mở'}</span>
		</div>
		<dl>
			<div>
				<dt>thẻ mới</dt>
				<dd>{cards.length}</dd>
			</div>
			<div>
				<dt>cơ hội ra</dt>
				<dd>x{CHRISTMAS.boost}</dd>
			</div>
			<div>
				<dt>lượt mỗi ngày điểm danh</dt>
				<dd>+{CHRISTMAS.rolls}</dd>
			</div>
		</dl>
		<p>
			{#if open}
				Đến hết ngày 25/12, mỗi thẻ này dễ ra gấp {CHRISTMAS.boost} thẻ khác cùng rank. Sau đó vẫn quay ra được,
				với tỉ lệ thường.
			{:else}
				Mở lúc 0 giờ ngày 24/12, đến hết ngày 25/12. Quay từ bây giờ tới lúc đó thì chưa ra được các thẻ này.
			{/if}
		</p>
	</div>
	<p class="home">
		Bạn đã có <strong>{home}/{cards.length}</strong> thẻ. Số dưới tên là tỉ lệ mỗi lượt khi pack mở.
	</p>
	<ul>
		{#each cards as card (card.id)}
			{@const have = copiesOf(owned[card.id]) > 0}
			<li class:have>
				<span class="art">
					<GachaCard {card} finish="color" />
					{#if have}<i><Check size={14} strokeWidth={3.5} aria-hidden="true" /></i>{/if}
				</span>
				<span>{card.name}</span>
				<small>
					{percent.format(cardRate(card, CHRISTMAS.from))}%{#if have}<span class="sr-only">, đã có</span>{/if}
				</small>
			</li>
		{/each}
	</ul>
</section>

<style>
	.christmas {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.875rem;
	}

	.ribbon {
		display: grid;
		gap: 0.75rem;
		padding: 1rem 1.125rem;
		border-radius: 0.625rem;
		color: #fffaf0;
		background: #a3231c;
	}

	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.ribbon h3 {
		margin: 0;
		font-size: 1.375rem;
		line-height: 1.3;
		color: #ffd873;
	}

	.title span {
		padding: 0.125rem 0.625rem;
		border-radius: 1rem;
		font-size: 0.8125rem;
		font-weight: 700;
		white-space: nowrap;
		color: #2a180c;
		background: #ffd873;
	}

	dl {
		display: grid;
		grid-template-columns: auto auto minmax(0, 1fr);
		gap: 0 1.5rem;
		margin: 0;
	}

	dl > div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: flex-end;
	}

	dt {
		font-size: 0.8125rem;
		line-height: 1.35;
	}

	dd {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 800;
		line-height: 1.2;
		font-variant-numeric: tabular-nums;
	}

	.ribbon p {
		font-size: 0.875rem;
		line-height: 1.5;
		color: #ffe3d8;
	}

	.home {
		font-size: 0.875rem;
		line-height: 1.5;
		color: var(--md-sys-color-on-surface-variant);
	}

	.home strong {
		color: var(--md-sys-color-on-surface);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(5.25rem, 1fr));
		gap: 0.75rem 0.625rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		align-content: start;
		justify-items: center;
		gap: 0.125rem;
		font-size: 0.8125rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: center;
		text-wrap: balance;
	}

	.art {
		position: relative;
		width: 100%;
		max-width: 7rem;
		margin-bottom: 0.25rem;
	}

	.art i {
		position: absolute;
		top: -0.3125rem;
		right: -0.3125rem;
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border: 2px solid #fffaf0;
		border-radius: 50%;
		color: #fff;
		background: #315e47;
	}

	small {
		font-size: 0.75rem;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		color: var(--md-sys-color-on-surface-variant);
	}

	/* Three full rows of five, small enough for a laptop. */
	@container farm (min-width: 62rem) {
		ul {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
	}

	@media (max-height: 56rem) {
		@container farm (min-width: 62rem) {
			.art {
				max-width: 4.5rem;
			}
		}
	}
</style>
