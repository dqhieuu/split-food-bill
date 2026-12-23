<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { X } from '@lucide/svelte';
	import { cardDrag } from '$lib/client/card-drag';
	import { Button } from '$lib/components/ui/button';
	import { GROUPS, type AchievementGroup } from '$lib/domain/achievement-list';
	import {
		BADGE_SLOTS,
		goalOf,
		placeBadge,
		progressLabel,
		toBadgeSlots,
		toggleBadge,
		type Badge,
		type BadgeSlot
	} from '$lib/domain/achievements';
	import Modal from '../Modal.svelte';
	import BadgeArt from './BadgeArt.svelte';

	/** Dropping a pinned badge on the list takes it down. */
	const TAKE_DOWN = -1;
	let {
		open = $bindable(false),
		at,
		badges,
		pinned,
		isOwn,
		name,
		onSave
	}: {
		open: boolean;
		/** Id of the badge to turn to; without one the book opens at the start. */
		at?: string;
		badges: Badge[];
		/** Ids shown on the profile now, left to right. */
		pinned: string[];
		isOwn: boolean;
		name: string;
		onSave: (ids: string[]) => Promise<void>;
	} = $props();
	let slots = $state.raw<BadgeSlot[]>(toBadgeSlots([]));
	let saving = $state(false);
	let error = $state('');
	/** One group at a time keeps a book of four hundred quick to open. */
	let group = $state<AchievementGroup>(GROUPS[0].id);
	let found = $state('');
	let tabs = $state<HTMLElement>();
	let list = $state<HTMLElement>();
	const byId = $derived(new Map(badges.map((badge) => [badge.achievement.id, badge])));
	const chosen = $derived(slots.filter((slot) => slot !== null));
	const full = $derived(chosen.length === BADGE_SLOTS);
	const earnedIn = (some: Badge[]) => some.filter(({ level }) => level).length;
	const chapters = $derived(
		GROUPS.map(({ id, name }) => ({
			id,
			name,
			badges: badges.filter(({ achievement }) => achievement.group === id)
		}))
	);
	const chapter = $derived(chapters.find(({ id }) => id === group) ?? chapters[0]);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			slots = toBadgeSlots(pinned);
			error = '';
			found = at ?? '';
			group = byId.get(found)?.achievement.group ?? GROUPS[0].id;
		});
	});

	/** Turns to the badge the member tapped on the wall: brings it to the middle and hands it the focus. */
	async function reveal(event: Event) {
		if (!found) return;
		event.preventDefault();
		await tick();
		const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
		const target = list?.querySelector<HTMLElement>('[data-found] > *');
		target?.focus({ preventScroll: true });
		target?.scrollIntoView({ block: 'center', behavior });
		const tab = tabs?.querySelector<HTMLElement>('[aria-pressed="true"]');
		if (tabs && tab) tabs.scrollLeft = tab.offsetLeft - (tabs.clientWidth - tab.clientWidth) / 2;
	}

	async function save() {
		if (saving) return;
		saving = true;
		error = '';
		try {
			await onSave(chosen);
			open = false;
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Chưa lưu được huy hiệu.';
		} finally {
			saving = false;
		}
	}
</script>

{#snippet details(badge: Badge)}
	<BadgeArt {badge} />
	<strong>{badge.achievement.name}</strong>
	<span class="badge-goal">{goalOf(badge)}</span>
	<span class="badge-progress">
		{#if badge.next !== null}<i style:--done={Math.min(1, badge.value / badge.next)} aria-hidden="true"
			></i>{/if}
		<small>{progressLabel(badge)}</small>
		<small class="badge-tier">
			{badge.tier?.name ?? 'Chưa mở'}{badge.level && badge.next === null ? ' · tối đa' : ''}
		</small>
	</span>
{/snippet}

<Modal
	bind:open
	title={isOwn ? 'Sổ huy hiệu của bạn' : `Sổ huy hiệu của ${name}`}
	description={isOwn
		? `Đã mở ${earnedIn(badges)}/${badges.length}. Bấm hoặc kéo huy hiệu lên ô trống để treo, tối đa ${BADGE_SLOTS} cái.`
		: `Đã mở ${earnedIn(badges)}/${badges.length} huy hiệu.`}
	wide
	locked={saving}
	onOpenAutoFocus={reveal}
>
	{#if isOwn}
		<ol class="hook-tray badge-tray" aria-label="Huy hiệu đang treo">
			{#each slots as slot, index}
				{@const badge = slot ? byId.get(slot) : undefined}
				<li data-hook={index}>
					<button
						type="button"
						use:cardDrag={{
							enabled: !!slot && !saving,
							onDrop: (to) => {
								if (slot) slots = to === TAKE_DOWN ? toggleBadge(slots, slot) : placeBadge(slots, slot, to);
							}
						}}
						aria-label={badge ? `Gỡ ${badge.achievement.name}` : `Ô ${index + 1} đang trống`}
						aria-disabled={!badge}
						disabled={saving}
						onclick={() => {
							if (slot) slots = toggleBadge(slots, slot);
						}}
					>
						{#if badge}<BadgeArt {badge} /><span class="hook-remove" aria-hidden="true">
								<X size={14} />
							</span>{/if}
					</button>
				</li>
			{/each}
		</ol>
	{/if}
	<div class="showcase-choices badge-book" data-hook={isOwn ? TAKE_DOWN : undefined}>
		{#if isOwn}
			<p class="gacha-note" role="status">
				{full
					? `Đã treo đủ ${BADGE_SLOTS} huy hiệu. Kéo cái khác đè lên để thay.`
					: chosen.length
						? `Đang treo ${chosen.length}/${BADGE_SLOTS} huy hiệu.`
						: 'Để trống hết thì trang tự treo những huy hiệu đẹp nhất.'}
			</p>
		{/if}
		<div class="badge-tabs" role="group" aria-label="Nhóm huy hiệu" bind:this={tabs}>
			{#each chapters as { id, name: title, badges: some } (id)}
				<button
					type="button"
					aria-pressed={id === group}
					onclick={() => {
						group = id;
						found = '';
					}}
				>
					{title}<small>{earnedIn(some)}/{some.length}</small>
				</button>
			{/each}
		</div>
		<ul bind:this={list} aria-label={chapter.name}>
			{#each chapter.badges as badge (badge.achievement.id)}
				{@const id = badge.achievement.id}
				<li data-found={id === found ? '' : undefined}>
					{#if isOwn && badge.level}
						<button
							type="button"
							aria-pressed={slots.includes(id)}
							aria-disabled={full && !slots.includes(id)}
							disabled={saving}
							use:cardDrag={{ enabled: !saving, onDrop: (to) => (slots = placeBadge(slots, id, to)) }}
							onclick={() => (slots = toggleBadge(slots, id))}
						>
							{@render details(badge)}
						</button>
					{:else}
						<div tabindex="-1">{@render details(badge)}</div>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
	{#if isOwn}
		<div class="showcase-actions">
			{#if error}<p class="validation-error" role="alert">{error}</p>{/if}
			<Button variant="outline" disabled={saving} onclick={() => (open = false)}>Huỷ</Button>
			<Button disabled={saving} onclick={save}>{saving ? 'Đang lưu…' : 'Lưu huy hiệu'}</Button>
		</div>
	{/if}
</Modal>
