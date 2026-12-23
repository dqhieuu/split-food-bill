<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { loadMarks } from '$lib/client/farm-marks';
	import type { RunCommand } from '$lib/client/types';
	import { RECENT_MEALS, memberMeals } from '$lib/domain/meals';
	import { memberBadges, pinnedBadges } from '$lib/domain/achievements';
	import { cardStats, type BadgeProfile } from '$lib/domain/card-stats';
	import type { HungCard } from '$lib/domain/check-in';
	import type { Marks } from '$lib/domain/farm/marks';
	import {
		gachaProfile,
		hungCards,
		ownedDogs,
		placeSlot,
		toSlots,
		type DogPrinting,
		type GachaProfile
	} from '$lib/domain/showcase';
	import type { AppState } from '$lib/domain/types';
	import BillDetail from '../BillDetail.svelte';
	import BadgeBoard from '../profile/BadgeBoard.svelte';
	import DogBoard from '../profile/DogBoard.svelte';
	import MealReceipts from '../profile/MealReceipts.svelte';
	import MemberBadge from '../profile/MemberBadge.svelte';
	import PrizedPulls from '../profile/PrizedPulls.svelte';
	import ShowcaseEditor from '../profile/ShowcaseEditor.svelte';

	let {
		appState,
		actor,
		run,
		busy,
		groupId,
		memberId,
		store
	}: {
		appState: AppState;
		actor: string;
		run: RunCommand;
		busy: boolean;
		groupId: string;
		memberId: string;
		store: GachaStore;
	} = $props();

	const isOwn = $derived(memberId === actor);
	const member = $derived(appState.members.find(({ id }) => id === memberId));
	const choices = $derived(
		appState.members
			.filter(({ id, active }) => active || id === memberId)
			.toSorted((a, b) => a.name.localeCompare(b.name, 'vi'))
	);
	const meals = $derived(memberMeals(appState.bills, memberId));

	let visited = $state.raw<(GachaProfile & Partial<BadgeProfile>) | null>(null);
	let visitError = $state('');
	let attempt = $state(0);
	/** Shown at once after a drag, until the server has saved it. */
	let moved = $state.raw<HungCard[] | null>(null);
	let moveError = $state('');
	const profile = $derived(isOwn ? (store.ready ? gachaProfile(store.state, store.today) : null) : visited);
	const error = $derived(isOwn ? store.error : visitError);
	const hung = $derived(profile ? hungCards(moved ?? profile.showcase) : []);

	const badges = $derived(
		profile
			? memberBadges(appState, memberId, isOwn ? cardStats(store.state) : (visited?.cardStats ?? null))
			: []
	);
	const pinned = $derived(pinnedBadges(badges, (isOwn ? store.state.badges : visited?.badges) ?? []));

	$effect(() => {
		void attempt;
		moveError = '';
		visited = null;
		visitError = '';
		if (isOwn || !member?.id) return;
		let stale = false;
		store
			.profileOf(memberId)
			.then((reply) => {
				if (!stale) visited = reply;
			})
			.catch((cause: unknown) => {
				if (!stale) visitError = cause instanceof Error ? cause.message : 'Không tải được thẻ đang treo.';
			});
		return () => {
			stale = true;
		};
	});

	/** Hung dogs that were lost at the farm, for the whole group. Asked once, after the first cards are painted. */
	let marks = $state.raw<Marks>({});
	let asked = false;
	const lost = $derived(new Map(marks[memberId]?.map(({ key, how }) => [key, how])));
	const isLost = ({ card, finish }: DogPrinting) => lost.get(`${card.id}:${finish}`);
	$effect(() => {
		if (asked || !hung.length) return;
		asked = true;
		requestAnimationFrame(() => setTimeout(async () => (marks = await loadMarks(groupId))));
	});

	let editing = $state(false);
	/** The badges are only fetched and drawn once somebody opens the book. */
	let BadgeBook = $state.raw<typeof import('../profile/BadgeBook.svelte').default | null>(null);
	let bookOpen = $state(false);
	let bookAt = $state<string>();
	async function openBook(id?: string) {
		BadgeBook ??= (await import('../profile/BadgeBook.svelte')).default;
		bookAt = id;
		bookOpen = true;
	}
	let billOpen = $state(false);
	let billId = $state('');
	const bill = $derived(appState.bills.find(({ id }) => id === billId));

	function visit(id: string) {
		void goto(id === actor ? '/profile' : `/profile?member=${encodeURIComponent(id)}`);
	}
	async function move(from: number, to: number) {
		const cards = hung.map(({ card, finish }) => ({ cardId: card.id, finish }));
		moved = placeSlot(toSlots(cards), cards[from], to).filter((slot) => slot !== null);
		moveError = '';
		try {
			await store.hang(moved);
		} catch (cause) {
			moveError = cause instanceof Error ? cause.message : 'Chưa lưu được chỗ treo mới.';
		} finally {
			moved = null;
		}
	}
	function retry() {
		if (isOwn) void store.load();
		else attempt += 1;
	}
</script>

<div class="page-heading profile-heading">
	<div>
		<h1>Trang cá nhân</h1>
		<p>Chó đang treo, bữa ăn gần nhất và chó xịn mới quay.</p>
	</div>
	<label class="profile-picker">
		<span>Xem trang của</span>
		<select value={member ? memberId : ''} onchange={(event) => visit(event.currentTarget.value)}>
			{#if !member}<option value="" disabled>Chọn thành viên</option>{/if}
			{#each choices as { id, name } (id)}<option value={id}>
					{id === actor ? `${name} (bạn)` : name}
				</option>{/each}
		</select>
	</label>
</div>

{#if member}
	<div class="profile-stage">
		<div class="profile-layout">
			<MemberBadge {member} {profile} {meals} cover={hung[0]?.card} lost={hung[0] && isLost(hung[0])} />
			<div class="profile-boards">
				<DogBoard
					{hung}
					{isLost}
					{isOwn}
					name={member.name}
					ready={!!profile}
					{error}
					canPick={isOwn && ownedDogs(store.state).length > 0}
					{moveError}
					onMove={isOwn && !moved ? move : undefined}
					onEdit={() => (editing = true)}
					onRetry={retry}
				/>
				{#if profile}<BadgeBoard {badges} {pinned} {isOwn} name={member.name} onOpen={openBook} />{/if}
				<MealReceipts
					meals={meals.slice(0, RECENT_MEALS)}
					{isOwn}
					name={member.name}
					onOpen={(id) => {
						billId = id;
						billOpen = true;
					}}
				/>
			</div>
			{#if profile}<PrizedPulls history={profile.history} {isOwn} name={member.name} />{/if}
		</div>
	</div>
	{#if isOwn}<ShowcaseEditor bind:open={editing} {store} {isLost} />{/if}
	{#if BadgeBook}<BadgeBook
			bind:open={bookOpen}
			at={bookAt}
			{badges}
			pinned={pinned.map(({ achievement }) => achievement.id)}
			{isOwn}
			name={member.name}
			onSave={store.pinBadges}
		/>{/if}
	<BillDetail bind:open={billOpen} {bill} {appState} {actor} {run} {busy} {groupId} />
{:else}
	<div class="empty-state">
		<h2>Không tìm thấy thành viên</h2>
		<p>Người này không có trong nhóm đang chọn.</p>
		<Button href="/profile">Về trang của bạn</Button>
	</div>
{/if}
