<script lang="ts" module>
	import { parseKey } from '$lib/domain/farm/cards';
	import type { CardKey, LogEntry, SmashOutcome, SmashReply } from '$lib/domain/farm/types';

	export const OUTCOMES: { id: SmashOutcome; label: string }[] = [
		{ id: 'up', label: 'Lên cấp' },
		{ id: 'keep', label: 'Giữ cấp' },
		{ id: 'drop', label: 'Tụt 1 cấp' },
		{ id: 'break', label: 'Vỡ, mất chó' }
	];
	/** The diary keeps only the chance to go up, so `odds` is missing there. */
	export type Smashed = Omit<SmashReply, 'odds'> & { odds?: SmashReply['odds']; chance?: number };

	const STEP: Record<Exclude<SmashOutcome, 'break'>, number> = { up: 0, keep: -1, drop: -2 };
	/** A diary line as something to play; null when it lacks what the show needs. */
	export function smashOf({ type, key, value, chance }: LogEntry) {
		const outcome = OUTCOMES.find(({ id }) => type === `smash-${id}`)?.id;
		if (!outcome || !key || !value || !parseKey(key)) return null;
		const to = outcome === 'break' ? 0 : Math.max(0, value + STEP[outcome]);
		const reply: Smashed = { outcome, from: value - 1, to, chance };
		return { dog: key, from: value - 1, reply };
	}
</script>

<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { onDestroy, untrack } from 'svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import GachaCard from '../gacha/GachaCard.svelte';
	import SoundToggle from '../gacha/SoundToggle.svelte';
	import { fullName } from './FodderPicker.svelte';
	import KeyGuard from './KeyGuard.svelte';
	import OddsBar, { calm } from './OddsBar.svelte';

	/** Plays back what the server already decided; nothing here has a say in it. */
	let {
		dog,
		from,
		reply,
		replaced,
		back = 'Về lò',
		onDone
	}: {
		dog: CardKey;
		from: number;
		/** Null while the answer is on its way: the hammer taps until it comes. */
		reply: Smashed | null;
		/** Whether a spare took the place of the broken one. The diary does not know, so nothing is said there. */
		replaced?: boolean;
		back?: string;
		onDone: () => void;
	} = $props();

	const { card, finish: printing } = $derived(parseKey(dog)!);
	const WAIT_MS = 700;
	const STRIKE_MS = 1300;
	const WORDS: Record<SmashOutcome, string[]> = {
		up: [
			'Keng! Nó tự thấy mình đắt giá hẳn ra.',
			'Lên thật. Cả đàn nhìn nó bằng con mắt khác.',
			'Thợ lò cũng bất ngờ, nhưng cố không để lộ.'
		],
		keep: [
			'Búa nảy ra. Con chó chớp mắt một cái.',
			'Không lên, không xuống. Chỉ có phôi là mất thật.',
			'Nó ngủ quên giữa chừng nên không tính.'
		],
		drop: [
			'Đập hơi lệch tay. Nó dỗi, tụt một cấp.',
			'Nó xẹp xuống một chút. Đừng nhìn nó lâu quá.',
			'Tụt một cấp. Thợ lò đổ lỗi cho cái búa.'
		],
		break: ['Một phút mặc niệm. Xin đừng ai cười.', 'Nó đi thanh thản, trên tay thợ lò.']
	};
	const luck = Math.random();
	const words = $derived(reply ? WORDS[reply.outcome][Math.floor(luck * WORDS[reply.outcome].length)] : '');
	const parts = $derived.by(() => {
		const { odds, chance } = reply ?? {};
		if (odds) return OUTCOMES.map(({ id, label }) => ({ id: id as string, label, chance: odds[id] }));
		if (chance === undefined) return [];
		return [
			{ id: 'up', label: 'Lên cấp', chance },
			{ id: 'miss', label: 'Không lên', chance: 1 - chance }
		];
	});

	const started = performance.now();
	let phase = $state<'wait' | 'strike' | 'done'>(calm() ? 'done' : 'wait');
	const outcome = $derived(phase === 'done' ? reply?.outcome : undefined);
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		if (!reply || untrack(() => phase) !== 'wait') return;
		timer = setTimeout(strike, Math.max(0, WAIT_MS - (performance.now() - started)));
	});
	onDestroy(() => {
		clearTimeout(timer);
		gachaSound.play((synth) => synth.stop());
	});

	function strike() {
		phase = 'strike';
		gachaSound.play((synth) => synth.knock(STRIKE_MS / 1000));
		timer = setTimeout(finish, STRIKE_MS);
	}
	function finish() {
		clearTimeout(timer);
		if (!reply) return;
		phase = 'done';
		if (reply.outcome === 'up') {
			const legendary = ['SSR', 'UR'].includes(card.rank);
			gachaSound.play((synth) => synth.burst({ finish: printing, legendary }));
		}
	}
	function close() {
		if (!reply) return;
		if (phase === 'done') onDone();
		else finish();
	}
</script>

<KeyGuard />
<Dialog.Root open onOpenChange={(open) => !open && close()}>
	<Dialog.Content fullscreen showCloseButton={false} class="chase-dialog">
		<Dialog.Title class="sr-only">Đập {fullName(dog)}</Dialog.Title>
		<Dialog.Description class="sr-only">Chạm để xem ngay kết quả.</Dialog.Description>
		<div class="show smash-show" data-phase={phase} data-outcome={outcome}>
			<div class="smash-stage">
				<div class="smash-glow"></div>
				<div class="smash-card">
					{#if outcome === 'break'}
						{#each { length: 6 } as _, piece (piece)}
							<span class="shard-piece" style:--piece={piece} data-piece={piece}>
								<GachaCard {card} finish={printing} eager />
							</span>
						{/each}
						<span class="ghost"><GachaCard {card} finish={printing} eager /></span>
					{:else}
						<GachaCard {card} finish={printing} eager live />
						<span class="smash-plus">+{outcome && reply ? reply.to : from}</span>
					{/if}
				</div>
				<svg class="hammer" viewBox="0 0 160 160" aria-hidden="true">
					<path class="wood" d="M74 60 92 60 98 152 68 152Z" />
					<path class="iron" d="M22 18h112c10 0 14 8 14 24s-4 24-14 24H22c-8 0-12-8-12-24s4-24 12-24Z" />
					<path class="glint" d="M28 30h92" />
				</svg>
				{#if outcome === 'up'}
					{#each { length: 14 } as _, spark (spark)}<i class="spark" style:--i={spark}></i>{/each}
				{/if}
			</div>
			{#if !outcome}<button type="button" class="show-tap" aria-label="Xem ngay" onclick={finish}
				></button>{/if}
			<div class="show-text" role="status">
				{#if outcome && reply}
					<strong>
						{outcome === 'up'
							? `Lên +${reply.to}!`
							: outcome === 'keep'
								? `Vẫn +${reply.to}`
								: outcome === 'drop'
									? `Tụt còn +${reply.to}`
									: 'Vỡ mất rồi'}
					</strong>
					<p>{words}</p>
					{#if outcome === 'break' && replaced !== undefined}
						<p>
							{replaced
								? 'Vẫn còn bản trùng nên nó thế chỗ, bắt đầu lại từ +0.'
								: 'Album vẫn ghi "đã từng có".'}
						</p>
					{/if}
					{#if parts.length}
						<OddsBar
							small
							label="Tỉ lệ của lần đập này"
							hit={parts.some(({ id }) => id === outcome) ? outcome : 'miss'}
							{parts}
						/>
					{/if}
					<Button class="show-close" onclick={close}>{back}</Button>
				{:else}
					<p>Đang đập {card.name} lên +{from + 1}…</p>
				{/if}
			</div>
			<SoundToggle class="chase-skip chase-sound show-sound" />
		</div>
	</Dialog.Content>
</Dialog.Root>
