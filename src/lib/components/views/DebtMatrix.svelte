<script lang="ts">
	import { Scale, ShieldCheck, Clock, Undo2, Crown } from '@lucide/svelte';
	import { Tooltip } from 'bits-ui';
	import { Button } from '$lib/components/ui/button';
	import Modal from '../Modal.svelte';
	import Avatar from '../Avatar.svelte';
	import type { AppState, SettlementPlan } from '$lib/domain/types';
	import type { RunCommand } from '$lib/client/types';
	import {
		currency,
		memberCashflowTotals,
		pairBalance,
		settlementPlan,
		dateTimeLabel
	} from '$lib/domain/ledger';
	let { appState, actor, run, busy }: { appState: AppState; actor: string; run: RunCommand; busy: boolean } =
		$props();
	let confirmOpen = $state(false);
	let plan = $state<SettlementPlan | null>(null);
	let planError = $state('');
	let undoOpen = $state(false);
	let undoBatchId = $state('');
	let historyLimit = $state(5);
	let hoveredRow = $state<string | null>(null);
	let hoveredCol = $state<string | null>(null);
	function handleHover(event: PointerEvent, rowId: string | null, colId: string | null) {
		if (event.pointerType === 'touch') return;
		hoveredRow = rowId;
		hoveredCol = colId;
	}
	function clearHover() {
		hoveredRow = null;
		hoveredCol = null;
	}
	const matrixTooltip = Tooltip.createTether<string>();
	const settlementHistory = $derived([...appState.settlements].sort((a, b) => b.date.localeCompare(a.date)));
	const undoBatch = $derived(appState.settlements.find((batch) => batch.id === undoBatchId));
	const members = $derived(appState.members.filter((m) => m.active));
	const cashflowTotals = $derived(
		memberCashflowTotals(
			appState.ledger,
			members.map((member) => member.id)
		)
	);
	const highestPaid = $derived(
		Math.max(0, ...members.map((member) => cashflowTotals.get(member.id)?.paid ?? 0))
	);
	const highestReceived = $derived(
		Math.max(0, ...members.map((member) => cashflowTotals.get(member.id)?.received ?? 0))
	);
	const columnTotals = $derived(
		members.map((column) =>
			members.reduce((sum, row) => sum + pairBalance(appState.ledger, row.id, column.id), 0)
		)
	);
	const lowestTotal = $derived(Math.min(0, ...columnTotals));
	const highestTotal = $derived(Math.max(0, ...columnTotals));
	const isAdmin = $derived(appState.members.some((m) => m.id === actor && m.active && m.role === 'admin'));
	const hubName = $derived(appState.members.find((m) => m.id === plan?.hub)?.name ?? '');
	function preview() {
		planError = '';
		try {
			plan = settlementPlan(appState);
			confirmOpen = true;
		} catch (error) {
			planError = (error as Error).message;
		}
	}
	async function commit() {
		if (plan)
			try {
				await run(
					'settleDebts',
					{ id: crypto.randomUUID(), version: plan.version },
					'Đã tối giản nợ; nợ - bị nợ của từng người được giữ nguyên.'
				);
				confirmOpen = false;
			} catch {}
	}
	async function undo() {
		if (!undoBatch || undoBatch.undoneAt || !isAdmin || busy) return;
		try {
			await run('undoSettlement', { id: undoBatch.id }, 'Đã hoàn tác lần tối giản nợ.');
			undoOpen = false;
		} catch {
			/* Keep the confirmation available for a retry. */
		}
	}
</script>

<div class="page-heading">
	<div>
		<h1>Ma trận nợ nần</h1>
	</div>
</div>
{#if planError}<p class="notice warm" role="alert"><Clock size={18} />{planError}</p>{/if}
<Tooltip.Provider delayDuration={150}>
	<Tooltip.Root tether={matrixTooltip}>
		{#snippet children({ payload })}
			<section class="panel matrix-panel">
				<div class="table-scroll">
					<table class="matrix-table" onmouseleave={clearHover}>
						<thead>
							{#snippet summaryValue(amount: number, isHighest: boolean)}
								<span
									class="matrix-summary-value"
									class:is-zero={amount === 0}
									class:is-highest={isHighest}>{currency(amount)}</span
								>
							{/snippet}
							<tr>
								<th
									class="matrix-corner"
									aria-label="Hàng: Con nợ. Cột: Chủ nợ."
									onpointerenter={(event) => handleHover(event, null, null)}
								>
									<span class="matrix-column-label">Chủ nợ</span>
									<span class="matrix-row-label">Con nợ</span>
								</th>
								{#each members as member}
									{@const isHighestPaid =
										highestPaid > 0 && (cashflowTotals.get(member.id)?.paid ?? 0) === highestPaid}
									<th
										scope="col"
										title={member.name}
										aria-label={member.name}
										class:is-hover-col={hoveredCol === member.id}
										onpointerenter={(event) => handleHover(event, null, member.id)}
									>
										<div class="matrix-member-heading">
											<span class="matrix-member-avatar">
												<Avatar {member} size="small" />
												{#if isHighestPaid}
													<Crown class="matrix-member-crown" size={13} aria-hidden="true" />
												{/if}
											</span>
											<span class="matrix-member-name">{member.name.split(' ').slice(-1)[0]}</span>
										</div>
									</th>
								{/each}
							</tr>
							<tr class="matrix-summary-row matrix-paid-row">
								<th scope="row" onpointerenter={(event) => handleHover(event, null, null)}>Tổng đã trả</th>
								{#each members as member}
									{@const paid = cashflowTotals.get(member.id)?.paid ?? 0}
									<th
										scope="col"
										aria-label={`${member.name}, Tổng đã trả: ${currency(paid)}`}
										class:is-hover-col={hoveredCol === member.id}
										onpointerenter={(event) => handleHover(event, null, member.id)}
									>
										{@render summaryValue(paid, highestPaid > 0 && paid === highestPaid)}
									</th>
								{/each}
							</tr>
							<tr class="matrix-summary-row matrix-received-row">
								<th scope="row" onpointerenter={(event) => handleHover(event, null, null)}>Tổng đã nhận</th>
								{#each members as member}
									{@const received = cashflowTotals.get(member.id)?.received ?? 0}
									<th
										scope="col"
										aria-label={`${member.name}, Tổng đã nhận: ${currency(received)}`}
										class:is-hover-col={hoveredCol === member.id}
										onpointerenter={(event) => handleHover(event, null, member.id)}
									>
										{@render summaryValue(
											received,
											highestReceived > 0 && received === highestReceived
										)}
									</th>
								{/each}
							</tr>
							<tr class="matrix-net-row">
								<th scope="row" onpointerenter={(event) => handleHover(event, null, null)}>Tổng cộng</th>
								{#each members as member, index}
									{@const net = columnTotals[index]}
									<th
										scope="col"
										aria-label={`${member.name}, Tổng cộng: ${currency(net)}`}
										class:is-hover-col={hoveredCol === member.id}
										onpointerenter={(event) => handleHover(event, null, member.id)}
									>
										<strong
											class="matrix-net"
											class:net-owing={net > 0}
											class:net-owed={net < 0}
											class:net-lowest={net < 0 && net === lowestTotal}
											class:net-highest={net > 0 && net === highestTotal}>{currency(net)}</strong
										>
									</th>
								{/each}
							</tr>
						</thead>
						<tbody
							>{#each members as row}<tr
									><th
										scope="row"
										title={row.name}
										class:is-hover-row={hoveredRow === row.id}
										onpointerenter={(event) => handleHover(event, row.id, null)}
										><span>{row.name}</span></th
									>{#each members as column}{@const balance = pairBalance(
											appState.ledger,
											row.id,
											column.id
										)}<td
											class:self-cell={row.id === column.id}
											class:debt-cell={balance > 0}
											class:credit-cell={balance < 0}
											class:is-hover-row={hoveredRow === row.id}
											class:is-hover-col={hoveredCol === column.id}
											onpointerenter={(event) => handleHover(event, row.id, column.id)}
											>{#if row.id === column.id}—{:else if balance === 0}{currency(
													0
												)}{:else}{@const message =
													balance > 0
														? `${row.name} nợ ${column.name} ${currency(balance)}`
														: `${column.name} nợ ${row.name} ${currency(-balance)}`}
												<Tooltip.Trigger
													tether={matrixTooltip}
													payload={message}
													class="matrix-cell-trigger"
													aria-label={message}>{currency(balance)}</Tooltip.Trigger
												>
											{/if}</td
										>{/each}</tr
								>{/each}</tbody
						>
					</table>
				</div>
			</section>
			<Tooltip.Portal
				><Tooltip.Content
					role="tooltip"
					class="matrix-cell-tooltip"
					side="right"
					sideOffset={4}
					collisionPadding={12}>{payload}</Tooltip.Content
				></Tooltip.Portal
			>
		{/snippet}
	</Tooltip.Root>
</Tooltip.Provider>
{#if isAdmin}<Button class="simplify-button" onclick={preview} disabled={busy}
		><Scale size={20} /> Tối giản nợ</Button
	>{/if}
<div class="two-panels">
	<section class="panel info-panel">
		<div class="simplification-heading">
			<span class="feature-icon"><Scale size={22} /></span>
			<h2>Cách tối giản hoạt động</h2>
		</div>
		<ol class="simplification-steps">
			<li>Bước 1: Cân bằng nợ nần về 0</li>
			<li>Bước 2: Những người bị nợ gom hết tiền về cho nợ chúa</li>
			<li>Bước 3: Nợ chúa trả tiền cho toàn bộ người bị nợ</li>
		</ol>
		{#if !isAdmin}<p class="fine-print">Chỉ quản trị viên được tối giản nợ.</p>{/if}
	</section>
	<section class="panel">
		<div class="panel-heading">
			<h2>Lịch sử tối giản</h2>
			<span class="mini-pill">{appState.settlements.length} lần</span>
		</div>
		{#each settlementHistory.slice(0, historyLimit) as batch}<div
				class="settlement-history"
				data-settlement-id={batch.id}
			>
				<span class="stat-icon"><Scale size={17} /></span>
				<div class="settlement-history-details">
					<strong>Nợ chúa: {appState.members.find((m) => m.id === batch.hub)?.name}</strong><small
						>{dateTimeLabel(batch.date)} · {batch.entryCount} giao dịch được thêm vào Ledger</small
					>
					{#if batch.undoneAt}<small class="settlement-undone"
							>Đã hoàn tác bởi {appState.members.find((m) => m.id === batch.undoneBy)?.name ?? batch.undoneBy} ·
							{dateTimeLabel(batch.undoneAt)}</small
						>{/if}
				</div>
				{#if isAdmin && !batch.undoneAt}<Button
						variant="outline"
						disabled={busy}
						aria-label="Hoàn tác tối giản"
						onclick={() => {
							undoBatchId = batch.id;
							undoOpen = true;
						}}><Undo2 size={14} />Hoàn tác</Button
					>{/if}
			</div>{/each}{#if !appState.settlements.length}<div class="inline-empty">
				Chưa có lần tối giản nào.
			</div>{/if}
		{#if settlementHistory.length > historyLimit}<Button
				class="settlement-history-more"
				variant="outline"
				onclick={() => (historyLimit += 5)}>Xem thêm</Button
			>{/if}
	</section>
</div>
<Modal bind:open={undoOpen} title="Hoàn tác tối giản nợ" compact>
	{#if undoBatch}
		<p>
			Lần tối giản lúc {dateTimeLabel(undoBatch.date)} · Nợ chúa: {appState.members.find(
				(m) => m.id === undoBatch.hub
			)?.name ?? undoBatch.hub}.
		</p>
		{#if undoBatch.undoneAt}<p role="status">Lần tối giản này đã được hoàn tác.</p>
		{:else}
			<p>
				Hoàn tác sẽ thêm {undoBatch.entryCount} giao dịch bù trừ để đảo ngược lần tối giản này. Các giao dịch phát
				sinh sau đó được giữ nguyên.
			</p>
			<div class="modal-actions">
				<Button variant="outline" disabled={busy} onclick={() => (undoOpen = false)}>Hủy</Button><Button
					variant="destructive"
					disabled={busy || !isAdmin}
					onclick={undo}><Undo2 size={16} />{busy ? 'Đang hoàn tác…' : 'Xác nhận hoàn tác'}</Button
				>
			</div>
		{/if}
	{/if}
</Modal>
<Modal bind:open={confirmOpen} title="Xem lại phương án tối giản nợ" wide compact
	>{#if plan}<div class="notice">
			<ShieldCheck size={20} />
			<p>
				Nợ chúa: <strong>{hubName}</strong>. Sau khi tối giản, {plan.entries.length} giao dịch sẽ được thêm vào
				Ledger.
			</p>
		</div>
		<h3>Các khoản nợ sau tối giản</h3>
		<div class="review-lines">
			{#each plan.entries.filter((entry) => entry.type === 'debt') as entry}
				{@const debtor = appState.members.find((member) => member.id === entry.from)?.name ?? entry.from}
				{@const creditor = appState.members.find((member) => member.id === entry.to)?.name ?? entry.to}
				{@const toHub = entry.settlementStep === 2}
				<div>
					<span>
						<strong class={toHub ? 'negative' : 'positive'}>{debtor} nợ {creditor}</strong>
						<small>{toHub ? 'Gom tiền về nợ chúa' : 'Nợ chúa trả tiền cho người bị nợ'}</small>
					</span>
					<strong>{currency(entry.amount)}</strong>
				</div>
			{/each}
		</div>
		<div class="modal-actions">
			<Button variant="outline" onclick={() => (confirmOpen = false)}>Hủy</Button><Button
				disabled={busy || !plan.entries.length}
				onclick={commit}>Xác nhận tối giản</Button
			>
		</div>{/if}</Modal
>
