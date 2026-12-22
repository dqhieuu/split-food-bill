<script lang="ts">
	import { ReceiptText } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { currency, localDate } from '$lib/domain/ledger';
	import type { Meal } from '$lib/domain/meals';

	let {
		meals,
		isOwn,
		name,
		onOpen
	}: { meals: Meal[]; isOwn: boolean; name: string; onOpen: (billId: string) => void } = $props();
	const thisYear = localDate(new Date()).slice(0, 4);
	const weekday = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' });

	function dayOf(date: string) {
		const [year, month, day] = localDate(date).split('-');
		return {
			iso: `${year}-${month}-${day}`,
			day: `${day}/${month}`,
			detail: year === thisYear ? weekday.format(new Date(date)) : year
		};
	}
</script>

<section class="meal-board" aria-labelledby="meal-board-title">
	<h2 id="meal-board-title" class="board-title">
		<ReceiptText size={20} aria-hidden="true" />{meals.length
			? `${meals.length} bữa gần nhất`
			: 'Bữa ăn gần nhất'}
	</h2>
	<div class="meal-frame">
		{#if meals.length}
			<ol class="meal-receipts">
				{#each meals as { bill, amount } (bill.id)}
					{@const date = dayOf(bill.date)}
					<li>
						<button type="button" onclick={() => onOpen(bill.id)}>
							<span class="receipt-paper">
								<time datetime={date.iso}><strong>{date.day}</strong><small>{date.detail}</small></time>
								<span class="receipt-name">{bill.description}</span>
								<span class="receipt-amount">{currency(amount)}</span>
							</span>
						</button>
					</li>
				{/each}
			</ol>
		{:else}
			<div class="board-empty">
				<p>{isOwn ? 'Bạn' : name} chưa có bữa nào trong nhóm này.</p>
				{#if isOwn}<Button href="/new-bill">Tạo hoá đơn</Button>{/if}
			</div>
		{/if}
	</div>
</section>
