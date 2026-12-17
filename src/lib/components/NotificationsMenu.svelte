<script lang="ts">
	import { Bell, Wallet } from '@lucide/svelte';
	import { Popover } from 'bits-ui';
	import Avatar from './Avatar.svelte';
	import type { AppState } from '$lib/domain/types';
	import { currency, dateTimeLabel } from '$lib/domain/ledger';
	import { isPaymentNotificationUnread, personalPaymentHistory } from '$lib/domain/spending';

	let {
		appState,
		actor,
		cursor,
		onSeen
	}: {
		appState: AppState;
		actor: string;
		cursor?: string | null;
		onSeen: () => void;
	} = $props();

	let open = $state(false);
	let highlightCursor = $state<string | null>(null);
	const activeIds = $derived(
		new Set(appState.members.filter((member) => member.active).map((member) => member.id))
	);
	const allHistory = $derived(personalPaymentHistory(appState.ledger, actor, activeIds));
	const history = $derived(allHistory.slice(0, 10));
	const unreadCount = $derived(
		allHistory.filter(({ entry }) => isPaymentNotificationUnread(entry, cursor)).length
	);
	const highlightedIds = $derived(
		new Set(
			allHistory
				.filter(({ entry }) => isPaymentNotificationUnread(entry, highlightCursor))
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

	function close() {
		highlightCursor = null;
		open = false;
	}
</script>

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
		<Popover.Content class="notification-menu" side="bottom" align="end" sideOffset={8} collisionPadding={12}>
			<div class="notification-menu-heading">
				<h2>Các khoản tiền liên quan đến bạn</h2>
				<Wallet size={18} aria-hidden="true" />
			</div>
			<div class="payment-history-list notification-menu-list">
				{#each history as item (item.entry.id)}
					{@const member = appState.members.find((person) => person.id === item.counterpartyId)}
					{@const payerId = item.entry.type === 'debt' ? item.entry.to : item.entry.from}
					{@const recipientId = item.entry.type === 'debt' ? item.entry.from : item.entry.to}
					{@const bill =
						item.entry.source === 'bill'
							? appState.bills.find((entry) => entry.id === item.entry.reference)
							: undefined}
					<a
						class="payment-history-row notification-item"
						class:unread={highlightedIds.has(item.entry.id)}
						href={bill ? `/activity?bill=${encodeURIComponent(bill.id)}` : '/activity?tab=ledger'}
						onclick={close}
					>
						<Avatar {member} size="small" />
						<div>
							<strong
								>{payerId === actor ? 'Bạn' : name(payerId)} trả tiền cho {recipientId === actor
									? 'bạn'
									: name(recipientId)}</strong
							>
							<small>{dateTimeLabel(item.entry.createdAt)} · {item.entry.description}</small>
						</div>
						<strong class="payment-history-amount">{currency(item.entry.amount)}</strong>
					</a>
				{:else}
					<p class="overview-empty">Chưa có thanh toán.</p>
				{/each}
			</div>
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
