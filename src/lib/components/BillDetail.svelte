<script lang="ts">
	import { Undo2, Check, Pencil } from '@lucide/svelte';
	import Modal from './Modal.svelte';
	import BillDateInput from './BillDateInput.svelte';
	import BillImage from './BillImage.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import type { AppState, Bill } from '$lib/domain/types';
	import type { RunCommand } from '$lib/client/types';
	import { currency, billDateLabel, dateTimeLabel, localDate } from '$lib/domain/ledger';
	let {
		open = $bindable(false),
		bill,
		appState,
		actor,
		run,
		busy,
		groupId,
		readOnly = false
	}: {
		open: boolean;
		bill?: Bill;
		appState: AppState;
		actor: string;
		run: RunCommand;
		busy: boolean;
		groupId: string;
		readOnly?: boolean;
	} = $props();
	let confirming = $state(false);
	let editing = $state(false);
	let nameDraft = $state('');
	let dateDraft = $state('');
	let editError = $state('');
	const name = (id: string) => appState.members.find((member) => member.id === id)?.name || id;
	const currentMember = $derived(appState.members.find((member) => member.id === actor));
	const canEdit = $derived(
		!readOnly &&
			!!bill &&
			!bill.undoneAt &&
			currentMember?.active &&
			(bill.organizer === actor || currentMember.role === 'admin')
	);
	const canUndo = $derived(canEdit);
	$effect(() => {
		if (!open || bill?.undoneAt) {
			confirming = false;
			editing = false;
			editError = '';
		}
	});
	function validBillDate(value: string) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
		const parsed = new Date(`${value}T12:00:00+07:00`);
		return !Number.isNaN(parsed.getTime()) && localDate(parsed) === value;
	}
	function startEdit() {
		if (!bill || !canEdit) return;
		confirming = false;
		nameDraft = bill.description;
		dateDraft = localDate(bill.date);
		editError = '';
		editing = true;
	}
	function cancelEdit() {
		editing = false;
		editError = '';
	}
	async function saveEdit(event: SubmitEvent) {
		event.preventDefault();
		if (!bill || !canEdit || busy) return;
		const description = nameDraft.trim();
		if (!description) {
			editError = 'Hãy đặt tên cho hóa đơn.';
			return;
		}
		if (!validBillDate(dateDraft)) {
			editError = 'Hãy chọn ngày hợp lệ.';
			return;
		}
		const date =
			dateDraft === localDate(bill.date)
				? bill.date
				: new Date(`${dateDraft}T12:00:00+07:00`).toISOString();
		if (description === bill.description && date === bill.date) {
			cancelEdit();
			return;
		}
		editError = '';
		try {
			await run('updateBill', { id: bill.id, description, date }, 'Đã cập nhật hóa đơn.');
			editing = false;
		} catch (cause) {
			editError = (cause as Error).message || 'Không thể cập nhật hóa đơn.';
		}
	}
	async function undo() {
		if (!bill || !canUndo) return;
		await run('undoBill', { id: bill.id }, 'Đã hoàn tác hóa đơn.').catch(() => {});
	}
</script>

<Modal
	bind:open
	title={bill?.description || 'Chi tiết hóa đơn'}
	description={bill
		? `${name(bill.organizer)} thanh toán · ${billDateLabel(bill.date)} · Tạo: ${dateTimeLabel(bill.createdAt)}${bill.creator && bill.creator !== bill.organizer ? ` · Người ghi: ${name(bill.creator)}` : ''}`
		: ''}
	wide
>
	{#if bill}
		{#if bill.alreadyPaid && !bill.undoneAt}<p class="paid-bill-status" role="status">
				<Check size={16} />Mọi người đã thanh toán đầy đủ. Hóa đơn không phát sinh nợ mới.
			</p>{/if}
		{#if bill.undoneAt}<p class="notice warm" role="status">
				<Undo2 size={16} />Đã hoàn tác bởi {name(bill.undoneBy ?? '')} lúc {dateTimeLabel(bill.undoneAt)}. Các
				khoản nợ đã được bù trừ trong ledger; hóa đơn này không thể hoàn tác lại.
			</p>{/if}
		{#if editing}
			<form class="bill-edit-form" onsubmit={saveEdit}>
				<label class="field"
					>Tên hóa đơn<Input
						bind:value={nameDraft}
						maxlength={300}
						aria-label="Tên hóa đơn"
					/></label
				>
				<label class="field"
					>Ngày thanh toán<BillDateInput
						bind:value={dateDraft}
						invalid={!!editError && !validBillDate(dateDraft)}
					/></label
				>
				{#if editError}<p class="notice warm" role="alert">{editError}</p>{/if}
				<div class="modal-actions">
					<Button variant="outline" disabled={busy} onclick={cancelEdit}>Hủy</Button>
					<Button type="submit" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu thay đổi'}</Button>
				</div>
			</form>
		{:else}
			{#if bill.image && open}<div class="bill-detail-image">
					<BillImage {groupId} imageId={bill.image} />
				</div>{/if}
			<div class="review-lines bill-detail-lines">
				{#each bill.lines as line}<div>
						<span
							><strong
								>{name(line.memberId)}{line.memberId === bill.organizer ? ' (Trả tiền hoá đơn)' : ''}</strong
							><small>{line.description}{line.note ? ` · ${line.note}` : ''}</small></span
						>
						<strong>{currency(line.amount)}</strong>
					</div>{/each}
			</div>
			<div class="summary-total"><span>Tổng hóa đơn</span><strong>{currency(bill.total)}</strong></div>
			{#if canUndo && confirming}<p class="fine-print" role="alert">
					{#if bill.alreadyPaid}Hoàn tác sẽ bỏ trả cả khoản nợ và khoản trả của hóa đơn này. Số dư nợ hiện tại
						không thay đổi. Bạn sẽ không thể đảo ngược hành động này.
					{:else}Hoàn tác sẽ thêm vào ledger các khoản nợ nghịch đảo của hóa đơn này. VD A nợ B 100 nghìn, thì
						sau khi hoàn tác sẽ có thêm B nợ A 100 nghìn -&gt; không ai nợ nhau. Bạn sẽ không thể đảo ngược
						hành động này.{/if}
				</p>
			{/if}
			{#if canEdit}
				<div class="modal-actions">
					{#if confirming}
						<Button variant="outline" disabled={busy} onclick={() => (confirming = false)}
							>Giữ hóa đơn</Button
						>
						<Button variant="destructive" disabled={busy} onclick={undo}
							><Undo2 size={16} aria-hidden="true" />{busy ? 'Đang hoàn tác.' : 'Xác nhận hoàn tác'}</Button
						>
					{:else}
						<Button variant="outline" disabled={busy} onclick={startEdit}
							><Pencil size={16} aria-hidden="true" /> Chỉnh sửa hóa đơn</Button
						>
						<Button variant="destructive" disabled={busy} onclick={() => (confirming = true)}
							><Undo2 size={16} aria-hidden="true" /> Hoàn tác hóa đơn</Button
						>
					{/if}
				</div>
			{/if}
		{/if}
	{/if}
</Modal>
