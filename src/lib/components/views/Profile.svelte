<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import type { RunCommand } from '$lib/client/types';
	import { RECENT_MEALS, memberMeals } from '$lib/domain/meals';
	import { gachaProfile, hungCards, ownedDogs, type GachaProfile } from '$lib/domain/showcase';
	import type { AppState } from '$lib/domain/types';
	import BillDetail from '../BillDetail.svelte';
	import DogBoard from '../profile/DogBoard.svelte';
	import MealReceipts from '../profile/MealReceipts.svelte';
	import MemberBadge from '../profile/MemberBadge.svelte';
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

	let visited = $state.raw<GachaProfile | null>(null);
	let visitError = $state('');
	let attempt = $state(0);
	const profile = $derived(isOwn ? (store.ready ? gachaProfile(store.state, store.today) : null) : visited);
	const error = $derived(isOwn ? store.error : visitError);
	const hung = $derived(profile ? hungCards(profile.showcase) : []);

	$effect(() => {
		void attempt;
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

	let editing = $state(false);
	let billOpen = $state(false);
	let billId = $state('');
	const bill = $derived(appState.bills.find(({ id }) => id === billId));

	function visit(id: string) {
		void goto(id === actor ? '/profile' : `/profile?member=${encodeURIComponent(id)}`);
	}
	function retry() {
		if (isOwn) void store.load();
		else attempt += 1;
	}
</script>

<div class="page-heading profile-heading">
	<div>
		<h1>Trang cá nhân</h1>
		<p>Chó đã treo và những bữa ăn gần nhất.</p>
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
			<MemberBadge {member} {profile} {meals} cover={hung[0]?.card} />
			<div class="profile-boards">
				<DogBoard
					{hung}
					{isOwn}
					name={member.name}
					ready={!!profile}
					{error}
					canPick={isOwn && ownedDogs(store.state).length > 0}
					onEdit={() => (editing = true)}
					onRetry={retry}
				/>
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
		</div>
	</div>
	{#if isOwn}<ShowcaseEditor bind:open={editing} {store} />{/if}
	<BillDetail bind:open={billOpen} {bill} {appState} {actor} {run} {busy} {groupId} />
{:else}
	<div class="empty-state">
		<h2>Không tìm thấy thành viên</h2>
		<p>Người này không có trong nhóm đang chọn.</p>
		<Button href="/profile">Về trang của bạn</Button>
	</div>
{/if}
