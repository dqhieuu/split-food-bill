<script lang="ts">
	import { Play } from '@lucide/svelte';
	import { gachaSound } from '$lib/client/gacha-sound.svelte';
	import { Button } from '$lib/components/ui/button';
	import type { FinishId } from '$lib/domain/check-in';
	import { FINISHES, RANKS, openingTimes, type PullResult, type RankId } from '$lib/domain/gacha';
	import {
		COMBOS,
		ROLLS_PER_DAY,
		chanceOfAll,
		chanceWithin,
		exampleOf,
		rollsForAll,
		type Combo
	} from '$lib/domain/gacha-simulation';
	import CardOpening from './CardOpening.svelte';

	const SCENES: Record<RankId, string> = {
		C: 'Hộp carton bật nắp',
		U: 'Chuồng chó bay nóc',
		R: 'Khúc xương bị gặm gãy',
		SR: 'Chó đào được rương',
		SSR: 'Chó hú vỡ mặt trăng',
		UR: 'Bàn chân từ trời giáng xuống'
	};
	const BLASTS: Record<FinishId, string> = {
		plain: 'Mực đen trắng',
		color: 'Sơn văng',
		foil: 'Mảnh gương',
		prism: 'Sơn, gương, đường hầm'
	};
	const ROLL_CHOICES = [
		{ rolls: 1, label: '1 lượt' },
		{ rolls: 10, label: '10 lượt (x10)' },
		{ rolls: 60, label: '60 lượt, một tháng' },
		{ rolls: 730, label: '730 lượt, một năm' },
		{ rolls: 7_300, label: '7.300 lượt, mười năm' }
	];
	const averageRolls = rollsForAll();
	const averageYears = averageRolls / ROLLS_PER_DAY / 365;

	const format = (value: number, digits = 3) =>
		new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: digits }).format(value);
	/** Never claims 100% or 0% for something that is merely very likely or unlikely. */
	function chance(value: number) {
		if (value > 0.9999) return '>99,99%';
		if (value > 0 && value < 1e-6) return '<0,0001%';
		return `${format(value * 100, value > 0.99 ? 4 : 2)}%`;
	}
	const comboOf = (rank: RankId, finish: FinishId) =>
		COMBOS.find((combo) => combo.rank === rank && combo.finish === finish) as Combo;
	const seconds = ({ rank, finish }: Combo) => {
		const { tease, hold } = openingTimes(rank, finish, false);
		return format((tease + hold) / 1000, 2);
	};

	let rolls = $state(10);
	let playing = $state.raw<PullResult[] | null>(null);
	function play(combos: Combo[]) {
		gachaSound.unlock();
		playing = combos.map((combo) => exampleOf(combo));
	}
</script>

<section class="opening-lab" aria-labelledby="lab-title">
	<header>
		<div>
			<h3 id="lab-title">24 kiểu mở thẻ</h3>
			<p>Hàng là cảnh mở, cột là kiểu nổ. Bấm một ô để xem đúng tổ hợp đó.</p>
		</div>
		<label>
			<span>Tính xác suất trong</span>
			<select bind:value={rolls}>
				{#each ROLL_CHOICES as choice}<option value={choice.rolls}>{choice.label}</option>{/each}
			</select>
		</label>
		<Button variant="outline" onclick={() => play(COMBOS)}><Play aria-hidden="true" />Phát cả 24 kiểu</Button>
	</header>
	<div class="lab-scroll">
		<table>
			<thead>
				<tr>
					<th scope="col">Rank</th>
					{#each FINISHES as finish}
						<th scope="col">{finish.name}<small>{BLASTS[finish.id]}</small></th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each RANKS as rank}
					<tr>
						<th scope="row">{rank.name}<small>{SCENES[rank.id]}</small></th>
						{#each FINISHES as finish}
							{@const combo = comboOf(rank.id, finish.id)}
							<td>
								<button
									type="button"
									aria-label={`Xem ${rank.name}, ${finish.name}`}
									onclick={() => play([combo])}
								>
									<strong>{format(combo.rate)}%</strong>
									<span>1 trên {format(100 / combo.rate)}</span>
									{#if rolls > 1}<span class="within">{chance(chanceWithin(combo.rate, rolls))}</span>{/if}
									<small>{seconds(combo)} giây</small>
								</button>
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<dl aria-live="polite">
		<div>
			<dt>Có đủ 24 kiểu sau {format(rolls, 4)} lượt</dt>
			<dd>{rolls < COMBOS.length ? '0%, chưa đủ lượt' : chance(chanceOfAll(rolls))}</dd>
		</div>
		<div>
			<dt>Trung bình để gặp đủ 24 kiểu</dt>
			<dd>{format(averageRolls)} lượt, khoảng {format(averageYears, 2)} năm</dd>
		</div>
		<div>
			<dt>Tổng 24 ô</dt>
			<dd>{format(COMBOS.reduce((sum, { rate }) => sum + rate, 0))}%</dd>
		</div>
	</dl>
	{#if rolls > 1}
		<p class="legend">
			Trong mỗi ô: tỉ lệ một lượt, bao nhiêu lượt ra một lần, <span class="within">
				cơ hội gặp ít nhất một lần
			</span>
			trong {format(rolls, 4)} lượt, và thời lượng khi mở một thẻ.
		</p>
	{/if}
</section>

{#if playing}<CardOpening results={playing} onDone={() => (playing = null)} />{/if}

<style>
	.opening-lab {
		margin-top: calc(var(--spacing) * 7);
		padding-top: calc(var(--spacing) * 5);
		border-top: 1px solid var(--md-sys-color-outline-variant);
		font-size: var(--md-sys-typescale-label-large-size);
		font-variant-numeric: tabular-nums;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: calc(var(--spacing) * 3);
		margin-bottom: calc(var(--spacing) * 4);
	}

	header > div {
		flex: 1 1 16rem;
	}

	header :global(button) {
		min-height: 2.5rem;
	}

	h3 {
		font-size: var(--md-sys-typescale-title-small-size);
		font-weight: 600;
	}

	label {
		display: grid;
		gap: var(--spacing);
	}

	p,
	small,
	dt {
		color: var(--md-sys-color-on-surface-variant);
	}

	small {
		display: block;
		font-size: var(--md-sys-typescale-label-medium-size);
		font-weight: 400;
	}

	.lab-scroll {
		overflow-x: auto;
	}

	table {
		width: 100%;
		min-width: 38rem;
		border-collapse: separate;
		border-spacing: 0.375rem;
	}

	th {
		padding: calc(var(--spacing) * 1.5);
		text-align: left;
		font-weight: 600;
		vertical-align: middle;
	}

	td {
		padding: 0;
	}

	td button {
		display: grid;
		gap: 0.125rem;
		width: 100%;
		padding: calc(var(--spacing) * 2) calc(var(--spacing) * 2.5);
		border: 1px solid var(--md-sys-color-outline-variant);
		border-radius: 0.5rem;
		text-align: left;
		color: inherit;
		background: var(--md-sys-color-surface-container-low);
		cursor: pointer;
	}

	td button:hover {
		border-color: var(--md-sys-color-primary);
		background: var(--app-state-hover);
	}

	td button:focus-visible {
		outline: 2px solid var(--md-sys-color-primary);
		outline-offset: 2px;
	}

	.within {
		font-weight: 600;
		color: var(--md-sys-color-primary);
	}

	dl {
		display: flex;
		flex-wrap: wrap;
		gap: calc(var(--spacing) * 3) calc(var(--spacing) * 8);
		margin-top: calc(var(--spacing) * 4);
	}

	dd {
		font-weight: 600;
	}

	.legend {
		margin-top: calc(var(--spacing) * 3);
		max-width: 70ch;
	}
</style>
