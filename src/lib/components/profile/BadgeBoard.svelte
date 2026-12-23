<script lang="ts">
	import { Award, Pencil } from '@lucide/svelte';
	import { ACHIEVEMENTS } from '$lib/domain/achievement-list';
	import type { Badge } from '$lib/domain/achievements';
	import BadgeArt from './BadgeArt.svelte';

	let {
		badges,
		pinned,
		isOwn,
		name,
		onOpen
	}: {
		badges: Badge[];
		pinned: Badge[];
		isOwn: boolean;
		name: string;
		/** Opens the book with every badge, at this one if there is one. */
		onOpen: (id?: string) => void;
	} = $props();
	const earned = $derived(badges.filter(({ level }) => level).length);
</script>

<section class="badge-board" aria-labelledby="badge-board-title">
	<header>
		<h2 id="badge-board-title" class="board-title"><Award size={20} aria-hidden="true" />Huy hiệu</h2>
		<button type="button" class="board-edit" onclick={() => onOpen()}>
			{#if isOwn}<Pencil size={16} aria-hidden="true" />Sửa{:else}Xem{/if}
			<span class="badge-total">{earned}/{ACHIEVEMENTS.length}</span>
			<span class="sr-only">huy hiệu đã mở</span>
		</button>
	</header>
	<div class="badge-frame">
		{#if pinned.length}
			<ul class="pinned-badges">
				{#each pinned as badge (badge.achievement.id)}
					<li>
						<button type="button" onclick={() => onOpen(badge.achievement.id)}>
							<BadgeArt {badge} />
							<strong>{badge.achievement.name}</strong>
							<small>{badge.tier?.name}</small>
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="badge-empty">{isOwn ? 'Bạn' : name} chưa mở huy hiệu nào. Ăn một bữa cùng nhóm là có ngay.</p>
		{/if}
	</div>
</section>
