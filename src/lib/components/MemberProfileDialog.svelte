<script lang="ts">
	import { untrack } from 'svelte';
	import Modal from './Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Switch } from '$lib/components/ui/switch';
	import { bankNames, resolveBank } from '$lib/domain/qr';
	import { banks } from '$lib/domain/banks';
	import type { Member } from '$lib/domain/types';
	import type { RunCommand } from '$lib/client/types';

	let {
		open = $bindable(false),
		member,
		actor,
		canManageRoles = false,
		run,
		busy,
		focusMissingBank = false,
		title = 'Chỉnh sửa hồ sơ',
		description = 'Thông tin ngân hàng dùng để tạo QR.'
	}: {
		open: boolean;
		member?: Member;
		actor: string;
		canManageRoles?: boolean;
		run: RunCommand;
		busy: boolean;
		focusMissingBank?: boolean;
		title?: string;
		description?: string;
	} = $props();
	const uid = $props.id();
	const memberId = $derived(member?.id ?? '');
	const canEditActive = $derived(canManageRoles && !!memberId && memberId !== actor);
	let draft = $state<Member>({
		id: '',
		name: '',
		active: true,
		role: 'member',
		bankCode: '',
		bankAccount: '',
		color: '#6c8b70'
	});
	let bankInput = $state('');
	let validation = $state('');
	let bankField = $state<HTMLInputElement | null>(null);
	let accountField = $state<HTMLInputElement | null>(null);
	$effect(() => {
		if (open && memberId)
			untrack(() => {
				draft = structuredClone($state.snapshot(member!));
				bankInput = draft.bankLabel ?? bankNames[draft.bankCode] ?? draft.bankCode;
				validation = '';
			});
	});
	async function save() {
		if (busy || !member) return;
		validation = '';
		if (!draft.id || !draft.name.trim()) {
			validation = 'Điền đầy đủ ID và tên.';
			return;
		}
		try {
			const bank = resolveBank(bankInput);
			await run(
				'saveMember',
				{ ...draft, bankCode: bank.code, bankLabel: bank.label },
				'Đã lưu hồ sơ thành viên.'
			);
			open = false;
		} catch {
			/* Keep edits available if saving fails. */
		}
	}
</script>

<Modal
	bind:open
	{title}
	{description}
	wide
	onOpenAutoFocus={(event) => {
		if (!focusMissingBank) return;
		const field =
			!bankInput.trim() || !member?.bankCode.trim()
				? bankField
				: !draft.bankAccount.trim()
					? accountField
					: null;
		if (field && !field.disabled) {
			event.preventDefault();
			field.focus();
		}
	}}
>
	<div class="form-two-columns">
		<label class="field">ID<Input value={draft.id} disabled maxlength={100} /></label>
		<label class="field"
			>Vai trò<select
				aria-label="Vai trò"
				bind:value={draft.role}
				disabled={busy || !canManageRoles || draft.id === actor}
				><option value="member">Thành viên</option><option value="admin">Quản trị viên</option></select
			></label
		>
		<label class="field profile-name"
			>Tên<Input bind:value={draft.name} disabled={busy} maxlength={100} /></label
		>
		<div class="profile-bank-fields">
			<label class="field" class:bank-field-missing={!bankInput.trim()}
				>Ngân hàng<Input
					bind:ref={bankField}
					bind:value={bankInput}
					disabled={busy}
					list={`${uid}-banks`}
					placeholder="Nhập tên ngân hàng"
					autocomplete="off"
					maxlength={100}
				/><datalist id={`${uid}-banks`}
					>{#each banks as bank}<option
							value={bank.shortName}
							label={`${bank.shortName} · ${bank.name} (${bank.code})`}
						></option>{/each}</datalist
				></label
			>
			<label class="field" class:bank-field-missing={!draft.bankAccount.trim()}
				>Số tài khoản<Input
					bind:ref={accountField}
					bind:value={draft.bankAccount}
					disabled={busy}
					maxlength={40}
				/></label
			>
		</div>
	</div>
	{#if canEditActive}
		<div class="button-row">
			<label class="checkbox-label"
				><Switch bind:checked={draft.active} disabled={busy} aria-label="Thành viên đang hoạt động" />Đang
				hoạt động</label
			>
		</div>
	{/if}
	{#if validation}<p class="validation-error" role="alert">{validation}</p>{/if}
	<Button onclick={save} disabled={busy || !member}>Lưu hồ sơ</Button>
</Modal>

<style>
	.profile-name,
	.profile-bank-fields {
		grid-column: 1 / -1;
	}
	.profile-bank-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 11.25rem), 1fr));
		gap: inherit;
	}
	.bank-field-missing {
		color: light-dark(#805718, #eac27e);
	}
	.bank-field-missing :global(input) {
		border-color: light-dark(#c99742, #b78e48);
		background: light-dark(#fff7e6, #302519);
	}
</style>
