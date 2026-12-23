<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { X } from '@lucide/svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { TIERS, memberBadges, type Badge } from '$lib/domain/achievements';
	import { cardStats, newLevels } from '$lib/domain/card-stats';
	import type { AppState } from '$lib/domain/types';
	import BadgeArt from './profile/BadgeArt.svelte';

	/**
	 * Levels saved as announced at a time. Small, because a member who leaves halfway through a long first show picks it
	 * up from here next time.
	 */
	const BATCH = 6;
	/** The most levels the Worker takes in one request. */
	const MOST = 200;
	/** More than this many to go is a long show, which moves along faster. */
	const MANY = 8;
	const SHOW_MS = 4000;
	const FAST_MS = 1700;
	const GAP_MS = 150;

	let { appState, actor, store }: { appState: AppState; actor: string; store: GachaStore } = $props();
	let queue: { badge: Badge; title: string }[] = [];
	let current = $state.raw<{ badge: Badge; title: string } | null>(null);
	let left = $state(0);
	/** For screen readers: every badge of a short show, but a long one only once as a whole. */
	let spoken = $state('');
	let long = false;
	let busy = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	const badges = $derived(store.ready ? memberBadges(appState, actor, cardStats(store.state)) : []);
	$effect(() => {
		if (badges.length) untrack(() => void next());
	});

	const rank = ({ tier }: Badge) => TIERS.findIndex(({ id }) => id === tier?.id);
	/** Earned levels nobody has announced yet, best first. */
	function waiting(): Badge[] {
		const levels = Object.fromEntries(
			badges.filter(({ level }) => level).map(({ achievement, level }) => [achievement.id, level])
		);
		const unseen = newLevels(store.state.badgesSeen, levels);
		return badges.filter(({ achievement }) => achievement.id in unseen).sort((a, b) => rank(b) - rank(a));
	}
	const levelsOf = (list: Badge[]) =>
		Object.fromEntries(list.map(({ achievement, level }) => [achievement.id, level]));
	/** Nobody would see it now: another tab is in front, or a dialog or a card being opened is. */
	const away = () => document.visibilityState === 'hidden' || !!document.querySelector('[role="dialog"]');

	/** Shows the next badge, asking for more when there are none at hand. Does nothing while one is on screen. */
	async function next(): Promise<void> {
		if (busy || current) return;
		clearTimeout(timer);
		if (away()) {
			timer = setTimeout(next, 1000);
			return;
		}
		if (!queue.length) {
			const batch = waiting().slice(0, BATCH);
			if (!batch.length) return;
			const seen = store.state.badgesSeen ?? {};
			busy = true;
			try {
				// Saved first and shown after, so no other tab or device announces the same badge again.
				const fresh = await store.seeBadges(levelsOf(batch));
				queue = batch
					.filter(({ achievement }) => achievement.id in fresh)
					.map((badge) => ({
						badge,
						title: `${seen[badge.achievement.id] ? 'Lên hạng' : 'Huy hiệu'} ${badge.tier?.name}`
					}));
			} catch {
				// Tried again with the next change to the group.
				return;
			} finally {
				busy = false;
			}
			// Another tab announced these. Go on with the rest, unless the reply did not even mention them.
			if (!queue.length) {
				if (waiting().some(({ achievement }) => achievement.id in levelsOf(batch))) return;
				return next();
			}
		}
		current = queue.shift() ?? null;
		left = queue.length + waiting().length;
		if (left > MANY && !long) spoken = `Bạn có ${left + 1} huy hiệu mới, xem ở Trang cá nhân.`;
		long ||= left > MANY;
		if (!long && current) spoken = `${current.title}: ${current.badge.achievement.name}`;
		timer = setTimeout(dismiss, long ? FAST_MS : SHOW_MS);
	}
	function dismiss() {
		clearTimeout(timer);
		current = null;
		timer = setTimeout(next, GAP_MS);
	}
	/** Ends the show: everything still waiting counts as announced and stays in the book. */
	async function skip() {
		clearTimeout(timer);
		queue = [];
		current = null;
		if (busy) return;
		busy = true;
		try {
			const rest = waiting();
			for (let start = 0; start < rest.length; start += MOST)
				await store.seeBadges(levelsOf(rest.slice(start, start + MOST)));
		} catch {
			// The rest shows up again another time.
		} finally {
			busy = false;
		}
	}
</script>

<p class="sr-only" role="status">{spoken}</p>
{#if current}
	{#key current}
		<div class="badge-news" data-tier={current.badge.tier?.id}>
			<BadgeArt badge={current.badge} />
			<span class="badge-news-text" aria-hidden="true">
				<small>{current.title}</small>
				<strong>{current.badge.achievement.name}</strong>
			</span>
			<button
				type="button"
				class="badge-news-skip"
				aria-label={left ? `Bỏ qua ${left} huy hiệu còn lại` : 'Đóng thông báo'}
				onclick={left ? skip : dismiss}
			>
				{#if left}Bỏ qua {left}{:else}<X size={16} aria-hidden="true" />{/if}
			</button>
		</div>
	{/key}
{/if}
