<script lang="ts">
	import '$lib/styles/views/badges.css';
	import { counterOf, type Badge } from '$lib/domain/achievements';

	let { badge }: { badge: Badge } = $props();
	/** Drawn by scripts/badge-art: one file for the frames and one per group, so only the groups on show are fetched. */
	const FRAMES = '/badges/frames.svg';
	const tier = $derived(badge.tier?.id ?? 'locked');
	const counter = $derived(counterOf(badge));
</script>

<span class="badge-art" data-group={badge.achievement.group} data-tier={tier}>
	<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
		{#if tier !== 'locked' && tier !== 'bronze'}<use href={`${FRAMES}#behind-${tier}`} />{/if}
		<use href={`${FRAMES}#frame-${badge.achievement.group}`} />
		<use
			href={`/badges/${badge.achievement.group}.svg#${badge.achievement.id}`}
			x="31"
			y="31"
			width="58"
			height="58"
		/>
		{#if tier === 'platinum' || tier === 'diamond'}<use href={`${FRAMES}#front-${tier}`} />{/if}
	</svg>
	{#if counter}<span class="badge-counter">{counter}</span>{/if}
</span>
