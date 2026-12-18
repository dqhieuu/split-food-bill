<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import QRCode from 'qrcode';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Button } from '$lib/components/ui/button';
	import Modal from './Modal.svelte';
	import { currency, pairBalance } from '$lib/domain/ledger';
	import { vietQrPayload, bankNames, qrPaymentMessage } from '$lib/domain/qr';
	import {
		bankAppsForMember,
		bankTransferLink,
		mobileBankPlatform,
		type BankPlatform
	} from '$lib/domain/bank-apps';
	import { preferences } from '$lib/client/preferences.svelte';
	import type { RunCommand } from '$lib/client/types';
	import type { AppState, Member } from '$lib/domain/types';

	let {
		open = $bindable(false),
		appState,
		actor,
		run,
		busy,
		payerId,
		recipientId = '',
		allowRecipientSwitch = false,
		returnGroupId,
		onPaid
	}: {
		open: boolean;
		appState: AppState;
		actor: string;
		run: RunCommand;
		busy: boolean;
		payerId: string;
		recipientId?: string;
		allowRecipientSwitch?: boolean;
		returnGroupId?: string;
		onPaid?: () => void;
	} = $props();

	let qrPayment = $state<{
		id: string;
		amount: number;
		recipient: Member;
		payer: Pick<Member, 'id' | 'name'>;
		description: string;
	} | null>(null);
	let confirmed = $state(false);
	let qrImage = $state('');
	let qrError = $state('');
	let mobilePlatform = $state<BankPlatform | null>(null);
	let selectedBankApp = $state('');
	let selectedRecipientId = $state('');
	let paymentKey = '';
	let openedFor = '';

	onMount(() => {
		mobilePlatform = mobileBankPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
	});

	const currentMember = $derived(appState.members.find((member) => member.id === actor));
	const isAdmin = $derived(!!currentMember?.active && currentMember.role === 'admin');
	const canManage = $derived(!!currentMember?.active && (payerId === actor || isAdmin));
	const payer = $derived(appState.members.find((member) => member.id === payerId));
	const payableRecipients = $derived(
		appState.members
			.filter(
				(member) =>
					member.id !== payerId &&
					member.active &&
					member.bankCode &&
					member.bankAccount &&
					pairBalance(appState.ledger, payerId, member.id) > 0
			)
			.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
	);
	const recipient = $derived(qrPayment?.recipient);
	const availableBankApps = $derived(
		mobilePlatform && currentMember ? bankAppsForMember(currentMember, mobilePlatform) : []
	);
	const bankApp = $derived(
		availableBankApps.find((app) => app.id === selectedBankApp) ?? availableBankApps[0]
	);
	const bankLink = $derived.by(() => {
		if (!qrPayment || !bankApp || !canManage || busy) return null;
		const returnUrl = new URL('/balances', page.url.origin);
		const group = returnGroupId ?? page.url.searchParams.get('group');
		if (group) returnUrl.searchParams.set('group', group);
		if (payerId !== actor) returnUrl.searchParams.set('member', payerId);
		return bankTransferLink({
			appId: bankApp.id,
			recipient: qrPayment.recipient,
			amount: qrPayment.amount,
			description: qrPayment.description,
			returnUrl: returnUrl.href
		});
	});

	async function startPayment(targetId: string) {
		const person = appState.members.find((member) => member.id === targetId);
		const amount = pairBalance(appState.ledger, payerId, targetId);
		if (!person?.active || !person.bankCode || !person.bankAccount || amount <= 0 || !payer || !canManage) {
			qrPayment = null;
			return;
		}
		const payment = {
			id: crypto.randomUUID(),
			amount,
			recipient: structuredClone($state.snapshot(person)),
			payer: { id: payer.id, name: payer.name },
			description: qrPaymentMessage(payer.name)
		};
		qrPayment = payment;
		selectedBankApp = '';
		confirmed = false;
		qrError = '';
		qrImage = '';
		try {
			const image = await QRCode.toDataURL(
				vietQrPayload(person.bankCode, person.bankAccount, amount, payment.description),
				{ width: 320, margin: 2, errorCorrectionLevel: 'M' }
			);
			if (qrPayment?.id === payment.id) qrImage = image;
		} catch {
			if (qrPayment?.id === payment.id) qrError = 'Không tạo được mã QR. Vui lòng mở lại.';
		}
	}

	$effect(() => {
		if (!open) {
			paymentKey = '';
			openedFor = '';
			return;
		}
		const initialRecipient = recipientId || payableRecipients[0]?.id || '';
		const openKey = `${payerId}|${initialRecipient}`;
		if (openedFor !== openKey) {
			openedFor = openKey;
			selectedRecipientId = initialRecipient;
		}
		const target = selectedRecipientId || initialRecipient;
		const key = `${payerId}|${target}`;
		if (!target || key === paymentKey) return;
		paymentKey = key;
		confirmed = false;
		qrError = '';
		qrImage = '';
		void startPayment(target);
	});

	function changeRecipient(event: Event) {
		selectedRecipientId = (event.currentTarget as HTMLSelectElement).value;
	}

	async function confirmQrPayment() {
		if (!qrPayment || !confirmed || !canManage || busy || qrPayment.payer.id !== payerId) return;
		try {
			await run(
				'confirmQrPayment',
				{
					id: qrPayment.id,
					to: qrPayment.recipient.id,
					amount: qrPayment.amount,
					...(qrPayment.payer.id !== actor ? { from: qrPayment.payer.id } : {})
				},
				'Đã ghi thanh toán.'
			);
			open = false;
			onPaid?.();
		} catch {
			/* Keep the same payment ID for an idempotent retry. */
		}
	}
</script>

<Modal
	bind:open
	title="Chuyển tiền bằng QR"
	description={preferences.testView ? 'Tài khoản ngân hàng mẫu · Không chuyển tiền khi thử nghiệm.' : ''}
>
	{#if qrPayment && recipient}<div class="qr-content">
			{#if allowRecipientSwitch && payableRecipients.length > 1}
				<label class="qr-bank-app-picker qr-recipient-picker">
					Người nhận
					<select aria-label="Người nhận" value={selectedRecipientId} onchange={changeRecipient}>
						{#each payableRecipients as member (member.id)}
							<option value={member.id}
								>{member.name} · {currency(pairBalance(appState.ledger, payerId, member.id))}</option
							>
						{/each}
					</select>
				</label>
			{/if}
			{#if qrImage}
				{#snippet qrCodeImage()}
					<img src={qrImage} alt={`Mã VietQR chuyển khoản cho ${recipient.name}`} width="240" height="240" />
				{/snippet}
				{#if bankLink && bankApp}
					<a
						class="qr-bank-link"
						href={bankLink}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`Mở ${bankApp.name} để chuyển ${currency(qrPayment.amount)} cho ${recipient.name}`}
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
					<small id="qr-bank-hint"
						>Chạm mã QR để mở {bankApp.name}.{#if !bankApp.autofill}
							{' '}Ứng dụng này chưa hỗ trợ điền sẵn; hãy quét mã QR để chuyển tiền.{/if}</small
					>
				{:else}
					{@render qrCodeImage()}
					{#if mobilePlatform && canManage && !busy}<small>
							{currentMember?.bankCode
								? 'Ngân hàng của bạn chưa hỗ trợ mở ứng dụng từ mã QR. Hãy quét mã để chuyển tiền.'
								: 'Cập nhật ngân hàng của bạn trong Thành viên & quản lý để mở ứng dụng từ mã QR.'}
						</small>{/if}
				{/if}
			{/if}
			<h2>{currency(qrPayment.amount)}</h2>
			<strong>{recipient.name}</strong>
			{#if qrPayment.payer.id !== actor}<p>
					Người trả: {qrPayment.payer.name} · Bạn xác nhận thay với quyền quản trị viên.
				</p>{/if}
			<p>
				{recipient.bankLabel || bankNames[recipient.bankCode] || recipient.bankCode} · {recipient.bankAccount}
			</p>
			{#if qrError}<p class="validation-error" role="alert">{qrError}</p>{/if}
		</div>
		<label class="checkbox-label"
			><Checkbox
				bind:checked={confirmed}
				disabled={!canManage || busy}
				aria-label={qrPayment.payer.id === actor
					? 'Đã chuyển khoản xong'
					: `${qrPayment.payer.name} đã chuyển khoản xong`}
			/>{qrPayment.payer.id === actor
				? 'Đã chuyển khoản xong'
				: `${qrPayment.payer.name} đã chuyển khoản xong`}</label
		>
		<div class="modal-actions">
			<Button variant="outline" disabled={busy} onclick={() => (open = false)}>Đóng</Button><Button
				disabled={busy || !confirmed || !qrImage || !canManage}
				onclick={confirmQrPayment}>Đã thanh toán</Button
			>
		</div>{/if}
</Modal>
