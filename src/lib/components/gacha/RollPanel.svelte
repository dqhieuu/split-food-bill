<script lang="ts">
	import { CalendarCheck, Ticket } from '@lucide/svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import {
		CARDS,
		FINISHES,
		RANKS,
		RATES,
		cardsOfRank,
		comboRate,
		fromPulledCards,
		spectacle,
		type PullResult
	} from '$lib/domain/gacha';
	import { CHRISTMAS, isChristmas } from '$lib/domain/christmas';
	import ChristmasPack from './ChristmasPack.svelte';
	import CardOpening from './CardOpening.svelte';
	import DogChase from './DogChase.svelte';
	import GachaCard from './GachaCard.svelte';
	import PullReveal from './PullReveal.svelte';
	import SoundToggle from './SoundToggle.svelte';

	let { store, oncheckin }: { store: GachaStore; /** Where more rolls come from. */ oncheckin: () => void } =
		$props();
	/** Held up on the stage while the pack is open, the rarest in the middle. */
	const FACES = [
		'cheems-ket-ong-khoi',
		'satan-gia-santa',
		'cheems-cuoi-cheems-loc',
		'cheems-strong-santa',
		'cheemsdoru'
	].flatMap((id) => CARDS.find((card) => card.id === id) ?? []);
	const festive = $derived(isChristmas(store.today));
	/** Shown ahead of the event as well, so that everyone knows when to come back. */
	const hasPack = $derived(store.today < CHRISTMAS.until);
	let picked = $state<'pack' | 'rates' | null>(null);
	const tab = $derived(hasPack ? (picked ?? 'pack') : 'rates');
	const BIG_PULL = 10;
	const sample = CARDS.find((card) => card.id === 'doge-kinh-ngau') ?? CARDS[0];
	const percent = (value: number) =>
		new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value) + '%';

	const fine = (value: number) =>
		new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: 2 }).format(value) + '%';

	let results = $state.raw<PullResult[]>([]);
	let open = $state(false);
	let error = $state('');
	let chase = $state.raw<Promise<PullResult[]> | null>(null);
	let opening = $state.raw<PullResult[] | null>(null);
	let waiting = $state(false);

	/** The server draws first; the chase only shows what is already in the collection. */
	function roll(count: number) {
		if (chase) return;
		gachaSound.unlock();
		error = '';
		open = false;
		const drawn = store.pull(count).then(fromPulledCards);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) void drawn.then(reveal, fail);
		else chase = drawn;
		waiting = true;
	}
	/** After the chase every dog gets its own opening; the summary follows. */
	function unpack(cards: PullResult[]) {
		chase = null;
		if (cards.length) opening = cards;
		else reveal(cards);
	}
	function reveal(cards: PullResult[]) {
		opening = null;
		waiting = false;
		results = cards;
		open = cards.length > 0;
	}
	function fail(cause: unknown) {
		chase = null;
		waiting = false;
		error = cause instanceof Error ? cause.message : 'Không quay được. Vui lòng thử lại.';
	}
</script>

{#snippet rollButtons()}
	<Button disabled={waiting || store.state.rolls < 1} onclick={() => roll(1)}>Quay 1 thẻ</Button>
	<Button variant="outline" disabled={waiting || store.state.rolls < BIG_PULL} onclick={() => roll(BIG_PULL)}>
		Quay {BIG_PULL} thẻ
	</Button>
{/snippet}

<section class="panel roll-panel" aria-labelledby="roll-title">
	<div class="panel-heading">
		<h2 id="roll-title">Quay thẻ</h2>
		<SoundToggle />
	</div>
	<div class="gacha-panel-body">
		<div class="roll-stage" class:festive>
			<div class="roll-fan" class:faces={festive} aria-hidden="true">
				{#if festive}
					{#each FACES as card, index (card.id)}
						<div style:--i={index - 2}><GachaCard {card} finish="color" eager /></div>
					{/each}
				{:else}
					{#each { length: 5 } as _, index (index)}
						<img src="/gacha/back.webp" alt="" width="360" height="480" style:--i={index - 2} />
					{/each}
				{/if}
			</div>
			<p class="roll-title">{festive ? 'Giáng sinh này con nào về trại?' : 'Hôm nay con nào về trại?'}</p>
			{#if festive}<p class="roll-lead">
					Thẻ Giáng sinh đang dễ ra gấp {CHRISTMAS.boost}, đến hết ngày 25/12.
				</p>{/if}
			<span class="roll-tickets">
				<Ticket size={18} aria-hidden="true" />Còn {store.state.rolls} lượt
			</span>
			<div class="roll-buttons">
				{#if store.state.rolls || !store.due}{@render rollButtons()}
				{:else}<Button onclick={oncheckin}>
						<CalendarCheck aria-hidden="true" />Điểm danh lấy lượt quay
					</Button>{/if}
			</div>
			{#if error}<p class="validation-error" role="alert">{error}</p>
			{:else if !store.state.rolls && !store.due}<p class="roll-lead">
					Hết lượt. Mai điểm danh sẽ có thêm.
				</p>{/if}
		</div>

		<div class="roll-side">
			{#if hasPack}
				<div class="style-tabs" role="group" aria-label="Trong bộ bài">
					<button type="button" aria-pressed={tab === 'pack'} onclick={() => (picked = 'pack')}>
						Pack Giáng sinh
					</button>
					<button type="button" aria-pressed={tab === 'rates'} onclick={() => (picked = 'rates')}>
						Tỉ lệ
					</button>
				</div>
			{/if}
			{#if tab === 'pack'}<ChristmasPack today={store.today} owned={store.state.cards} />
			{:else}
				<h3>Kiểu thẻ</h3>
				<ul class="finish-list">
					{#each FINISHES as finish}
						<li>
							<GachaCard card={sample} finish={finish.id} />
							<span>{finish.name}</span><strong>{percent(finish.rate)}</strong>
						</li>
					{/each}
				</ul>
				{@render rates()}
				<p class="gacha-note">Kẻ mạnh thì cần gì bảo hiểm</p>
			{/if}
		</div>
	</div>
</section>

{#snippet rates()}
	<table class="rate-table rate-matrix">
		<caption>Tỉ lệ mỗi lượt theo rank và kiểu thẻ</caption>
		<thead>
			<tr>
				<th scope="col">Rank</th>
				{#each FINISHES as finish}<th scope="col">{finish.name}</th>{/each}
				<th scope="col">Cả rank</th>
			</tr>
		</thead>
		<tbody>
			{#each RANKS as rank}
				<tr>
					<th scope="row">
						<img src={`/gacha/emblem-${rank.id.toLowerCase()}.webp`} alt="" width="136" height="136" /><span>
							{rank.name}<small>{rank.dogs}, {cardsOfRank(rank.id).length} thẻ</small>
						</span>
					</th>
					{#each FINISHES as finish}
						<td style:--rare={spectacle(rank.id, finish.id)}>{fine(comboRate(rank.id, finish.id))}</td>
					{/each}
					<td><strong>{percent(RATES[rank.id])}</strong></td>
				</tr>
			{/each}
		</tbody>
		<tfoot>
			<tr>
				<th scope="row">Mọi rank</th>
				{#each FINISHES as finish}<td><strong>{percent(finish.rate)}</strong></td>{/each}
				<td>100%</td>
			</tr>
		</tfoot>
	</table>
{/snippet}

{#if chase}<DogChase drawn={chase} onDone={unpack} onFail={fail} />{/if}
{#if opening}{@const cards = opening}<CardOpening results={cards} onDone={() => reveal(cards)} />{/if}

{#if results.length}
	<PullReveal bind:open {results}>
		{#snippet actions()}
			{@render rollButtons()}<span class="gacha-pill active">
				<Ticket size={16} aria-hidden="true" />Còn {store.state.rolls} lượt
			</span>
		{/snippet}
	</PullReveal>
{/if}
