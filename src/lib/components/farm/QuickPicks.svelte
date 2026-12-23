<!-- A few likely cards to start with, so the first step does not need a window of its own. -->
<script lang="ts" module>
	import type { CardKey } from '$lib/domain/farm/types';

	export type QuickPick = { key: CardKey; note: string; plus?: number };
</script>

<script lang="ts">
	import { parseKey } from '$lib/domain/farm/cards';
	import GachaCard from '../gacha/GachaCard.svelte';

	let { title, picks, onpick }: { title: string; picks: QuickPick[]; onpick: (key: CardKey) => void } =
		$props();
	const uid = $props.id();
</script>

{#if picks.length}
	<section class="quick" aria-labelledby={uid}>
		<h3 id={uid}>{title}</h3>
		<ul>
			{#each picks as { key, note, plus = 0 } (key)}
				{@const { card, finish } = parseKey(key)!}
				<li>
					<button type="button" onclick={() => onpick(key)}>
						<GachaCard {card} {finish} />
						{#if plus}<span class="plus-tag">+{plus}</span>{/if}
						<span class="name">{card.name}<small>{note}</small></span>
					</button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.quick {
		display: grid;
		gap: 0.75rem;
		width: 100%;
	}

	.quick h3 {
		justify-content: center;
		text-align: center;
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 1rem 0.75rem;
	}

	li {
		width: clamp(5.5rem, 30%, 6.5rem);
	}

	button {
		position: relative;
		display: grid;
		gap: 0.375rem;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: 0.5rem;
		text-align: center;
		color: inherit;
		background: none;
	}

	button:hover :global(.gacha-card) {
		outline: 3px solid #ffc83d;
		outline-offset: 2px;
		border-radius: 0.375rem;
	}

	.plus-tag {
		position: absolute;
		top: 0.25rem;
		right: 0.25rem;
	}

	.name {
		font-size: 0.875rem;
		font-weight: 600;
		line-height: 1.3;
		text-wrap: balance;
	}

	small {
		display: block;
		font-size: 0.8125rem;
		font-weight: 400;
		color: var(--md-sys-color-on-surface-variant);
	}
</style>
