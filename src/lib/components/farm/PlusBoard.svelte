<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { Button } from '$lib/components/ui/button';
	import { medalGoal, medalRank, plusRanking } from '$lib/domain/farm/smash';
	import type { Member } from '$lib/domain/types';
	import Avatar from '../Avatar.svelte';
	import PlusMedal from './PlusMedal.svelte';

	let {
		people,
		actor,
		memberOf
	}: {
		/** Everyone with a farm, the member included. */
		people: { uid: string; best: number }[];
		actor: string;
		memberOf: (uid: string) => Member | undefined;
	} = $props();

	const TOP = 10;
	let all = $state(false);
	const best = $derived(people.find(({ uid }) => uid === actor)?.best ?? 0);
	const rank = $derived(medalRank(best));
	const goal = $derived(medalGoal(rank));
	const ranking = $derived(plusRanking(people));
	const shown = $derived(all ? ranking : ranking.filter(({ uid }, index) => index < TOP || uid === actor));
</script>

<section class="plus-board" aria-label="Cấp cộng">
	<div class="medal-card">
		<PlusMedal {rank} size={72} />
		<div>
			<h3>{rank ? `Búa Vô Cực, bậc ${rank}` : 'Búa Vô Cực'}</h3>
			<p class="play-note">
				{best ? `Bạn từng đập lên +${best}.` : 'Bạn chưa đập con nào lên cấp.'}
				Đập lên +{goal} là được bậc {rank + 1}{rank
					? ', và cứ gấp đôi lại thêm một bậc, không có bậc cuối'
					: ''}.
			</p>
		</div>
	</div>
	{#if ranking.length > 1}
		<div class="plus-ranking">
			<h3 id="plus-ranking">Cấp cộng cao nhất</h3>
			<ol aria-labelledby="plus-ranking">
				{#each shown as { uid, best, place } (uid)}
					{@const step = medalRank(best)}
					<li class:me={uid === actor}>
						<span class="place number"><span class="sr-only">Hạng</span> {place}</span>
						<Avatar member={memberOf(uid)} size="small" />
						<strong>
							{memberOf(uid)?.name ?? 'Người đã rời nhóm'}{#if uid === actor}{' '}<small>(bạn)</small>{/if}
						</strong>
						{#if step}<PlusMedal rank={step} size={28} /><span class="sr-only">
								Búa Vô Cực bậc {step},
							</span>{/if}
						{#if best}<span class="plus-tag">+{best}</span>{:else}<small>Chưa đập</small>{/if}
					</li>
				{/each}
			</ol>
			{#if all || shown.length < ranking.length}
				<Button variant="outline" aria-expanded={all} onclick={() => (all = !all)}>
					{all ? 'Thu gọn' : `Xem cả xóm (${ranking.length})`}
				</Button>
			{/if}
		</div>
	{/if}
</section>
