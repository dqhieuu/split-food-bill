<script lang="ts">
	import { Trophy } from '@lucide/svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import { Button } from '$lib/components/ui/button';
	import { GROUPS, type AchievementGroup } from '$lib/domain/achievement-list';
	import { goalOf, progressLabel, type Badge } from '$lib/domain/achievements';
	import { BADGES_PER_DAY } from '$lib/domain/farm/config';
	import BadgeArt from '../profile/BadgeArt.svelte';

	let {
		store,
		badges,
		rewards,
		claimsLeft,
		walletFull,
		onclaim
	}: {
		store: FarmStore;
		badges: Badge[];
		/** Levels reached that the farm has not paid for yet. */
		rewards: number;
		claimsLeft: number;
		walletFull: boolean;
		onclaim: () => void;
	} = $props();
	/** The badges about cards and dogs come first here; the others are one tap away. */
	let group = $state<AchievementGroup>('kennel');
	const shown = $derived(badges.filter(({ achievement }) => achievement.group === group));
</script>

{#if rewards > 0}
	<div class="farm-banner warm">
		<p>
			<Trophy size={18} aria-hidden="true" />
			{claimsLeft && walletFull
				? 'Có thưởng thành tựu chờ nhận, nhưng ví đầy rồi. Tiêu bớt xương đã nhé.'
				: claimsLeft
					? `Có thưởng thành tựu chờ nhận, hôm nay nhận được ${Math.min(rewards, claimsLeft)} cấp.`
					: `Hôm nay nhận đủ ${BADGES_PER_DAY} cấp thành tựu rồi, mai nhận tiếp.`}
		</p>
		{#if claimsLeft && !walletFull}
			<div>
				<Button disabled={store.busy} onclick={onclaim}>
					{store.doing === 'claim' ? 'Đang đếm…' : 'Nhận thưởng'}
				</Button>
			</div>
		{/if}
	</div>
{/if}

<label class="trophy-group">
	<span>Loại thành tựu</span>
	<select bind:value={group}>
		{#each GROUPS as { id, name } (id)}<option value={id}>{name}</option>{/each}
	</select>
</label>

<ul class="trophy-grid">
	{#each shown as badge (badge.achievement.id)}
		<li class:locked={!badge.level}>
			<BadgeArt {badge} />
			<div>
				<strong>{badge.achievement.name}</strong>
				<small>{badge.tier?.name ?? 'Chưa mở'}</small>
				<p>{goalOf(badge)}</p>
				{#if badge.next !== null}
					<div class="farm-bar" aria-hidden="true">
						<i style:--done={Math.min(1, badge.value / badge.next)}></i>
					</div>
				{/if}
				<small>{progressLabel(badge)}</small>
			</div>
		</li>
	{/each}
</ul>
