<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import Modal from '$lib/components/Modal.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { CardCount } from '$lib/domain/farm/types';
	import { cardOf, finishName, preciousOf } from './FodderPicker.svelte';
	import KeyGuard from './KeyGuard.svelte';

	let {
		cards,
		title = '',
		risk = ''
	}: {
		/** What is about to go in. */
		cards: CardCount[];
		/** The question and what can go wrong, for `ask`. */
		title?: string;
		risk?: string;
	} = $props();

	const NAMES = 6;
	const nameAll = (list: CardCount[]) => {
		const names = list
			.slice(0, NAMES)
			.map(({ key, count }) => `${count} ${cardOf(key)?.name} (${cardOf(key)?.rank}, ${finishName(key)})`);
		return names.join(', ') + (list.length > NAMES ? ` và ${list.length - NAMES} loại nữa` : '');
	};
	const precious = $derived(preciousOf(cards));

	let question = $state.raw<{ names: string; run: () => void } | null>(null);
	/** Runs at once when nothing precious is in, otherwise after a yes. */
	export function ask(run: () => void) {
		if (precious.length) question = { names: nameAll(precious), run };
		else run();
	}
	function yes() {
		const run = question?.run;
		question = null;
		run?.();
	}
</script>

{#if precious.length}
	<p class="play-warn">Trong đó có đồ xịn: {nameAll(precious)}.</p>
{/if}

<Modal
	bind:open={() => question !== null, (next) => next || (question = null)}
	{title}
	description={risk}
	compact
>
	{#if question}
		<KeyGuard />
		<div class="precious">
			<p class="play-warn">Bạn đang bỏ vào {question.names}.</p>
			<p class="play-note">Giữ lại một bản trùng thì lỡ bị trộm vẫn có con thế chỗ.</p>
			<div class="play-buttons">
				<Button variant="outline" onclick={() => (question = null)}>Khoan đã</Button>
				<Button onclick={yes}>Cứ bỏ vào</Button>
			</div>
		</div>
	{/if}
</Modal>
