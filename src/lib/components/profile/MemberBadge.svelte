<script lang="ts">
	import type { Loss } from '$lib/domain/farm/marks';
	import type { GachaCard } from '$lib/domain/gacha';
	import { currency } from '$lib/domain/ledger';
	import type { Meal } from '$lib/domain/meals';
	import type { GachaProfile } from '$lib/domain/showcase';
	import type { Member } from '$lib/domain/types';
	import Avatar from '../Avatar.svelte';
	import LostMark from './LostMark.svelte';

	let {
		member,
		profile,
		meals,
		cover,
		lost
	}: {
		member: Member;
		profile: GachaProfile | null;
		meals: Meal[];
		/** The first hung dog also poses behind the avatar. */
		cover?: GachaCard;
		/** Set when the member no longer holds that dog. */
		lost?: Loss;
	} = $props();
	const spent = $derived(meals.reduce((sum, { amount }) => sum + amount, 0));
</script>

<section class="member-badge" aria-labelledby="badge-name">
	<span class="badge-strap" aria-hidden="true"></span>
	<div class="badge-body">
		<div class="badge-cover">
			{#if cover}<img src={`/gacha/${cover.id}.webp`} alt="" width="360" height="480" />{/if}
			{#if lost}<div class="badge-lost"><LostMark how={lost} /></div>{/if}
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

<style>
	/* Exactly over the picture, tilt included. */
	.badge-lost {
		position: absolute;
		top: -22%;
		left: -17%;
		width: 92%;
		aspect-ratio: 3 / 4;
		rotate: -8deg;
	}
</style>
