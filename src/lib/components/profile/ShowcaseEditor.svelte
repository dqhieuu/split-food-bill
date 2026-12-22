<script lang="ts">
	import { untrack } from 'svelte';
	import { X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import type { HungCard } from '$lib/domain/check-in';
	import { finishOf } from '$lib/domain/gacha';
	import {
		SHOWCASE_SIZE,
		hungCards,
		ownedDogs,
		sameCard,
		toSlots,
		toggleSlot,
		type DogPrinting,
		type Slot
	} from '$lib/domain/showcase';
	import GachaCard from '../gacha/GachaCard.svelte';
	import Modal from '../Modal.svelte';

	let { open = $bindable(false), store }: { open: boolean; store: GachaStore } = $props();
	let slots = $state.raw<Slot[]>(toSlots([]));
	let saving = $state(false);
	let error = $state('');
	const owned = $derived(ownedDogs(store.state));
	const chosen = $derived(slots.filter((slot) => slot !== null));
	const full = $derived(chosen.length === SHOWCASE_SIZE);
	const toHung = ({ card, finish }: DogPrinting): HungCard => ({ cardId: card.id, finish });

	$effect(() => {
		if (!open) return;
		untrack(() => {
			slots = toSlots(hungCards(store.state.showcase ?? []).map(toHung));
			error = '';
		});
	});

	async function save() {
		if (saving) return;
		saving = true;
		error = '';
		try {
			await store.hang(chosen);
			open = false;
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Chưa lưu được thẻ treo.';
		} finally {
			saving = false;
		}
	}
</script>

<Modal
	bind:open
	title="Chọn chó để treo"
	description="Bấm vào thẻ để treo, bấm lại để gỡ."
	wide
	locked={saving}
>
	<ol class="hook-tray" aria-label="Thẻ đang treo">
		{#each slots as slot, index}
			{@const printing = slot && hungCards([slot])[0]}
			<li>
				<button
					type="button"
					aria-label={printing
						? `Gỡ ${printing.card.name}, bản ${finishOf(printing.finish).name}`
						: `Móc ${index + 1} đang trống`}
					aria-disabled={!printing}
					disabled={saving}
					onclick={() => {
						if (slot) slots = toggleSlot(slots, slot);
					}}
				>
					{#if printing}<GachaCard card={printing.card} finish={printing.finish} eager /><span
							class="hook-remove"
							aria-hidden="true"
						>
							<X size={14} />
						</span>{/if}
				</button>
			</li>
		{/each}
	</ol>
	<p class="gacha-note" role="status">
		{full
			? `Đã treo đủ ${SHOWCASE_SIZE} thẻ. Gỡ một thẻ nếu muốn đổi.`
			: `Đang treo ${chosen.length}/${SHOWCASE_SIZE} thẻ.`}
	</p>
	<ul class="collection-grid showcase-choices" aria-label="Thẻ chó bạn đang có">
		{#each owned as printing (printing.card.id + printing.finish)}
			{@const hung = toHung(printing)}
			{@const picked = slots.some((slot) => sameCard(slot, hung))}
			<li>
				<button
					type="button"
					aria-pressed={picked}
					disabled={saving || (full && !picked)}
					onclick={() => (slots = toggleSlot(slots, hung))}
				>
					<GachaCard card={printing.card} finish={printing.finish} />
					<span class="card-caption">
						{printing.card.name}<small>{finishOf(printing.finish).name}</small>
					</span>
				</button>
			</li>
		{/each}
	</ul>
	<div class="showcase-actions">
		{#if error}<p class="validation-error" role="alert">{error}</p>{/if}
		<Button variant="outline" disabled={saving} onclick={() => (open = false)}>Huỷ</Button>
		<Button disabled={saving} onclick={save}>{saving ? 'Đang lưu…' : 'Lưu thẻ treo'}</Button>
	</div>
</Modal>
