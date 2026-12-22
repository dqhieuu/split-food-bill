<script lang="ts">
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { FinishId } from '$lib/domain/check-in';
	import { CARDS, FINISHES, RANKS, type PullResult, type RankId } from '$lib/domain/gacha';
	import {
		collectionDays,
		pullStats,
		stagedPull,
		type CollectionDays,
		type OddsRow,
		type PullStats
	} from '$lib/domain/gacha-simulation';
	import CardOpening from './CardOpening.svelte';
	import DogChase from './DogChase.svelte';
	import OpeningLab from './OpeningLab.svelte';
	import PullReveal from './PullReveal.svelte';

	const PULL_CHOICES = [100, 1_000, 10_000, 100_000];
	const PLAYERS = 2_000;
	const GOALS = [0.5, 0.8, 0.9, 0.95, 1].map((share) => CARDS.length * share);
	const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

	let count = $state(1);
	let rank = $state<RankId | ''>('');
	let finish = $state<FinishId | ''>('');
	let chase = $state.raw<Promise<PullResult[]> | null>(null);
	let opening = $state.raw<PullResult[] | null>(null);
	let results = $state.raw<PullResult[]>([]);
	let open = $state(false);
	let pulls = $state(PULL_CHOICES[1]);
	let stats = $state.raw<PullStats | null>(null);
	let days = $state.raw<CollectionDays[] | null>(null);
	let busy = $state(false);

	const stage = () => stagedPull(count, { rank: rank || undefined, finish: finish || undefined });
	function unpack(cards: PullResult[]) {
		gachaSound.unlock();
		chase = null;
		open = false;
		opening = cards;
	}
	function show(cards: PullResult[]) {
		opening = null;
		gachaSound.unlock();
		chase = null;
		results = cards;
		open = true;
	}
	function play() {
		gachaSound.unlock();
		open = false;
		chase = Promise.resolve(stage());
	}
	/** Lets the button show its busy state before the browser is kept working. */
	async function compute(work: () => void) {
		busy = true;
		await new Promise((resolve) => setTimeout(resolve, 30));
		work();
		busy = false;
	}
</script>

{#snippet odds(caption: string, rows: OddsRow<string>[])}
	<table class="rate-table">
		<caption>{caption}</caption>
		<thead>
			<tr>
				<th scope="col">Loại</th><th scope="col">Số lần</th><th scope="col">Thực tế</th>
				<th scope="col">Lý thuyết</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.id)}
				<tr>
					<th scope="row">{row.name}</th>
					<td>{number.format(row.count)}</td>
					<td><strong>{number.format(row.actual)}%</strong></td>
					<td>{number.format(row.expected)}%</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/snippet}

<section class="panel pull-simulator" aria-labelledby="simulator-title">
	<div class="panel-heading">
		<div>
			<h2 id="simulator-title">Mô phỏng quay thẻ</h2>
			<p>Chạy trên trình duyệt. Không trừ lượt, không thêm thẻ vào bộ sưu tập.</p>
		</div>
	</div>
	<div class="gacha-panel-body">
		<div class="simulator-row">
			<label>
				<span>Số thẻ</span>
				<select bind:value={count}><option value={1}>x1</option><option value={10}>x10</option></select>
			</label>
			<label>
				<span>Rank</span>
				<select bind:value={rank}>
					<option value="">Ngẫu nhiên</option>
					{#each RANKS as { id, name }}<option value={id}>{name}</option>{/each}
				</select>
			</label>
			<label>
				<span>Kiểu thẻ</span>
				<select bind:value={finish}>
					<option value="">Ngẫu nhiên</option>
					{#each FINISHES as { id, name }}<option value={id}>{name}</option>{/each}
				</select>
			</label>
			<Button onclick={play}>Quay thử</Button>
			<Button variant="outline" onclick={() => unpack(stage())}>Mở thẻ luôn</Button>
		</div>
		{#if count > 1 && (rank || finish)}
			<p class="gacha-note">Một thẻ theo lựa chọn, 9 thẻ còn lại là Common thường.</p>
		{/if}

		<div class="simulator-row">
			<label>
				<span>Số lượt</span>
				<select bind:value={pulls}>
					{#each PULL_CHOICES as choice}<option value={choice}>{number.format(choice)}</option>{/each}
				</select>
			</label>
			<Button variant="outline" disabled={busy} onclick={() => compute(() => (stats = pullStats(pulls)))}>
				Thống kê tỉ lệ
			</Button>
			<Button
				variant="outline"
				disabled={busy}
				onclick={() => compute(() => (days = collectionDays(PLAYERS, GOALS)))}
			>
				Bao nhiêu ngày đủ bộ
			</Button>
		</div>

		{#if stats || days}
			<div class="simulator-results" aria-live="polite">
				{#if stats}
					{@render odds(`Rank, ${number.format(stats.pulls)} lượt`, stats.ranks)}
					{@render odds(`Kiểu thẻ, gặp ${stats.cards}/${CARDS.length} thẻ`, stats.finishes)}
				{/if}
				{#if days}
					<table class="rate-table">
						<caption>Số ngày gom thẻ, {number.format(PLAYERS)} người điểm danh đều</caption>
						<thead>
							<tr>
								<th scope="col">Số thẻ</th><th scope="col">Trung vị</th>
								<th scope="col">80% số người</th>
							</tr>
						</thead>
						<tbody>
							{#each days as row (row.cards)}
								<tr>
									<th scope="row">{row.cards}/{CARDS.length}</th>
									<td><strong>{number.format(row.median)} ngày</strong></td>
									<td>{number.format(row.low)}–{number.format(row.high)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{/if}
			</div>
		{/if}
		<OpeningLab />
	</div>
</section>

{#if chase}<DogChase drawn={chase} onDone={unpack} onFail={() => (chase = null)} />{/if}
{#if opening}{@const cards = opening}<CardOpening results={cards} onDone={() => show(cards)} />{/if}
{#if results.length}
	<PullReveal bind:open {results}>
		{#snippet actions()}
			<Button onclick={play}>Quay thử lại</Button>
			<span class="gacha-pill">Mô phỏng, không lưu</span>
		{/snippet}
	</PullReveal>
{/if}

<style>
	.pull-simulator {
		margin-bottom: calc(var(--spacing) * 6);
	}

	.simulator-row {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: calc(var(--spacing) * 3);
	}

	.simulator-row + .simulator-row,
	.gacha-note + .simulator-row {
		margin-top: calc(var(--spacing) * 4);
	}

	.simulator-row label {
		display: grid;
		gap: var(--spacing);
		font-size: var(--md-sys-typescale-label-large-size);
	}

	.simulator-row select {
		min-width: 8rem;
	}

	.simulator-row :global(button) {
		min-height: 2.5rem;
	}

	.gacha-note {
		margin-top: calc(var(--spacing) * 2);
	}

	.simulator-results {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
		align-items: start;
		gap: calc(var(--spacing) * 6);
		margin-top: calc(var(--spacing) * 5);
	}
</style>
