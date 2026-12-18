<script lang="ts">
	import { Bell, Utensils, Wallet } from '@lucide/svelte';
	import { Popover } from 'bits-ui';
	import Avatar from './Avatar.svelte';
	import type { AppState } from '$lib/domain/types';
	import { currency, dateTimeLabel } from '$lib/domain/ledger';
	import { isPaymentNotificationUnread, personalPaymentHistory } from '$lib/domain/spending';

	let {
		appState,
		actor,
		cursor,
		onSeen,
		onBillClick
	}: {
		appState: AppState;
		actor: string;
		cursor?: string | null;
		onSeen: () => void;
		onBillClick: (billId: string) => void;
	} = $props();

	let open = $state(false);
	let highlightCursor = $state<string | null>(null);
	const activeIds = $derived(
		new Set(appState.members.filter((member) => member.active).map((member) => member.id))
	);
	const allHistory = $derived(personalPaymentHistory(appState.ledger, actor, activeIds));
	const history = $derived(allHistory.slice(0, 10));
	const unreadCount = $derived(
		allHistory.filter(({ entry }) => entry.creator !== actor && isPaymentNotificationUnread(entry, cursor))
			.length
	);
	const highlightedIds = $derived(
		new Set(
			allHistory
				.filter(({ entry }) => entry.creator !== actor && isPaymentNotificationUnread(entry, highlightCursor))
				.map(({ entry }) => entry.id)
		)
	);
	const name = (id: string) => appState.members.find((member) => member.id === id)?.name || id;

	function handleOpenChange(next: boolean) {
		if (next) {
			highlightCursor = cursor ?? null;
			if (cursor && unreadCount > 0) onSeen();
		} else {
			highlightCursor = null;
		}
		open = next;
	}
</script>

{#snippet rowContent(item: (typeof history)[number])}
	{@const member = appState.members.find((person) => person.id === item.counterpartyId)}
	{@const payerId = item.entry.type === 'debt' ? item.entry.to : item.entry.from}
	{@const recipientId = item.entry.type === 'debt' ? item.entry.from : item.entry.to}
	{@const bill =
		item.entry.source === 'bill'
			? appState.bills.find((entry) => entry.id === item.entry.reference)
			: undefined}
	{@const paidBill = bill && item.entry.type === 'debt' && item.entry.to === actor}
	{#if paidBill}
		<span class="payment-history-bill-icon"><Utensils size={17} aria-hidden="true" /></span>
		<div>
			<strong>Bạn trả tiền cho {bill.description}</strong>
			<small>{dateTimeLabel(item.entry.createdAt)} · {bill.lines.length} người</small>
		</div>
	{:else}
		<Avatar {member} size="small" />
		<div>
			<strong
				>{payerId === actor ? 'Bạn' : name(payerId)} trả tiền cho {recipientId === actor
					? 'bạn'
					: name(recipientId)}</strong
			>
			<small>{dateTimeLabel(item.entry.createdAt)} · {item.entry.description}</small>
		</div>
	{/if}
	<strong class="payment-history-amount">{currency(item.entry.amount)}</strong>
{/snippet}

<Popover.Root {open} onOpenChange={handleOpenChange}>
	<Popover.Trigger
		class="icon-button notification-button"
		aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} mới)` : 'Thông báo'}
	>
		<Bell size={19} aria-hidden="true" />
		{#if unreadCount > 0}<span class="notification-bubble" aria-hidden="true"
				>{unreadCount > 99 ? '99+' : unreadCount}</span
			>{/if}
	</Popover.Trigger>
	<Popover.Portal>
		<Popover.Content
			class="notification-menu"
			side="bottom"
			align="end"
			sideOffset={8}
			collisionPadding={12}
			strategy="fixed"
		>
			<div class="notification-menu-heading">
				<h2>Các khoản tiền liên quan đến bạn</h2>
				<Wallet size={18} aria-hidden="true" />
			</div>
			<div class="payment-history-list notification-menu-list">
				{#each history as item (item.entry.id)}
					{@const bill =
						item.entry.source === 'bill'
							? appState.bills.find((entry) => entry.id === item.entry.reference)
							: undefined}
					{#if bill}
						<button
							type="button"
							class="payment-history-row notification-item"
							class:unread={highlightedIds.has(item.entry.id)}
							aria-haspopup="dialog"
							onclick={() => onBillClick(bill.id)}
						>
							{@render rowContent(item)}
						</button>
					{:else}
						<div
							class="payment-history-row notification-item"
							class:unread={highlightedIds.has(item.entry.id)}
						>
							{@render rowContent(item)}
						</div>
					{/if}
				{:else}
					<p class="overview-empty">Chưa có thanh toán.</p>
				{/each}
			</div>
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
