<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { ArrowUpRight, ArrowDownLeft, QrCode, ChevronDown, CircleAlert } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import Avatar from '../Avatar.svelte';
	import QrPaymentDialog from '../QrPaymentDialog.svelte';
	import BillDetail from '../BillDetail.svelte';
	import EmptyState from '../EmptyState.svelte';
	import SettlementBreakdown from './SettlementBreakdown.svelte';
	import type {
		AppState,
		LedgerEntry,
		Member,
		SettlementFlowPreference,
		SettlementFlowUpdate
	} from '$lib/domain/types';
	import type { RunCommand } from '$lib/client/types';
	import { currency, dateLabel, cancelledEntryIds, pairBalance } from '$lib/domain/ledger';
	let {
		appState,
		actor,
		run,
		busy,
		groupId,
		flowPreference,
		onFlowPreferenceChange,
		onEditAccount,
		onSimulateMember
	}: {
		appState: AppState;
		actor: string;
		run: RunCommand;
		busy: boolean;
		groupId: string;
		flowPreference?: SettlementFlowPreference;
		onFlowPreferenceChange?: (change: SettlementFlowUpdate) => void;
		onEditAccount?: () => void;
		onSimulateMember?: (id: string) => void;
	} = $props();
	let filter = $state('all');
	let expanded = $state<string[]>([]);
	let historyExpanded = $state<string[]>([]);
	let billOpen = $state(false);
	let selectedBillId = $state('');
	const selectedBill = $derived(appState.bills.find((bill) => bill.id === selectedBillId));
	let qrOpen = $state(false);
	let qrRecipientId = $state('');
	const currentMember = $derived(appState.members.find((member) => member.id === actor));
	const isAdmin = $derived(currentMember?.active && currentMember.role === 'admin');
	const account = $derived(
		onSimulateMember
			? currentMember
			: (appState.members.find((member) => member.id === page.url.searchParams.get('member')) ??
					currentMember)
	);
	const accountId = $derived(account?.id ?? actor);
	const isOwnAccount = $derived(accountId === actor);
	const subject = $derived(isOwnAccount ? 'Bạn' : (account?.name ?? 'Thành viên'));
	const canManage = $derived(!onSimulateMember && !!currentMember?.active && (isOwnAccount || !!isAdmin));
	let openedAccount = '';
	let openedRecipient = '';
	let billWasOpen = false;
	$effect(() => {
		if (billWasOpen && !billOpen) historyExpanded = [];
		billWasOpen = billOpen;
	});
	$effect(() => {
		if (openedAccount !== accountId) {
			openedAccount = accountId;
			openedRecipient = '';
			filter = 'all';
			expanded = [];
			historyExpanded = [];
			qrOpen = false;
			qrRecipientId = '';
			billOpen = false;
			selectedBillId = '';
		}
		const to = onSimulateMember ? null : page.url.searchParams.get('to');
		if (to && to !== openedRecipient) {
			openedRecipient = to;
			expanded = [...new Set([...expanded, to])];
			untrack(() => {
				void openQr(to);
			});
		}
	});
	const pairs = $derived(
		appState.members
			.filter((m) => m.id !== accountId)
			.map((member) => ({ member, balance: pairBalance(appState.ledger, accountId, member.id) }))
	);
	const visible = $derived(
		pairs
			.filter((p) => (filter === 'all' ? p.member.active : filter === 'owe' ? p.balance > 0 : p.balance < 0))
			.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance))
	);
	const owed = $derived(pairs.reduce((s, p) => s + Math.max(0, -p.balance), 0));
	const owing = $derived(pairs.reduce((s, p) => s + Math.max(0, p.balance), 0));
	const emptyState = $derived.by(() => {
		if (filter === 'owe') return { title: 'Không có nợ', description: `${subject} không nợ ai.` };
		if (filter === 'owed')
			return {
				title: 'Không có nợ',
				description: `Không có ai đang nợ ${isOwnAccount ? 'bạn' : (account?.name ?? 'thành viên này')}.`
			};
		if (!pairs.length)
			return { title: 'Chưa có thành viên khác', description: 'Nhóm chưa có thành viên nào khác.' };
		return {
			title: 'Chưa có thành viên đang hoạt động',
			description: 'Không có thành viên nào khác đang hoạt động trong nhóm.'
		};
	});
	function unsettledEntryCount(entries: LedgerEntry[], balance: number) {
		let running = 0;
		for (let index = 0; index < entries.length; index++) {
			const entry = entries[index];
			const direction = entry.from === accountId ? 1 : -1;
			running += direction * (entry.type === 'debt' ? 1 : -1) * entry.amount;
			if (running === balance) return index + 1;
		}
		return entries.length;
	}
	async function changeAccount(id: string) {
		if (busy) return;
		if (onSimulateMember) {
			onSimulateMember(id);
			return;
		}
		const url = new URL(page.url.href);
		if (id === actor) url.searchParams.delete('member');
		else url.searchParams.set('member', id);
		url.searchParams.delete('to');
		await goto(url.pathname + url.search, { replace: true, reset: false });
	}
	function toggleHistory(id: string) {
		expanded = expanded.includes(id) ? expanded.filter((item) => item !== id) : [...expanded, id];
	}
	function qrDisabledReason(member: Member) {
		if (!canManage) return 'Chỉ quản trị viên nhóm được thanh toán thay người khác.';
		if (busy) return 'Đang xử lý giao dịch. Vui lòng chờ.';
		if (!member.active) return 'Thành viên chưa được kích hoạt trong nhóm.';
		if (!member.bankCode || !member.bankAccount)
			return `${member.name} chưa cập nhật đầy đủ thông tin ngân hàng.`;
		return '';
	}
	function openQr(to: string) {
		if (!canManage || busy || !account) return;
		const person = appState.members.find((member) => member.id === to);
		const amount = pairBalance(appState.ledger, accountId, to);
		if (!person?.active || !person.bankCode || !person.bankAccount || amount <= 0) return;
		qrRecipientId = to;
		qrOpen = true;
	}
</script>

<div class="page-heading balances-heading">
	<div>
		<h1>{isOwnAccount ? 'Tài khoản của bạn' : `Tài khoản của ${account?.name}`}</h1>
		{#if !isOwnAccount}<p>
				{canManage
					? 'Bạn có thể thanh toán thay thành viên này với quyền quản trị viên nhóm.'
					: 'Chế độ chỉ xem. Bạn có thể xem số dư và lịch sử của thành viên này.'}
			</p>{/if}
	</div>
	<label class="balance-account-picker"
		><span>Xem tài khoản</span>
		<select
			aria-label="Xem tài khoản"
			value={accountId}
			disabled={busy}
			onchange={(event) => void changeAccount(event.currentTarget.value)}
		>
			{#each appState.members.filter((member) => member.active) as member}<option value={member.id}
					>{member.name}{member.id === actor ? ' (Bạn)' : ''}</option
				>{/each}
		</select>
	</label>
</div>
{#if onEditAccount && isOwnAccount && account && (!account.bankCode.trim() || !account.bankAccount.trim())}
	<div class="notice bank-account-notice" role="status">
		<CircleAlert size={20} aria-hidden="true" />
		<div>
			<strong>Bạn chưa điền thông tin ngân hàng</strong>
			<p>Cập nhật ngân hàng và số tài khoản để mọi người có thể chuyển tiền cho bạn qua mã QR.</p>
		</div>
		<Button variant="outline" onclick={onEditAccount}>Cập nhật ngay</Button>
	</div>
{/if}
<div class="stat-grid balance-stat-grid">
	<div class="stat-card">
		<div class="stat-label">{subject} đang nợ <ArrowUpRight size={19} /></div>
		<strong class="loss-amount">{currency(owing)}</strong><span class="stat-foot"
			>{pairs.filter((p) => p.balance > 0).length} khoản cần thanh toán</span
		>
	</div>
	<div class="stat-card">
		<div class="stat-label">{subject} đang bị nợ <ArrowDownLeft size={19} /></div>
		<strong class="owed-amount">{currency(owed)}</strong><span class="stat-foot"
			>{pairs.filter((p) => p.balance < 0).length} người đang nợ {isOwnAccount ? 'bạn' : account?.name}</span
		>
	</div>
</div>
<SettlementBreakdown
	{appState}
	{accountId}
	{subject}
	preference={flowPreference}
	onPreferenceChange={onFlowPreferenceChange}
	simulation={!!onSimulateMember}
	onBillClick={(id) => {
		selectedBillId = id;
		billOpen = true;
	}}
/>
<section class="panel">
	<div class="filter-toolbar">
		<div class="segmented-control">
			<button class:active={filter === 'all'} onclick={() => (filter = 'all')}>Tất cả</button><button
				class:active={filter === 'owe'}
				onclick={() => (filter = 'owe')}>Nợ ({pairs.filter((p) => p.balance > 0).length})</button
			><button class:active={filter === 'owed'} onclick={() => (filter = 'owed')}
				>Bị nợ ({pairs.filter((p) => p.balance < 0).length})</button
			>
		</div>
	</div>
	{#each visible as pair (pair.member.id)}<div class="counterpart" class:owing={pair.balance > 0}>
			<div class="counterpart-main">
				<button
					type="button"
					class="counterpart-row-toggle"
					aria-label={`Xem lịch sử với ${pair.member.name}`}
					aria-expanded={expanded.includes(pair.member.id)}
					aria-controls={`history-${pair.member.id}`}
					onclick={() => toggleHistory(pair.member.id)}
				></button>
				<Avatar member={pair.member} />
				<div class="counterpart-name" title={pair.member.name}>
					<strong>{pair.member.name}</strong>
				</div>
				<div class="counterpart-amount">
					<small
						>{pair.balance > 0
							? `${subject} đang nợ`
							: pair.balance < 0
								? `${subject} đang bị nợ`
								: 'Không còn nợ'}</small
					><strong class:loss-amount={pair.balance > 0} class:owed-amount={pair.balance < 0}
						>{currency(Math.abs(pair.balance))}</strong
					>
				</div>
				<div class="counterpart-actions">
					{#if !onSimulateMember && pair.balance > 0}{@const reason = qrDisabledReason(pair.member)}
						<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users need to focus the disabled button's reason.) -->
						<span
							class="qr-button-with-tooltip"
							role="group"
							tabindex={reason ? 0 : undefined}
							aria-label={reason ? `Mã QR · ${pair.member.name}` : undefined}
							aria-describedby={reason ? `qr-reason-${pair.member.id}` : undefined}
							><Button variant="outline" disabled={!!reason} onclick={() => openQr(pair.member.id)}
								><QrCode size={16} /> Mã QR</Button
							>{#if reason}<span class="qr-disabled-tooltip" role="tooltip" id={`qr-reason-${pair.member.id}`}
									>{reason}</span
								>{/if}</span
						>{/if}<span
						class="collapse-chevron"
						class:expanded={expanded.includes(pair.member.id)}
						aria-hidden="true"><ChevronDown size={18} /></span
					>
				</div>
			</div>
			{#if expanded.includes(pair.member.id)}{@const cancelled = cancelledEntryIds(
					appState.ledger
				)}{@const allEntries = [...appState.ledger]
					.filter(
						(e) =>
							e.source !== 'settlement' &&
							!cancelled.has(e.id) &&
							((e.from === accountId && e.to === pair.member.id) ||
								(e.to === accountId && e.from === pair.member.id))
					)
					.sort((a, b) => b.date.localeCompare(a.date))}{@const initialCount = unsettledEntryCount(
					allEntries,
					pair.balance
				)}{@const showAll = historyExpanded.includes(pair.member.id)}{@const entries = showAll
					? allEntries
					: allEntries.slice(0, initialCount)}
				<div class="counterpart-history" id={`history-${pair.member.id}`}>
					{#each entries as entry}{@const isPayment = entry.type === 'payment'}{@const bill =
							entry.source === 'bill'
								? appState.bills.find((bill) => bill.id === entry.reference)
								: undefined}
						<div class="counterpart-history-entry" class:counterpart-bill-entry={!!bill}>
							{#if bill}<button
									type="button"
									class="counterpart-bill-toggle"
									aria-label={`Xem hóa đơn ${bill.description}`}
									aria-haspopup="dialog"
									onclick={() => {
										selectedBillId = bill.id;
										billOpen = true;
									}}
								></button>{/if}
							<div class="counterpart-history-info">
								<strong>{entry.description || (isPayment ? 'Thanh toán' : 'Khoản nợ')}</strong>
								<small
									>{dateLabel(entry.date)} · {entry.from === accountId
										? `${subject} ${isPayment ? 'đã trả' : 'nợ'} ${pair.member.name}`
										: `${pair.member.name} ${isPayment ? 'đã trả' : 'nợ'} ${
												isOwnAccount ? 'bạn' : account?.name
											}`}</small
								>
							</div>
							<strong
								class="counterpart-history-amount"
								class:loss-amount={isPayment || entry.from === accountId}
								class:owed-amount={!isPayment && entry.to === accountId}>{currency(entry.amount)}</strong
							>
						</div>{/each}{#if !showAll && allEntries.length > initialCount}<button
							type="button"
							class="text-link counterpart-history-more"
							onclick={() => (historyExpanded = [...historyExpanded, pair.member.id])}
							>Xem thêm {allEntries.length - initialCount} mục</button
						>{/if}{#if !allEntries.length}<p class="counterpart-history-empty">
							Chưa có khoản nợ trực tiếp; số dư có thể đến từ tối giản nợ.
						</p>{/if}
				</div>{/if}
		</div>{/each}{#if !visible.length}<EmptyState
			title={emptyState.title}
			description={emptyState.description}
		/>{/if}
</section>
<BillDetail
	bind:open={billOpen}
	bill={selectedBill}
	{appState}
	{actor}
	{run}
	{busy}
	{groupId}
	readOnly={!!onSimulateMember}
/>
<QrPaymentDialog
	bind:open={qrOpen}
	{appState}
	{actor}
	{run}
	{busy}
	payerId={accountId}
	recipientId={qrRecipientId}
/>

<style>
	.owed-amount {
		color: light-dark(#171717, #e6ebe3);
	}
</style>
