<script lang="ts">
	import '$lib/styles/views/badges.css';
	import { counterOf, type Badge } from '$lib/domain/achievements';

	let { badge }: { badge: Badge } = $props();
	/** Drawn by scripts/badge-art. One small file holds every badge, so the first one shown fetches them all. */
	const SHEET = '/badges/badges.svg';
	const tier = $derived(badge.tier?.id ?? 'locked');
	const counter = $derived(counterOf(badge));
</script>

<span class="badge-art" data-group={badge.achievement.group} data-tier={tier}>
	<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
		{#if tier !== 'locked' && tier !== 'bronze'}<use href={`${SHEET}#behind-${tier}`} />{/if}
		<use href={`${SHEET}#frame-${badge.achievement.group}`} />
		<use href={`${SHEET}#${badge.achievement.id}`} x="31" y="31" width="58" height="58" />
		{#if tier === 'platinum' || tier === 'diamond'}<use href={`${SHEET}#front-${tier}`} />{/if}
	</svg>
	{#if counter}<span class="badge-counter">{counter}</span>{/if}
</span>
