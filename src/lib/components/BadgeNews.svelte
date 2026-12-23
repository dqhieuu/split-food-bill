<script lang="ts">
	import { onDestroy } from 'svelte';
	import { X } from '@lucide/svelte';
	import { goto } from '$app/navigation';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { TIERS, memberBadges, type Badge } from '$lib/domain/achievements';
	import { cardStats, newLevels } from '$lib/domain/card-stats';
	import type { AppState } from '$lib/domain/types';
	import BadgeArt from './profile/BadgeArt.svelte';

	/** Badges shown one by one; a longer list ends with one note for the rest. */
	const SINGLES = 4;
	const SHOW_MS = 4500;
	type News = { badges: Badge[]; title: string; text: string; tier: string };

	let { appState, actor, store }: { appState: AppState; actor: string; store: GachaStore } = $props();
	let queue: News[] = [];
	let current = $state.raw<News | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asking = false;
	onDestroy(() => clearTimeout(timer));

	const badges = $derived(store.ready ? memberBadges(appState, actor, cardStats(store.state)) : []);
	$effect(() => {
		const levels = Object.fromEntries(
			badges.filter(({ level }) => level).map(({ achievement, level }) => [achievement.id, level])
		);
		const seen = store.state.badgesSeen ?? {};
		const unseen = newLevels(seen, levels);
		if (asking || !Object.keys(unseen).length) return;
		const earned = badges;
		asking = true;
		// Saved first and shown after, so a badge is announced once however many tabs or devices are open.
		store
			.seeBadges(unseen)
			.then((fresh) =>
				announce(
					earned.filter(({ achievement }) => achievement.id in fresh),
					seen
				)
			)
			.catch(() => {})
			.finally(() => (asking = false));
	});

	function announce(fresh: Badge[], seen: Record<string, number>) {
		const rank = ({ tier }: Badge) => TIERS.findIndex(({ id }) => id === tier?.id);
		const best = fresh.toSorted((a, b) => rank(b) - rank(a));
		const singles = best.length > SINGLES + 1 ? best.slice(0, SINGLES) : best;
		const rest = best.slice(singles.length);
		queue.push(
			...singles.map((badge) => ({
				badges: [badge],
				title: `${seen[badge.achievement.id] ? 'Lên hạng' : 'Nhận huy hiệu'} ${badge.tier?.name}`,
				text: badge.achievement.name,
				tier: badge.tier?.id ?? ''
			}))
		);
		if (rest.length)
			queue.push({
				badges: rest.slice(0, 3),
				title: `Và ${rest.length} huy hiệu khác`,
				text: 'Xem ở trang cá nhân',
				tier: rest[0].tier?.id ?? ''
			});
		if (!current) next();
	}
	function next() {
		clearTimeout(timer);
		current = null;
		if (!queue.length) return;
		// Wait for the member to look, and never cover a dialog or a card being opened.
		const away = document.visibilityState === 'hidden' || document.querySelector('[role="dialog"]');
		timer = setTimeout(away ? next : show, away ? 800 : 250);
	}
	function show() {
		current = queue.shift() ?? null;
		wait();
	}
	function wait() {
		clearTimeout(timer);
		timer = setTimeout(next, SHOW_MS);
	}
	function visit() {
		queue = [];
		next();
		void goto('/profile');
	}
</script>

<div class="badge-news-area" role="status">
	{#if current}
		{#key current}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="badge-news"
				data-tier={current.tier}
				onpointerenter={() => clearTimeout(timer)}
				onpointerleave={wait}
			>
				<button type="button" class="badge-news-open" onclick={visit}>
					<span class="badge-news-art" class:many={current.badges.length > 1}>
						{#each current.badges as badge (badge.achievement.id)}<BadgeArt {badge} />{/each}
					</span>
					<span class="badge-news-text"><small>{current.title}</small><strong>{current.text}</strong></span>
				</button>
				<button type="button" class="badge-news-close" aria-label="Đóng thông báo" onclick={next}>
					<X size={16} />
				</button>
			</div>
		{/key}
	{/if}
</div>
