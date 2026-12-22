<script lang="ts">
	import type { GachaCard } from '$lib/domain/gacha';
	import { currency } from '$lib/domain/ledger';
	import type { Meal } from '$lib/domain/meals';
	import type { GachaProfile } from '$lib/domain/showcase';
	import type { Member } from '$lib/domain/types';
	import Avatar from '../Avatar.svelte';

	let {
		member,
		profile,
		meals,
		cover
	}: {
		member: Member;
		profile: GachaProfile | null;
		meals: Meal[];
		/** The first hung dog also poses behind the avatar. */
		cover?: GachaCard;
	} = $props();
	const spent = $derived(meals.reduce((sum, { amount }) => sum + amount, 0));
</script>

<section class="member-badge" aria-labelledby="badge-name">
	<span class="badge-strap" aria-hidden="true"></span>
	<div class="badge-body">
		<div class="badge-cover">
			{#if cover}<img src={`/gacha/${cover.id}.webp`} alt="" width="360" height="480" />{/if}
			<Avatar {member} size="large" />
		</div>
		<h2 id="badge-name">{member.name}</h2>
		<p class="badge-role">{member.role === 'admin' ? 'Quản trị viên' : 'Thành viên'}</p>
		<dl>
			<div>
				<dt>Đã điểm danh</dt>
				<dd>{profile ? `${profile.checkInDays} ngày` : '…'}</dd>
			</div>
			<div class="badge-streak">
				<dt>Chuỗi điểm danh</dt>
				<dd>{profile?.streak ?? '…'}</dd>
			</div>
			<div class="badge-cards">
				<dt>Thẻ sưu tập</dt>
				<dd>{profile ? `${profile.owned}/${profile.total}` : '…'}</dd>
			</div>
		</dl>
		<p class="badge-note">
			{#if meals.length}Đã ăn cùng nhóm <strong>{meals.length} bữa</strong>, hết
				<strong>{currency(spent)}</strong>.{:else}Chưa ăn bữa nào cùng nhóm.{/if}
		</p>
	</div>
</section>
