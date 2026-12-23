<script lang="ts">
	import { ChevronLeft, ChevronRight, Flame, PawPrint } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import {
		FIRST_CHECK_IN_BONUS,
		MAKEUP_ROLLS,
		STREAK_REWARDS,
		nextReward,
		streakOn
	} from '$lib/domain/check-in';
	import { daysInMonth } from '$lib/domain/calendar';
	import { CHRISTMAS, isChristmas } from '$lib/domain/christmas';

	let { store }: { store: GachaStore } = $props();
	const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

	/** Months away from the current one, so the calendar follows the date past midnight. */
	let monthOffset = $state(0);
	let earned = $state(0);
	let busy = $state(false);
	let error = $state('');
	const checked = $derived(new Set(store.state.checkIns));
	const streak = $derived(streakOn(store.state.checkIns, store.today));
	const reward = $derived(nextReward(store.state, store.today));
	/** Days of the current seven-day cycle already collected. */
	const collected = $derived(
		streak === 0 || (store.due && streak % STREAK_REWARDS.length === 0)
			? 0
			: ((streak - 1) % STREAK_REWARDS.length) + 1
	);
	const month = $derived.by(() => {
		const index = Number(store.today.slice(0, 4)) * 12 + Number(store.today.slice(5, 7)) - 1 + monthOffset;
		const year = Math.floor(index / 12);
		const number = (index % 12) + 1;
		const key = `${year}-${String(number).padStart(2, '0')}`;
		const days = Array.from({ length: daysInMonth(year, number) }, (_, i) => ({
			day: i + 1,
			date: `${key}-${String(i + 1).padStart(2, '0')}`
		}));
		return {
			label: `Tháng ${number}/${year}`,
			leading: (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7,
			days,
			count: days.filter(({ date }) => checked.has(date)).length
		};
	});
	async function submit() {
		busy = true;
		error = '';
		try {
			earned = await store.checkIn();
			monthOffset = 0;
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Chưa điểm danh được. Vui lòng thử lại.';
		} finally {
			busy = false;
		}
	}
</script>

<section class="panel checkin-panel" aria-labelledby="checkin-title">
	<div class="panel-heading">
		<h2 id="checkin-title">Điểm danh hằng ngày</h2>
		<span class="gacha-pill" class:active={streak > 0}>
			<Flame size={16} aria-hidden="true" />{streak} ngày liên tiếp
		</span>
	</div>
	<div class="gacha-panel-body">
		<ol class="checkin-track" aria-label="Lượt quay thưởng theo chuỗi 7 ngày">
			{#each STREAK_REWARDS as rolls, index}
				<li class:done={index < collected} class:next={store.due && index === collected}>
					<small>Ngày {index + 1}</small><strong>+{rolls}</strong>
				</li>
			{/each}
		</ol>
		<Button class="checkin-button" disabled={!store.due || busy} onclick={submit}>
			<PawPrint aria-hidden="true" />
			{store.due ? `Điểm danh, nhận ${reward} lượt quay` : 'Hôm nay đã điểm danh'}
		</Button>
		<p class="gacha-note" role="status">
			{#if error}
				<span class="validation-error">{error}</span>
			{:else if earned && !store.due}
				Đã nhận {earned} lượt quay.
			{:else if !store.state.checkIns.length}
				Lần đầu điểm danh được tặng thêm {FIRST_CHECK_IN_BONUS} lượt.
			{:else if store.due}
				Bỏ một ngày là chuỗi tính lại từ đầu.
			{:else}
				Ngày mai quay lại nhận tiếp nhé.
			{/if}
		</p>
		{#if isChristmas(store.today)}<p class="farm-note">
				Giáng sinh tặng thêm {CHRISTMAS.rolls} lượt quay mỗi ngày điểm danh, đến hết ngày 25/12.
			</p>{/if}
		{#if store.state.makeup?.some((day) => day.slice(0, 7) === store.today.slice(0, 7))}<p class="farm-note">
				Bạn điểm danh trước khi bản Giáng sinh kịp lên, nên đã được bù {CHRISTMAS.rolls} lượt và đền thêm {MAKEUP_ROLLS}
				lượt.
			</p>{/if}
		<div class="checkin-month">
			<Button variant="ghost" size="icon-sm" aria-label="Tháng trước" onclick={() => monthOffset--}>
				<ChevronLeft />
			</Button>
			<strong>{month.label}</strong>
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label="Tháng sau"
				disabled={monthOffset >= 0}
				onclick={() => monthOffset++}
			>
				<ChevronRight />
			</Button>
			<span>{month.count}/{month.days.length} ngày</span>
		</div>
		<div class="checkin-weekdays" aria-hidden="true">
			{#each WEEKDAYS as day}<span>{day}</span>{/each}
		</div>
		<ol class="checkin-calendar" aria-label={`Lịch điểm danh ${month.label}`}>
			{#each month.days as { day, date }, index (date)}
				<li
					class:checked={checked.has(date)}
					class:today={date === store.today}
					class:future={date > store.today}
					style:grid-column-start={index === 0 ? month.leading + 1 : undefined}
					aria-current={date === store.today ? 'date' : undefined}
				>
					{#if checked.has(date)}<PawPrint size={17} aria-hidden="true" /><span class="sr-only">
							{day}, đã điểm danh
						</span>{:else}{day}{/if}
				</li>
			{/each}
		</ol>
	</div>
</section>
