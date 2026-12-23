<script lang="ts" module>
	import { parseKey } from '$lib/domain/farm/cards';
	import type { ItemId, LogEntry, Neighbour, RaidReply } from '$lib/domain/farm/types';

	type Yard = Pick<Neighbour, 'level' | 'era' | 'wall' | 'dogs' | 'guards'>;
	const AS_THIEF = ['raid-won', 'raid-revenge', 'raid-lost', 'raid-escaped', 'raid-cancelled'];
	const AS_OWNER = ['robbed', 'guarded'];
	/**
	 * A diary line as something to play, with a plain yard; null when it lacks what the show needs. It uses that line
	 * alone, so a thief whose name is missing there stays unknown.
	 */
	export function raidOf({ type, key, value, event, chance, tools, bones, who }: LogEntry) {
		const atHome = AS_OWNER.includes(type);
		if (!(atHome || AS_THIEF.includes(type)) || !key || chance === undefined || !parseKey(key)) return null;
		const reply: RaidReply = {
			won: ['raid-won', 'raid-revenge', 'robbed'].includes(type),
			key,
			// The diary does not keep the chance before the event.
			before: chance,
			chance,
			event: event ?? null,
			// The owner's line has bones, if only 0, for a thief who was bitten.
			bitten: type === 'raid-lost' || (type === 'guarded' && bones !== undefined),
			fine: Math.abs(bones ?? 0),
			cancelled: type === 'raid-cancelled'
		};
		const host: Yard = { level: 1, era: null, wall: null, dogs: [{ key, plus: value ?? 0 }], guards: [] };
		const carried: ItemId[] = atHome && !who ? [] : (tools ?? []);
		return { reply, host, revenge: type === 'raid-revenge', atHome, tools: carried };
	}
</script>

<script lang="ts">
	import '$lib/styles/views/farm-play.css';
	import { onMount, untrack } from 'svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { raidEvent } from '$lib/domain/farm/events';
	import { ITEMS } from '$lib/domain/farm/items';
	import { isColored } from '$lib/domain/gacha';
	import FarmScene from './FarmScene.svelte';
	import ItemArt from './ItemArt.svelte';
	import KeyGuard from './KeyGuard.svelte';
	import OddsBar, { calm, percent } from './OddsBar.svelte';
	import { placeDogs } from './art';

	/** Plays back what the server already decided; nothing here has a say in it. */
	let {
		reply,
		host,
		name,
		revenge,
		atHome = false,
		tools = [],
		back = 'Về nhà',
		onDone
	}: {
		reply: RaidReply;
		host: Yard;
		/** Whose yard it is, or with `atHome` who climbed in. */
		name: string;
		revenge: boolean;
		/** The member watches a thief in their own yard. */
		atHome?: boolean;
		tools?: ItemId[];
		back?: string;
		onDone: () => void;
	} = $props();

	const SNEAK_MS = 2400;
	const EVENT_MS = 3400;
	const event = $derived(raidEvent(reply.event));
	/** Some stories close with a mark of their own. */
	const story = $derived(event ? event.text + (/[.!?]"?$/.test(event.text) ? '' : '.') : '');
	const printing = $derived(parseKey(reply.key));
	const dog = $derived(
		host.dogs.find(({ key }) => key === reply.key)?.name || printing?.card.name || 'con chó'
	);
	type Ending = 'won' | 'bitten' | 'escaped' | 'chicken' | 'cancelled';
	const ending = $derived<Ending>(
		reply.cancelled
			? 'cancelled'
			: reply.won
				? 'won'
				: event?.chicken
					? 'chicken'
					: reply.bitten
						? 'bitten'
						: 'escaped'
	);
	let phase = $state<'sneak' | 'event' | 'end'>(untrack(() => (calm() ? 'end' : 'sneak')));
	let timer: ReturnType<typeof setTimeout> | undefined;

	/** Where the dog stands, so the thief walks up to it and not to the middle of the yard. */
	const spot = $derived(
		placeDogs(host.dogs.map(({ key }) => key))[host.dogs.findIndex(({ key }) => key === reply.key)]
	);
	const gone = $derived(phase === 'end' && ending === 'won');
	const pack = $derived(gone ? host.dogs.filter(({ key }) => key !== reply.key) : host.dogs);

	const TITLES: Record<Ending, string> = $derived(
		atHome
			? {
					won: 'Mất chó rồi!',
					bitten: 'Cắn trúng rồi!',
					escaped: 'Giữ được rồi!',
					chicken: 'Cục tác?',
					cancelled: 'Hủy chuyến'
				}
			: {
					won: revenge ? 'Đòi được rồi!' : 'Ôm được về!',
					bitten: 'Bị chó cắn!',
					escaped: 'Hụt, nhưng chạy thoát',
					chicken: 'Cục tác?',
					cancelled: 'Hủy chuyến'
				}
	);
	const TEXTS: Record<Ending, string> = $derived(
		atHome
			? {
					won: `${name} ôm ${dog} đi mất, cả cấp cộng cũng đi theo. Cái bát vẫn còn ấm.`,
					bitten: reply.fine
						? `${name} về tay không, còn phải để lại ${reply.fine.toLocaleString('vi-VN')} xương tiền đền.`
						: `${name} về tay không, mông in đủ hàm răng của cả đàn.`,
					escaped: `${name} về tay không. Cả đàn vẫn còn đủ, chỉ hơi mất ngủ.`,
					chicken: `${name} ôm nhầm con gà ra tới ngõ. Cả đàn cười tới sáng.`,
					cancelled: `${name} đổi ý giữa đường.`
				}
			: {
					won: `${dog} đã ở nhà bạn, cả cấp cộng cũng theo về. Nó chưa hỏi gì, chỉ hỏi mấy giờ ăn.`,
					bitten: reply.fine
						? `Cả đàn nhà ${name} thay nhau cắn. Đền ${reply.fine.toLocaleString('vi-VN')} xương rồi mới được thả.`
						: `Cả đàn nhà ${name} thay nhau cắn. Ví rỗng nên khỏi đền, được thả vì tội nghiệp.`,
					escaped: 'Không bắt được con nào, cũng không mất gì. Coi như đi tập thể dục.',
					chicken: 'Ra tới ngõ mới biết đang ôm con gà. Không ai cắn, không phải đền, chỉ hơi quê.',
					cancelled: event?.cancel
						? 'Trèo vào mới biết là nhà mình. Vẫn còn nguyên lượt trộm hôm nay.'
						: 'Tới nơi thì cửa đóng then cài mất rồi. Vẫn còn nguyên lượt trộm hôm nay.'
				}
	);

	onMount(() => {
		if (phase === 'sneak') timer = setTimeout(event ? meet : end, SNEAK_MS);
		return () => {
			clearTimeout(timer);
			gachaSound.play((synth) => synth.stop());
		};
	});
	function meet() {
		phase = 'event';
		gachaSound.play((synth) => synth.knock(EVENT_MS / 2000));
		timer = setTimeout(end, EVENT_MS);
	}
	function end() {
		clearTimeout(timer);
		if (phase === 'end') return;
		phase = 'end';
		if (reply.won && printing)
			gachaSound.play((synth) =>
				synth.burst({ finish: printing.finish, legendary: ['SSR', 'UR'].includes(printing.card.rank) })
			);
	}
	const close = () => (phase === 'end' ? onDone() : end());
</script>

{#snippet thief()}
	<svg class="thief" viewBox="0 0 120 170" aria-hidden="true">
		<ellipse class="shade" cx="58" cy="164" rx="38" ry="5" />
		<path class="leg" d="M48 116 38 160h-12" />
		<path class="leg second" d="M66 116 74 160h12" />
		<path class="coat" d="M34 62c8-10 40-10 48 0l6 60c-18 8-42 8-60 0Z" />
		<path class="arm" d="M78 72 104 92 98 104" />
		<circle class="face" cx="58" cy="38" r="25" />
		<path class="mask" d="M33 32c16-6 34-6 50 0v13c-16 5-34 5-50 0Z" />
		<circle class="eye" cx="48" cy="38" r="4" /><circle class="eye" cx="69" cy="38" r="4" />
		<path class="cap" d="M32 28C34 2 82 2 84 28c-18-7-34-7-52 0Z" />
	</svg>
{/snippet}

<KeyGuard />
<Dialog.Root open onOpenChange={(open) => !open && close()}>
	<Dialog.Content fullscreen showCloseButton={false} class="chase-dialog">
		<Dialog.Title class="sr-only">{atHome ? 'Vụ trộm ở nhà bạn' : `Đi trộm nhà ${name}`}</Dialog.Title>
		<Dialog.Description class="sr-only">Chạm để xem ngay kết quả.</Dialog.Description>
		<div
			class="show raid-show"
			data-phase={phase}
			data-ending={phase === 'end' ? ending : undefined}
			style:--spot={`${spot?.x ?? 40}%`}
			style:--floor={`${100 - (spot?.y ?? 90)}%`}
			style:--sneak={`${SNEAK_MS}ms`}
		>
			<div class="raid-yard">
				<div inert>
					<FarmScene
						level={host.level}
						era={host.era}
						wall={host.wall}
						dogs={pack}
						guards={host.guards}
						boxes={0}
						glitter={false}
						onpick={() => {}}
						calm
					/>
				</div>
				<span class="raid-night"></span>
				<div class="raid-thief">
					{@render thief()}
					{#if gone && printing}
						<img
							class="raid-loot"
							src={`/gacha/${printing.card.id}${isColored(printing.finish) ? '-color' : ''}.webp`}
							alt=""
							width="360"
							height="480"
						/>
					{/if}
					{#if phase === 'end' && ending === 'chicken'}
						<svg class="raid-loot chicken" viewBox="0 0 100 100" aria-hidden="true">
							<path class="comb" d="M58 22c-2-12 8-12 8-4 4-8 12-2 8 6Z" />
							<path
								class="hen"
								d="M14 50c10 4 16 2 24-4 6-18 18-26 32-24 12 2 14 14 10 24 4 26-10 40-32 40S14 74 14 50Z"
							/>
							<path class="beak" d="M80 34 94 39 80 44Z" /><circle class="ink" cx="71" cy="34" r="3" />
							<path class="feet" d="M42 86v10M54 86v10" />
						</svg>
					{/if}
				</div>
				{#if phase === 'end' && ending === 'bitten'}<span class="raid-bite" aria-hidden="true">
						Cạp!
					</span>{/if}
				{#if phase === 'event' && event}
					<div class="raid-event" role="status">
						<strong>{event.title}</strong>
						{#if !atHome}<p>{event.text}</p>{/if}
						<small>{event.note}</small>
						{#if reply.chance !== reply.before}
							<p class="raid-shift number" class:up={reply.chance > reply.before}>
								<span>{percent(reply.before)}</span><span aria-hidden="true">→</span><span class="sr-only">
									thành
								</span>
								<strong>{percent(reply.chance)}</strong>
							</p>
						{/if}
					</div>
				{/if}
			</div>
			{#if phase !== 'end'}<button type="button" class="show-tap" aria-label="Xem ngay" onclick={end}
				></button>{/if}
			<div class="show-text" role="status">
				{#if phase === 'end'}
					<strong>{TITLES[ending]}</strong>
					<p>{TEXTS[ending]}</p>
					{#if event}
						<p class="raid-recap">
							Trên đường: <b>{event.title}</b>. {atHome ? '' : story}
							{event.points
								? reply.before === reply.chance
									? `Tỉ lệ sau đó là ${percent(reply.chance)}.`
									: `Tỉ lệ từ ${percent(reply.before)} thành ${percent(reply.chance)}.`
								: `${event.note}.`}
							{event.gift && !atHome ? `Nhặt được ${ITEMS[event.gift].name}.` : ''}
						</p>
					{/if}
					{#if tools.length}
						<p class="raid-recap raid-tools">
							Mang theo:
							{#each tools as id (id)}<span><ItemArt {id} size={28} />{ITEMS[id].name}</span>{/each}
						</p>
					{/if}
					{#if ending !== 'cancelled'}
						<OddsBar
							small
							label="Tỉ lệ của chuyến này, đã tính cả bẫy"
							hit={reply.won ? 'won' : 'lost'}
							parts={[
								{ id: 'won', label: 'Trộm được', chance: reply.chance },
								{ id: 'lost', label: 'Trộm hụt', chance: 1 - reply.chance }
							]}
						/>
					{/if}
					<Button class="show-close" onclick={close}>{back}</Button>
				{:else if phase === 'event'}
					<p>Có chuyện trên đường…</p>
				{:else}
					<p>
						{atHome
							? `${name} đang nhón chân vào nhà bạn, nhắm ${dog}…`
							: `Đang nhón chân vào nhà ${name}, nhắm ${dog}…`}
					</p>
				{/if}
			</div>
		</div>
	</Dialog.Content>
</Dialog.Root>

<style>
	.raid-tools,
	.raid-tools span {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0.25rem 0.75rem;
	}

	.raid-tools span {
		gap: 0.375rem;
	}
</style>
