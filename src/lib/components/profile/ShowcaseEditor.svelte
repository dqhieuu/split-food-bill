<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { X } from '@lucide/svelte';
	import { cardDrag } from '$lib/client/card-drag';
	import { Button } from '$lib/components/ui/button';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import type { HungCard } from '$lib/domain/check-in';
	import type { Loss } from '$lib/domain/farm/marks';
	import { finishOf } from '$lib/domain/gacha';
	import {
		SHOWCASE_SIZE,
		hungCards,
		ownedDogs,
		placeSlot,
		sameCard,
		toSlots,
		toggleSlot,
		type DogPrinting,
		type Slot
	} from '$lib/domain/showcase';
	import GachaCard from '../gacha/GachaCard.svelte';
	import Modal from '../Modal.svelte';
	import LostMark, { LOSS_WORDS } from './LostMark.svelte';

	/** Dropping a hung card on the list takes it down. */
	const TAKE_DOWN = -1;
	let {
		open = $bindable(false),
		store,
		isLost
	}: {
		open: boolean;
		store: GachaStore;
		/** How a hung dog was lost, for those the member no longer holds. */
		isLost: (printing: DogPrinting) => Loss | undefined;
	} = $props();
	let slots = $state.raw<Slot[]>(toSlots([]));
	let list = $state<HTMLElement>();
	let saving = $state(false);
	let error = $state('');
	const toHung = ({ card, finish }: DogPrinting): HungCard => ({ cardId: card.id, finish });
	const owned = $derived(ownedDogs(store.state));
	const waiting = $derived(owned.map(toHung).filter((hung) => !slots.some((slot) => sameCard(slot, hung))));
	const chosen = $derived(slots.filter((slot) => slot !== null));
	const full = $derived(chosen.length === SHOWCASE_SIZE);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			slots = toSlots(hungCards(store.state.showcase ?? []).map(toHung));
			error = '';
		});
	});

	/** The picked card leaves the list, so keyboard focus moves on to the one that takes its place. */
	async function pick(index: number) {
		if (full) return;
		slots = toggleSlot(slots, waiting[index]);
		await tick();
		const buttons = list?.querySelectorAll('button') ?? [];
		buttons[Math.min(index, buttons.length - 1)]?.focus({ preventScroll: true });
	}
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
	description="Bấm hoặc kéo thẻ lên móc để treo. Bấm hoặc kéo xuống để gỡ."
	wide
	locked={saving}
>
	<ol class="hook-tray" aria-label="Thẻ đang treo">
		{#each slots as slot, index}
			{@const printing = slot && hungCards([slot])[0]}
			{@const how = printing && isLost(printing)}
			<li data-hook={index}>
				<button
					type="button"
					use:cardDrag={{
						enabled: !!slot && !saving,
						onDrop: (to) => {
							if (slot) slots = to === TAKE_DOWN ? toggleSlot(slots, slot) : placeSlot(slots, slot, to);
						}
					}}
					aria-label={printing
						? `Gỡ ${printing.card.name}, bản ${finishOf(printing.finish).name}${how ? `, ${LOSS_WORDS[how]}` : ''}`
						: `Móc ${index + 1} đang trống`}
					aria-disabled={!printing}
					disabled={saving}
					onclick={() => {
						if (slot) slots = toggleSlot(slots, slot);
					}}
				>
					{#if printing}<GachaCard card={printing.card} finish={printing.finish} eager />{#if how}<LostMark
								{how}
							/>{/if}<span
							class="hook-remove"
							aria-hidden="true"
						>
							<X size={14} />
						</span>{/if}
				</button>
			</li>
		{/each}
	</ol>
	<div class="showcase-choices" data-hook={TAKE_DOWN}>
		<p class="gacha-note" role="status">
			{full
				? `Đã treo đủ ${SHOWCASE_SIZE} thẻ. Kéo thẻ khác đè lên để thay, hoặc kéo một thẻ xuống để gỡ.`
				: `Đang treo ${chosen.length}/${SHOWCASE_SIZE} thẻ.`}
			<span class="touch-hint">Giữ thẻ một chút rồi kéo.</span>
		</p>
		<ul class="collection-grid" aria-label="Thẻ chó chưa treo" bind:this={list}>
			{#each waiting as hung, index (hung.cardId + hung.finish)}
				{@const { card, finish } = hungCards([hung])[0]}
				<li>
					<button
						type="button"
						aria-disabled={full}
						disabled={saving}
						use:cardDrag={{ enabled: !saving, onDrop: (to) => (slots = placeSlot(slots, hung, to)) }}
						onclick={() => pick(index)}
					>
						<GachaCard {card} {finish} />
						<span class="card-caption">{card.name}<small>{finishOf(finish).name}</small></span>
					</button>
				</li>
			{/each}
		</ul>
	</div>
	<div class="showcase-actions">
		{#if error}<p class="validation-error" role="alert">{error}</p>{/if}
		<Button variant="outline" disabled={saving} onclick={() => (open = false)}>Huỷ</Button>
		<Button disabled={saving} onclick={save}>{saving ? 'Đang lưu…' : 'Lưu thẻ treo'}</Button>
	</div>
</Modal>
