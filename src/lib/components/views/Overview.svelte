<script lang="ts">
	import { Plus, ArrowRight, Utensils, ChevronRight, ChevronLeft, RotateCcw } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import Avatar from '../Avatar.svelte';
	import BillDetail from '../BillDetail.svelte';
	import CumulativePaymentChart from './CumulativePaymentChart.svelte';
	import SpendingCalendar from './SpendingCalendar.svelte';
	import Recap2026Launcher from '$lib/recap-2026/Recap2026Launcher.svelte';
	import type { AppState } from '$lib/domain/types';
	import type { RunCommand } from '$lib/client/types';
	import {
		currency,
		shortCurrency,
		dateLabel,
		billDateLabel,
		localDate,
		compareBillsByCreatedAt
	} from '$lib/domain/ledger';
	import { spendingWindow, type SpendingGranularity, type SpendingScope } from '$lib/domain/spending';
	let {
		appState,
		actor,
		run,
		busy,
		groupId,
		groupName = ''
	}: {
		appState: AppState;
		actor: string;
		run: RunCommand;
		busy: boolean;
		groupId: string;
		groupName?: string;
	} = $props();
	let detailOpen = $state(false);
	let selectedBillId = $state('');
	const selectedBill = $derived(appState.bills.find((bill) => bill.id === selectedBillId));
	let granularity = $state<SpendingGranularity>('month');
	let scope = $state<SpendingScope>('group');
	let windowOffset = $state(0);
	let calendarMonth = $state(localDate(new Date()).slice(0, 7));
	const names = { day: 'ngày', week: 'tuần', month: 'tháng' };
	// Undone bills stay in the ledger for history but no longer count as spending.
	const liveBills = $derived(appState.bills.filter((bill) => !bill.undoneAt));
	const recentBills = $derived([...liveBills].sort(compareBillsByCreatedAt).slice(0, 6));
	const window = $derived(
		spendingWindow(liveBills, granularity, windowOffset, undefined, scope === 'me' ? actor : undefined)
	);
	const max = $derived(Math.max(1, ...window.buckets.map((bucket) => bucket.value)));
	const shortDate = (key: string) => `${Number(key.slice(8))}/${Number(key.slice(5, 7))}`;
	const bucketLabel = (key: string) =>
		granularity === 'month' ? `T${Number(key.slice(5, 7))}/${key.slice(2, 4)}` : shortDate(key);
	function compactBarValue(value: number) {
		if (value >= 1_000_000_000)
			return `${(value / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}ty`;
		if (value >= 1_000_000)
			return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr`;
		if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
		return String(Math.round(value));
	}
	function changeGranularity(value: SpendingGranularity) {
		granularity = value;
		windowOffset = 0;
	}
</script>

<div class="page-heading">
	<div><h1>Tổng quan</h1></div>
	<div class="button-row">
		<Recap2026Launcher {appState} {actor} {groupName} />
		<Button href="/new-bill" class="primary-action"><Plus size={18} /> Tạo hoá đơn</Button>
	</div>
</div>
<div class="overview-grid">
	<section class="panel spending-panel">
		<div class="panel-heading spending-heading">
			<h2>Chi tiêu theo {names[granularity]}</h2>
			<div class="spending-controls">
				<div class="segmented-control" role="group" aria-label="Phạm vi chi tiêu">
					<button
						class:active={scope === 'group'}
						aria-pressed={scope === 'group'}
						onclick={() => (scope = 'group')}>Cả nhóm</button
					><button class:active={scope === 'me'} aria-pressed={scope === 'me'} onclick={() => (scope = 'me')}
						>Bạn</button
					>
				</div>
				<div class="segmented-control" role="group" aria-label="Đơn vị thời gian chi tiêu">
					{#each ['day', 'week', 'month'] as value}{@const unit = value as SpendingGranularity}<button
							class:active={granularity === unit}
							aria-pressed={granularity === unit}
							onclick={() => changeGranularity(unit)}
							>{unit === 'day' ? 'Ngày' : unit === 'week' ? 'Tuần' : 'Tháng'}</button
						>{/each}
				</div>
			</div>
			<div class="spending-window-controls" role="group" aria-label="Khoảng thời gian chi tiêu">
				<button class="icon-button" aria-label="Khoảng trước" onclick={() => windowOffset++}
					><ChevronLeft size={16} /></button
				>
				<span class="spending-window-label" aria-live="polite"
					>{dateLabel(window.start)} – {dateLabel(window.end)}</span
				>
				<button
					class="icon-button"
					aria-label="Khoảng sau"
					disabled={windowOffset === 0}
					onclick={() => windowOffset--}><ChevronRight size={16} /></button
				>
				{#if windowOffset > 0}<button class="spending-current" onclick={() => (windowOffset = 0)}
						><RotateCcw size={13} aria-hidden="true" />Hiện tại</button
					>{/if}
			</div>
		</div>
		<div
			class="bar-chart"
			role="group"
			aria-label={`Chi tiêu ${scope === 'me' ? 'của bạn' : 'cả nhóm'} theo ${names[granularity]} từ ${dateLabel(window.start)} đến ${dateLabel(window.end)}`}
		>
			<div class="chart-grid-lines">
				<span>{shortCurrency(max)}</span><span>{shortCurrency(max / 2)}</span><span>0 ₫</span>
			</div>
			<div
				class="chart-columns"
				style:grid-template-columns={`repeat(${window.buckets.length}, minmax(0, 1fr))`}
			>
				{#each window.buckets as bucket}
					{#snippet columnContent()}
						<div class="bar-track">
							<div
								class="bar"
								class:today={bucket.current}
								style:height={`${Math.max(bucket.value ? 3 : 0, (bucket.value / max) * 100)}%`}
								title={`${dateLabel(bucket.key)}: ${currency(bucket.value)}`}
							>
								<span class="bar-value"
									><span class="bar-value-full">{currency(bucket.value)}</span><span class="bar-value-compact"
										>{compactBarValue(bucket.value)}</span
									></span
								>
							</div>
						</div>
						<span class:today-label={bucket.current}>{bucketLabel(bucket.key)}</span>
					{/snippet}
					{#if granularity === 'month'}
						<button
							class="chart-column"
							aria-label={`Xem lịch chi tiêu tháng ${Number(bucket.key.slice(5, 7))}/${bucket.key.slice(0, 4)}: ${currency(bucket.value)}`}
							aria-pressed={calendarMonth === bucket.key.slice(0, 7)}
							onclick={() => (calendarMonth = bucket.key.slice(0, 7))}>{@render columnContent()}</button
						>
					{:else}<div class="chart-column">{@render columnContent()}</div>{/if}
				{/each}
			</div>
		</div>
	</section>
	<section class="panel recent-panel">
		<div class="panel-heading">
			<h2>Hóa đơn gần đây</h2>
			<a class="text-link" href="/activity">Xem tất cả <ArrowRight size={15} /></a>
		</div>
		<div class="bill-list">
			{#each recentBills as bill}<button
					class="bill-row"
					onclick={() => {
						selectedBillId = bill.id;
						detailOpen = true;
					}}
				>
					<span class="bill-symbol tone-0"><Utensils size={21} /></span>
					<div class="bill-info">
						<strong>{bill.description}</strong><span
							>{appState.members.find((member) => member.id === bill.organizer)?.name} trả
							<span class="middot">·</span>
							Ăn vào {billDateLabel(bill.date)}</span
						>
					</div>
					<div class="bill-row-right">
						<strong>{currency(bill.total)}</strong>
						<div class="avatar-stack">
							{#each bill.lines.slice(0, 3) as line}<Avatar
									member={appState.members.find((member) => member.id === line.memberId)}
									size="small"
								/>{/each}<small>{bill.lines.length} người</small>
						</div>
					</div>
					<ChevronRight size={16} />
				</button>{:else}<p class="overview-empty">Chưa có hóa đơn.</p>{/each}
		</div>
	</section>
	<SpendingCalendar
		bind:monthKey={calendarMonth}
		bills={liveBills}
		members={appState.members}
		onBillClick={(id) => {
			selectedBillId = id;
			detailOpen = true;
		}}
	/>
	<CumulativePaymentChart members={appState.members} bills={appState.bills} />
</div>
<BillDetail bind:open={detailOpen} bill={selectedBill} {appState} {actor} {run} {busy} {groupId} />
