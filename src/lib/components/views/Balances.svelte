<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { onMount, untrack } from 'svelte';
	import QRCode from 'qrcode';
	import { ArrowUpRight, ArrowDownLeft, QrCode, ChevronDown, CircleAlert, HandCoins } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Input } from '$lib/components/ui/input';
	import Avatar from '../Avatar.svelte';
	import Modal from '../Modal.svelte';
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
	import {
		vietQrPayload,
		bankNames,
		qrPaymentMessage,
		QUICK_PAYMENT_AMOUNTS,
		quickPaymentLabel,
		canUseQuickPaymentAmount,
		paymentGuides,
		paymentSliderMin,
		paymentSliderStep,
		sanitizePaymentInput,
		snapSliderAmount,
		validatePaymentAmount
	} from '$lib/domain/qr';
	import {
		bankAppsForMember,
		bankTransferLink,
		mobileBankPlatform,
		type BankPlatform
	} from '$lib/domain/bank-apps';
	import { preferences } from '$lib/client/preferences.svelte';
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
	let showPartialPayment = $state(false);
	let qrPayment = $state<{
		id: string;
		totalAmount: number;
		recipient: Member;
		payer: Pick<Member, 'id' | 'name'>;
	} | null>(null);
	let amountInput = $state('');
	let confirmed = $state(false);
	let qrImage = $state('');
	let qrError = $state('');
	let qrStale = $state(false);
	let qrGeneration = 0;
	let qrDebounceTimer: ReturnType<typeof setTimeout> | undefined;
	let mobilePlatform = $state<BankPlatform | null>(null);
	let selectedBankApp = $state('');
	const formatVndInput = (value: number) => new Intl.NumberFormat('vi-VN').format(value);
	onMount(() => {
		mobilePlatform = mobileBankPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
	});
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
			showPartialPayment = false;
			qrPayment = null;
			amountInput = '';
			confirmed = false;
			qrImage = '';
			qrError = '';
			qrStale = false;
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
	const recipient = $derived(qrPayment?.recipient);
	const amountCheck = $derived(qrPayment ? validatePaymentAmount(amountInput, qrPayment.totalAmount) : null);
	const amountError = $derived(amountCheck && 'error' in amountCheck ? amountCheck.error : '');
	const activeAmount = $derived(amountCheck && 'amount' in amountCheck ? amountCheck.amount : null);
	const remainingAfterPayment = $derived(
		qrPayment && activeAmount !== null ? qrPayment.totalAmount - activeAmount : null
	);
	const isPartialPayment = $derived(
		!!qrPayment && activeAmount !== null && activeAmount < qrPayment.totalAmount
	);
	const activeDescription = $derived(
		qrPayment ? qrPaymentMessage(qrPayment.payer.name, { partial: isPartialPayment }) : ''
	);
	const sliderMin = $derived(qrPayment ? paymentSliderMin(qrPayment.totalAmount) : 1);
	const sliderStep = $derived(qrPayment ? paymentSliderStep(qrPayment.totalAmount) : 1);
	const sliderValue = $derived(
		qrPayment ? Math.min(qrPayment.totalAmount, Math.max(sliderMin, activeAmount ?? sliderMin)) : 0
	);
	const sliderGuides = $derived.by(() => {
		if (!qrPayment || qrPayment.totalAmount <= sliderMin) return [];
		const total = qrPayment.totalAmount;
		return paymentGuides(total).map((guide) => ({
			...guide,
			position: ((guide.amount - sliderMin) / (total - sliderMin)) * 100
		}));
	});
	const sliderPercent = $derived(
		qrPayment && qrPayment.totalAmount > sliderMin
			? Math.round(((sliderValue - sliderMin) / (qrPayment.totalAmount - sliderMin)) * 100)
			: 100
	);
	const paidPercent = $derived(
		qrPayment && activeAmount !== null ? Math.round((activeAmount / qrPayment.totalAmount) * 100) : 0
	);
	const availableBankApps = $derived(
		mobilePlatform && currentMember ? bankAppsForMember(currentMember, mobilePlatform) : []
	);
	const bankApp = $derived(
		availableBankApps.find((app) => app.id === selectedBankApp) ?? availableBankApps[0]
	);
	const bankLink = $derived.by(() => {
		if (!qrPayment || activeAmount === null || !bankApp || !canManage || busy) return null;
		const returnUrl = new URL('/balances', page.url.origin);
		const group = page.url.searchParams.get('group');
		if (group) returnUrl.searchParams.set('group', group);
		if (!isOwnAccount) returnUrl.searchParams.set('member', accountId);
		return bankTransferLink({
			appId: bankApp.id,
			recipient: qrPayment.recipient,
			amount: activeAmount,
			description: activeDescription,
			returnUrl: returnUrl.href
		});
	});
	$effect(() => {
		const open = qrOpen;
		const payment = qrPayment;
		const amount = activeAmount;
		const description = activeDescription;
		const hasExistingImage = untrack(() => !!qrImage);
		const generation = ++qrGeneration;
		clearTimeout(qrDebounceTimer);
		if (!open || !payment || amount === null) {
			qrImage = '';
			qrError = '';
			qrStale = false;
			return;
		}
		qrError = '';
		qrStale = true;
		const generate = () => {
			QRCode.toDataURL(
				vietQrPayload(payment.recipient.bankCode, payment.recipient.bankAccount, amount, description),
				{ width: 320, margin: 2, errorCorrectionLevel: 'M' }
			)
				.then((image) => {
					if (qrGeneration === generation && qrOpen) {
						qrImage = image;
						qrStale = false;
					}
				})
				.catch(() => {
					if (qrGeneration === generation && qrOpen) {
						qrImage = '';
						qrStale = false;
						qrError = 'Không tạo được mã QR. Vui lòng mở lại.';
					}
				});
		};
		if (!hasExistingImage) generate();
		else qrDebounceTimer = setTimeout(generate, 60);
		return () => clearTimeout(qrDebounceTimer);
	});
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
		amountInput = formatVndInput(amount);
		showPartialPayment = false;
		selectedBankApp = '';
		confirmed = false;
		qrError = '';
		qrImage = '';
		qrStale = false;
		qrPayment = {
			id: crypto.randomUUID(),
			totalAmount: amount,
			recipient: structuredClone($state.snapshot(person)),
			payer: { id: account.id, name: account.name }
		};
		qrOpen = true;
	}
	function updatePaymentAmount(nextAmount: number) {
		if (!qrPayment || busy || !canManage) return;
		const previousAmount = activeAmount;
		amountInput = formatVndInput(nextAmount);
		if (nextAmount !== previousAmount) {
			confirmed = false;
			qrPayment = { ...qrPayment, id: crypto.randomUUID() };
		}
	}
	function handleSliderInput(event: Event) {
		if (!qrPayment || busy || !canManage) return;
		const raw = Math.round(Number((event.currentTarget as HTMLInputElement).value));
		updatePaymentAmount(raw);
	}
	function handleSliderChange(event: Event) {
		if (!qrPayment || busy || !canManage) return;
		const raw = Math.round(Number((event.currentTarget as HTMLInputElement).value));
		updatePaymentAmount(snapSliderAmount(raw, qrPayment.totalAmount));
	}
	function handleSliderKeydown(event: KeyboardEvent) {
		if (!qrPayment || busy || !canManage) return;
		let next: number | null = null;
		if (event.key === 'ArrowLeft' || event.key === 'ArrowDown')
			next = Math.max(sliderMin, sliderValue - sliderStep);
		else if (event.key === 'ArrowRight' || event.key === 'ArrowUp')
			next = Math.min(qrPayment.totalAmount, sliderValue + sliderStep);
		else if (event.key === 'Home') next = sliderMin;
		else if (event.key === 'End') next = qrPayment.totalAmount;
		if (next === null) return;
		event.preventDefault();
		updatePaymentAmount(next);
	}
	function handleAmountInput(event: Event) {
		const previousAmount = activeAmount;
		const input = event.currentTarget as HTMLInputElement;
		const digits = sanitizePaymentInput(input.value);
		const nextCheck = qrPayment ? validatePaymentAmount(digits, qrPayment.totalAmount) : null;
		const nextAmount = nextCheck && 'amount' in nextCheck ? nextCheck.amount : null;
		const parsed = digits ? Number(digits) : null;
		const normalized =
			parsed !== null && nextAmount !== null && parsed > nextAmount ? formatVndInput(nextAmount) : digits;
		amountInput = normalized;
		if (input.value !== normalized) input.value = normalized;
		if (nextAmount !== previousAmount) {
			confirmed = false;
			if (qrPayment) qrPayment = { ...qrPayment, id: crypto.randomUUID() };
		}
	}
	function resetFullAmount() {
		if (qrPayment) updatePaymentAmount(qrPayment.totalAmount);
	}
	async function confirmQrPayment() {
		if (
			!qrPayment ||
			activeAmount === null ||
			qrStale ||
			!confirmed ||
			!canManage ||
			busy ||
			qrPayment.payer.id !== accountId
		)
			return;
		const amount = activeAmount;
		const partial = isPartialPayment;
		try {
			await run(
				'confirmQrPayment',
				{
					id: qrPayment.id,
					to: qrPayment.recipient.id,
					amount,
					...(qrPayment.payer.id !== actor ? { from: qrPayment.payer.id } : {}),
					...(partial ? { installment: true } : {})
				},
				partial ? `Đã ghi thanh toán ${currency(amount)} vào khoản nợ.` : 'Đã ghi thanh toán.'
			);
			qrOpen = false;
		} catch {
			/* Keep the same payment ID for an idempotent retry. */
		}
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
<Modal
	bind:open={qrOpen}
	title="Chuyển tiền bằng QR"
	description={preferences.testView ? 'Tài khoản ngân hàng mẫu · Không chuyển tiền khi thử nghiệm.' : ''}
>
	{#if qrPayment && recipient}
		<div class="qr-content">
			{#if qrImage && activeAmount !== null}
				{#snippet qrCodeImage()}
					<img
						src={qrImage}
						class:qr-updating={qrStale}
						alt={`Mã VietQR chuyển khoản cho ${recipient.name}`}
						width="240"
						height="240"
					/>
				{/snippet}
				{#if bankLink && bankApp}
					<a
						class="qr-bank-link"
						href={bankLink}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`Mở ${bankApp.name} để chuyển ${currency(activeAmount)} cho ${recipient.name}`}
						aria-describedby="qr-bank-hint">{@render qrCodeImage()}</a
					>
					{#if availableBankApps.length > 1}<label class="qr-bank-app-picker">
							Ứng dụng ngân hàng
							<select
								aria-label="Ứng dụng ngân hàng"
								value={bankApp.id}
								onchange={(event) => (selectedBankApp = event.currentTarget.value)}
							>
								{#each availableBankApps as app}<option value={app.id}>{app.name}</option>{/each}
							</select>
						</label>{/if}
					<small id="qr-bank-hint">Chạm mã QR để mở {bankApp.name}.</small>
				{:else}
					{@render qrCodeImage()}
					{#if mobilePlatform && canManage && !busy}<small>
							{currentMember?.bankCode
								? 'Ngân hàng của bạn chưa hỗ trợ mở ứng dụng từ mã QR. Hãy quét mã để chuyển tiền.'
								: 'Cập nhật ngân hàng của bạn trong Thành viên & quản lý để mở ứng dụng từ mã QR.'}
						</small>{/if}
				{/if}
			{:else if activeAmount === null}
				<p class="qr-placeholder">Nhập số tiền hợp lệ để tạo mã QR.</p>
			{/if}
			<h2>{activeAmount !== null ? currency(activeAmount) : '—'}</h2>
			<strong>{recipient.name}</strong>
			{#if qrPayment.payer.id !== actor}<p>
					Người trả: {qrPayment.payer.name} · Bạn xác nhận thay với quyền quản trị viên.
				</p>{/if}
			<p>
				{recipient.bankLabel || bankNames[recipient.bankCode] || recipient.bankCode} · {recipient.bankAccount}
			</p>
			{#if qrError}<p class="validation-error" role="alert">{qrError}</p>{/if}
		</div>
		{#if qrPayment.totalAmount > 1}
			{#if !showPartialPayment}
				<div class="qr-partial-toggle">
					<Button
						variant="outline"
						disabled={busy || !canManage}
						onclick={() => (showPartialPayment = true)}
						><HandCoins size={16} aria-hidden="true" /> Trả một phần</Button
					>
				</div>
			{:else}
				<div class="qr-pay-panel">
					<div class="qr-pay-header">
						<label for="qr-pay-amount">Số tiền trả nợ</label>
						<div class="qr-pay-meta">
							{#if activeAmount !== qrPayment.totalAmount}
								<button
									type="button"
									class="qr-pay-reset"
									disabled={busy || !canManage}
									onclick={resetFullAmount}>Trả hết</button
								>
							{/if}
							{#if activeAmount !== null}
								<span class="qr-pay-percent">{paidPercent}%</span>
							{/if}
						</div>
					</div>
					<div class="qr-slider-wrap">
						<input
							type="range"
							class="qr-amount-slider"
							min={sliderMin}
							max={qrPayment.totalAmount}
							step="any"
							value={sliderValue}
							style={`--slider-progress: ${sliderPercent}%`}
							aria-label="Điều chỉnh số tiền trả nợ"
							aria-valuetext={activeAmount !== null ? currency(activeAmount) : ''}
							disabled={busy || !canManage}
							oninput={handleSliderInput}
							onchange={handleSliderChange}
							onkeydown={handleSliderKeydown}
						/>
						<div class="qr-slider-guides" aria-hidden="true">
							{#each sliderGuides as guide (guide.percent)}
								<span
									class="qr-slider-guide"
									class:active={activeAmount === guide.amount}
									style={`left: ${guide.position}%`}
								>
									<span class="qr-slider-guide-tick"></span>
								</span>
							{/each}
						</div>
						<div class="qr-slider-bounds" aria-hidden="true">
							<span>{currency(sliderMin)}</span>
							<span>{currency(qrPayment.totalAmount)}</span>
						</div>
					</div>
					<div class="qr-quick-amounts" role="group" aria-label="Chọn nhanh số tiền trả">
						{#each QUICK_PAYMENT_AMOUNTS as quickAmount}
							{@const enabled = canUseQuickPaymentAmount(qrPayment.totalAmount, quickAmount)}
							<button
								type="button"
								class="qr-quick-amount"
								class:active={activeAmount === quickAmount}
								aria-pressed={activeAmount === quickAmount}
								disabled={busy || !canManage || !enabled}
								onclick={() => updatePaymentAmount(quickAmount)}
								>{quickPaymentLabel(quickAmount)}</button
							>
						{/each}
					</div>
					<div class="qr-amount-field">
						<Input
							id="qr-pay-amount"
							type="text"
							inputmode="numeric"
							autocomplete="off"
							aria-label="Số tiền trả nợ"
							aria-invalid={!!amountError}
							placeholder="Nhập số tiền…"
							value={amountInput}
							disabled={busy || !canManage}
							oninput={handleAmountInput}
						/>
						<span class="qr-amount-unit" aria-hidden="true">₫</span>
					</div>
					{#if amountError}
						<small class="validation-error" role="alert">{amountError}</small>
					{:else if remainingAfterPayment !== null}
						<p class="qr-pay-summary" role="status">
							{#if remainingAfterPayment === 0}
								Thanh toán hết khoản nợ ({currency(qrPayment.totalAmount)}).
							{:else}
								Tổng nợ {currency(qrPayment.totalAmount)} · Còn lại:
								<strong>{currency(remainingAfterPayment)}</strong>
							{/if}
						</p>
					{/if}
				</div>
			{/if}
		{/if}
		<label class="checkbox-label"
			><Checkbox
				bind:checked={confirmed}
				disabled={!canManage || busy || activeAmount === null}
				aria-label={qrPayment.payer.id === actor
					? 'Đã chuyển khoản xong'
					: `${qrPayment.payer.name} đã chuyển khoản xong`}
			/>{qrPayment.payer.id === actor
				? 'Đã chuyển khoản xong'
				: `${qrPayment.payer.name} đã chuyển khoản xong`}</label
		>
		<div class="modal-actions">
			<Button variant="outline" disabled={busy} onclick={() => (qrOpen = false)}>Đóng</Button><Button
				disabled={busy || !confirmed || !qrImage || qrStale || !canManage || activeAmount === null}
				onclick={confirmQrPayment}>Đã thanh toán</Button
			>
		</div>{/if}
</Modal>

<style>
	.owed-amount {
		color: light-dark(#171717, #e6ebe3);
	}
</style>
