<!-- What the Christmas event brings, under the roll buttons until it is over. -->
<script lang="ts">
	import { CHRISTMAS, CHRISTMAS_CARDS, isChristmas } from '$lib/domain/christmas';
	import { CARDS } from '$lib/domain/gacha';
	import GachaCard from './GachaCard.svelte';

	let { today }: { today: string } = $props();
	const open = $derived(isChristmas(today));
	const cards = CHRISTMAS_CARDS.flatMap((id) => CARDS.find((card) => card.id === id) ?? []);
</script>

{#if today < CHRISTMAS.until}
	<section class="christmas" aria-labelledby="christmas-title">
		<div class="words">
			<h3 id="christmas-title">Pack Giáng sinh</h3>
			{#if open}
				<p>
					{cards.length} thẻ Giáng sinh dễ ra gấp {CHRISTMAS.boost} thẻ khác cùng rank. Điểm danh mỗi ngày được
					thêm
					{CHRISTMAS.rolls} lượt.
				</p>
				<p class="until">Đến hết ngày 25/12. Sau đó các thẻ này vẫn quay ra được, với tỉ lệ thường.</p>
			{:else}
				<p>
					{cards.length} thẻ mới, tỉ lệ gấp {CHRISTMAS.boost} trong rank, điểm danh thêm {CHRISTMAS.rolls} lượt
					mỗi ngày.
				</p>
				<p class="until">Mở lúc 0 giờ ngày 24/12, đến hết ngày 25/12.</p>
			{/if}
		</div>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex (a strip that scrolls sideways needs the keyboard) -->
		<ul tabindex="0" aria-label="Thẻ trong pack Giáng sinh">
			{#each cards as card (card.id)}
				<li>
					<GachaCard {card} finish="color" />
					<span>{card.name}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.christmas {
		display: grid;
		gap: 1rem;
		width: 100%;
		margin-top: 0.5rem;
		padding: 1.25rem 0 1rem;
		overflow: hidden;
		border-radius: 0.5rem;
		color: #fffaf0;
		background:
			radial-gradient(circle at 58% 9%, #fff9 0 2px, transparent 3px),
			radial-gradient(circle at 71% 5%, #fff8 0 1.5px, transparent 2.5px),
			radial-gradient(circle at 84% 10%, #fff9 0 2px, transparent 3px),
			radial-gradient(circle at 95% 6%, #fff8 0 1.5px, transparent 2.5px), #a3231c;
	}

	.words {
		display: grid;
		gap: 0.25rem;
		max-width: 60ch;
		padding-inline: 1.25rem;
		line-height: 1.5;
	}

	.christmas h3 {
		margin: 0;
		font-family: var(--font-serif);
		font-size: 1.5rem;
		font-weight: 700;
		color: #ffd873;
	}

	.until {
		font-size: 0.875rem;
		color: #ffe3d8;
	}

	ul {
		display: flex;
		gap: 0.75rem;
		margin: 0;
		padding: 0.25rem 1.25rem 0.5rem;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scrollbar-width: thin;
		scrollbar-color: #ffd87399 transparent;
		list-style: none;
	}

	ul:focus-visible {
		outline: 3px solid #ffc83d;
		outline-offset: -3px;
	}

	li {
		display: grid;
		flex: 0 0 7rem;
		align-content: start;
		gap: 0.375rem;
		font-size: 0.8125rem;
		font-weight: 600;
		line-height: 1.3;
		text-align: center;
		text-wrap: balance;
	}
</style>
