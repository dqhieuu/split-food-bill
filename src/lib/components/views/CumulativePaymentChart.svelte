<script lang="ts">
	import type { LedgerEntry, Member } from '$lib/domain/types';
	import { currency, shortCurrency, dateLabel } from '$lib/domain/ledger';
	import {
		cumulativePayerPayments,
		type CumulativePayerSeries
	} from '$lib/domain/spending';
	import Avatar from '../Avatar.svelte';

	const AXIS_HEIGHT = 28;
	const PAD_X = 10;
	const CHART_TONES = 16;

	type ChartMember = Pick<Member, 'id' | 'name' | 'color' | 'active' | 'avatarUrl'>;
	type PayerLayer = CumulativePayerSeries & { member: ChartMember; color: string };
	type ChartTick = { index: number; x: number; label: string };
	type LayerGeometry = {
		memberId: string;
		color: string;
		areaPath: string;
		upperYs: number[];
	};
	type ChartGeometry = {
		xs: number[];
		totalYs: number[];
		layers: LayerGeometry[];
		totalPath: string;
		ticks: ChartTick[];
		endpointX: number;
		endpointY: number;
	};

	let { ledger, members }: { ledger: LedgerEntry[]; members: ChartMember[] } = $props();
	let chartWidth = $state(0);
	let plotAreaHeight = $state(0);
	let activeIndex = $state<number | null>(null);

	const activeMembers = $derived(members.filter((member) => member.active));
	const series = $derived(
		cumulativePayerPayments(
			ledger,
			activeMembers.map((member) => member.id)
		)
	);
	const plotHeight = $derived(Math.max(120, plotAreaHeight - AXIS_HEIGHT));
	const memberById = $derived(new Map(members.map((member) => [member.id, member])));
	const memberSlot = $derived(new Map(members.map((member, index) => [member.id, index])));
	const payerLayers = $derived(
		series.payers.map((payer): PayerLayer => {
			const slot = (memberSlot.get(payer.memberId) ?? 0) % CHART_TONES;
			return {
				...payer,
				member: memberById.get(payer.memberId) ?? {
					id: payer.memberId,
					name: payer.memberId,
					color: `var(--app-chart-${slot + 1})`,
					active: true
				},
				color: `var(--app-chart-${slot + 1})`
			};
		})
	);
	const axisMax = $derived(niceCeiling(series.total * 1.08));
	const yAxisLabels = $derived([shortCurrency(axisMax), shortCurrency(axisMax / 2), '0 ₫']);
	const chartLabel = $derived(
		series.start && series.end
			? `Tổng đã trả tích lũy xếp chồng của ${payerLayers.length} người từ ${dateLabel(series.start)} đến ${dateLabel(series.end)}: ${currency(series.total)}`
			: ''
	);

	function niceCeiling(value: number) {
		if (!(value > 0)) return 1;
		const magnitude = 10 ** Math.floor(Math.log10(value));
		const ratio = value / magnitude;
		const step =
			[1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((candidate) => ratio <= candidate) ?? 10;
		return step * magnitude;
	}
	const formatCoord = (value: number) => value.toFixed(2);
	function axisDateLabel(key: string, crossesYears: boolean) {
		const day = `${Number(key.slice(8))}/${Number(key.slice(5, 7))}`;
		return crossesYears ? `${day}/${key.slice(2, 4)}` : day;
	}

	const geometry = $derived.by((): ChartGeometry | null => {
		const width = chartWidth;
		const source = series.points;
		if (width <= 0 || !source.length) return null;
		const innerWidth = Math.max(0, width - PAD_X * 2);
		const step = source.length === 1 ? 0 : innerWidth / (source.length - 1);
		const xs = source.map((_, index) =>
			source.length === 1 ? width / 2 : PAD_X + index * step
		);
		const yFor = (value: number) =>
			plotHeight - Math.min(1, Math.max(0, value / axisMax)) * plotHeight;
		let base = Array<number>(source.length).fill(0);
		const layers: LayerGeometry[] = [];
		for (const payer of payerLayers) {
			const lower = base;
			const upper = payer.cumulative.map((value, index) => lower[index] + value);
			const upperYs = upper.map(yFor);
			const lowerYs = lower.map(yFor);
			let areaPath: string;
			if (source.length === 1) {
				const left = formatCoord(PAD_X);
				const right = formatCoord(width - PAD_X);
				areaPath = `M ${left} ${formatCoord(lowerYs[0])} L ${left} ${formatCoord(upperYs[0])} L ${right} ${formatCoord(upperYs[0])} L ${right} ${formatCoord(lowerYs[0])} Z`;
			} else {
				let d = `M ${formatCoord(xs[0])} ${formatCoord(lowerYs[0])}`;
				for (let index = 0; index < xs.length; index++)
					d += ` L ${formatCoord(xs[index])} ${formatCoord(upperYs[index])}`;
				for (let index = xs.length - 1; index >= 0; index--)
					d += ` L ${formatCoord(xs[index])} ${formatCoord(lowerYs[index])}`;
				areaPath = `${d} Z`;
			}
			layers.push({
				memberId: payer.memberId,
				color: payer.color,
				areaPath,
				upperYs
			});
			base = upper;
		}
		const totalYs = base.map(yFor);
		const last = source.length - 1;
		const totalPath =
			source.length === 1
				? `M ${formatCoord(PAD_X)} ${formatCoord(totalYs[0])} L ${formatCoord(width - PAD_X)} ${formatCoord(totalYs[0])}`
				: xs
						.map(
							(x, index) =>
								`${index === 0 ? 'M' : 'L'} ${formatCoord(x)} ${formatCoord(totalYs[index])}`
						)
						.join(' ');
		const desired = width < 230 ? 2 : width < 480 ? 3 : width < 820 ? 4 : 6;
		const count = Math.min(source.length, Math.max(2, desired));
		const indices =
			source.length === 1
				? [0]
				: [
						...new Set(
							Array.from({ length: count }, (_, index) =>
								Math.round((index * (source.length - 1)) / (count - 1))
							)
						)
					];
		const crossesYears = source[0].date.slice(0, 4) !== source[last].date.slice(0, 4);
		const ticks = indices.map((index) => ({
			index,
			x: xs[index],
			label: axisDateLabel(source[index].date, crossesYears)
		}));
		const endpointX = source.length === 1 ? width - PAD_X : xs[last];
		return { xs, totalYs, layers, totalPath, ticks, endpointX, endpointY: totalYs[last] };
	});
	const activeCoord = $derived.by(() => {
		if (!geometry || activeIndex === null) return null;
		const point = series.points[activeIndex];
		if (!point) return null;
		return { ...point, x: geometry.xs[activeIndex], y: geometry.totalYs[activeIndex] };
	});
	const activeDots = $derived.by(() => {
		const index = activeIndex;
		if (!geometry || index === null || index < 0 || index >= series.points.length) return [];
		return geometry.layers.map((layer) => ({
			memberId: layer.memberId,
			color: layer.color,
			y: layer.upperYs[index]
		}));
	});
	const endLabels = $derived.by(() => {
		if (!geometry || !series.points.length) return [];
		const lastIndex = series.points.length - 1;
		const items = geometry.layers
			.map((layer, index) => {
				const payer = payerLayers[index];
				return {
					memberId: layer.memberId,
					color: layer.color,
					member: payer?.member ?? {
						id: layer.memberId,
						name: layer.memberId,
						color: layer.color,
						active: true
					},
					value: payer?.total ?? 0,
					endY: layer.upperYs[lastIndex] ?? 0
				};
			})
			.sort((a, b) => a.endY - b.endY);
		const count = items.length;
		if (!count) return [];
		const padding = 18;
		const minY = padding;
		const maxY = Math.max(minY, plotHeight - padding);
		const spacing = count > 1 ? Math.min(34, (maxY - minY) / (count - 1)) : 0;
		const ys = items.map((item) => Math.min(maxY, Math.max(minY, item.endY)));
		for (let index = 1; index < count; index++) ys[index] = Math.max(ys[index], ys[index - 1] + spacing);
		if (ys[count - 1] > maxY) {
			ys[count - 1] = maxY;
			for (let index = count - 2; index >= 0; index--)
				ys[index] = Math.min(ys[index], ys[index + 1] - spacing);
		}
		const endX = geometry.endpointX;
		const leaderEndX = chartWidth + 22;
		return items.map((item, index) => {
			const labelY = ys[index];
			const leaderPath =
				Math.abs(labelY - item.endY) < 0.5
					? `M ${formatCoord(endX)} ${formatCoord(item.endY)} L ${formatCoord(leaderEndX)} ${formatCoord(labelY)}`
					: `M ${formatCoord(endX)} ${formatCoord(item.endY)} C ${formatCoord(endX + 12)} ${formatCoord(item.endY)} ${formatCoord(chartWidth + 2)} ${formatCoord(labelY)} ${formatCoord(leaderEndX)} ${formatCoord(labelY)}`;
			return { ...item, labelY, leaderPath };
		});
	});
	const tooltipAlign = $derived.by(() => {
		const coord = activeCoord;
		if (!coord) return 'center';
		if (coord.x < 120) return 'start';
		if (coord.x > chartWidth - 120) return 'end';
		return 'center';
	});
	const tooltipBelow = $derived((activeCoord?.y ?? 0) < 86);
	const keyboardIndex = $derived(activeIndex ?? Math.max(0, series.points.length - 1));
	const keyboardValueText = $derived(
		series.points[keyboardIndex]
			? `${dateLabel(series.points[keyboardIndex].date)}: ${currency(series.points[keyboardIndex].total)}`
			: ''
	);

	function handlePointer(event: PointerEvent) {
		const count = series.points.length;
		if (!count) return;
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		if (rect.width <= 0) return;
		if (count === 1) {
			activeIndex = 0;
			return;
		}
		const inner = Math.max(1, rect.width - PAD_X * 2);
		const offset = Math.max(0, Math.min(inner, event.clientX - rect.left - PAD_X));
		activeIndex = Math.round((offset / inner) * (count - 1));
	}
	function handlePointerLeave(event: PointerEvent) {
		if (event.pointerType !== 'touch') activeIndex = null;
	}
	function handleKeydown(event: KeyboardEvent) {
		const count = series.points.length;
		if (!count) return;
		if (event.key === 'Escape') {
			activeIndex = null;
			return;
		}
		if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
		event.preventDefault();
		const current = activeIndex ?? count - 1;
		activeIndex =
			event.key === 'Home'
				? 0
				: event.key === 'End'
					? count - 1
					: event.key === 'ArrowLeft'
						? Math.max(0, current - 1)
						: Math.min(count - 1, current + 1);
	}
</script>

<section class="panel cumulative-panel">
	<div class="panel-heading cumulative-heading">
		<div>
			<h2>Tổng đã trả tích lũy</h2>
		</div>
		{#if series.points.length}
			<div class="cumulative-summary">
				<span>Tổng cộng</span>
				<strong>{currency(series.total)}</strong>
			</div>
		{/if}
	</div>
	{#if series.points.length}
		<div class="cumulative-body">
			<div class="cumulative-chart" role="group" aria-label={chartLabel}>
				<div class="cumulative-y-axis" aria-hidden="true">
					{#each yAxisLabels as label}<span>{label}</span>{/each}
				</div>
				<div
					class="cumulative-plot-area"
					bind:clientWidth={chartWidth}
					bind:clientHeight={plotAreaHeight}
				>
					{#if geometry}
						<div
							class="cumulative-plot"
							role="slider"
							tabindex="0"
							aria-label="Biểu đồ tổng đã trả tích lũy xếp chồng theo từng người. Dùng phím mũi tên trái và phải để xem từng ngày."
							aria-orientation="horizontal"
							aria-valuemin={0}
							aria-valuemax={Math.max(0, series.points.length - 1)}
							aria-valuenow={keyboardIndex}
							aria-valuetext={keyboardValueText}
							onpointermove={handlePointer}
							onpointerdown={handlePointer}
							onpointerleave={handlePointerLeave}
							onfocus={() => {
								if (activeIndex === null) activeIndex = series.points.length - 1;
							}}
							onblur={() => (activeIndex = null)}
							onkeydown={handleKeydown}
						>
							<svg
								class="cumulative-svg"
								width={chartWidth}
								height={plotHeight}
								viewBox={`0 0 ${chartWidth} ${plotHeight}`}
								aria-hidden="true"
							>
								<line class="cumulative-grid-line" x1="0" x2={chartWidth} y1="0.5" y2="0.5" />
								<line
									class="cumulative-grid-line"
									x1="0"
									x2={chartWidth}
									y1={plotHeight / 2}
									y2={plotHeight / 2}
								/>
								<line
									class="cumulative-grid-line base"
									x1="0"
									x2={chartWidth}
									y1={plotHeight - 0.5}
									y2={plotHeight - 0.5}
								/>
								{#each geometry.layers as layer (layer.memberId)}
									<path
										class="cumulative-layer"
										style:--payer-color={layer.color}
										d={layer.areaPath}
									/>
								{/each}
								<path class="cumulative-total-line" d={geometry.totalPath} />
								{#each endLabels as label (label.memberId)}
									<path
										class="cumulative-leader"
										style:--payer-color={label.color}
										d={label.leaderPath}
									/>
									{#if activeIndex !== series.points.length - 1}
										<circle
											class="cumulative-end-dot"
											style:--payer-color={label.color}
											cx={geometry.endpointX}
											cy={label.endY}
											r="2.75"
										/>
									{/if}
								{/each}
								{#if activeCoord}
									<line
										class="cumulative-hover-line"
										x1={activeCoord.x}
										x2={activeCoord.x}
										y1="0"
										y2={plotHeight - 0.5}
									/>
									{#each activeDots as dot (dot.memberId)}
										<circle
											class="cumulative-layer-dot"
											style:--payer-color={dot.color}
											cx={activeCoord.x}
											cy={dot.y}
											r="3"
										/>
									{/each}
									<circle class="cumulative-dot-halo" cx={activeCoord.x} cy={activeCoord.y} r="9" />
									<circle class="cumulative-dot" cx={activeCoord.x} cy={activeCoord.y} r="4.5" />
								{/if}
								{#if activeIndex !== series.points.length - 1}
									<circle
										class="cumulative-endpoint"
										cx={geometry.endpointX}
										cy={geometry.endpointY}
										r="3.5"
									/>
								{/if}
							</svg>
							<div class="cumulative-mobile-labels" aria-hidden="true">
								{#each endLabels as label (label.memberId)}
									<span
										class="cumulative-mobile-label"
										style:left={`${geometry.endpointX}px`}
										style:top={`${label.labelY}px`}
										style:--payer-color={label.color}
									>
										<Avatar member={{ ...label.member, color: label.color }} size="small" />
									</span>
								{/each}
							</div>
							<div class="cumulative-x-axis" aria-hidden="true">
								{#each geometry.ticks as tick (tick.index)}
									<span
										class="cumulative-x-tick"
										class:start={geometry.xs.length > 1 && tick.index === 0}
										class:end={geometry.xs.length > 1 &&
											tick.index === series.points.length - 1}
										style:left={`${tick.x}px`}>{tick.label}</span
									>
								{/each}
							</div>
							{#if activeCoord}
								<div
									class="cumulative-tooltip"
									class:below={tooltipBelow}
									class:align-start={tooltipAlign === 'start'}
									class:align-end={tooltipAlign === 'end'}
									style:left={`${activeCoord.x}px`}
									style:top={`${activeCoord.y + (tooltipBelow ? 14 : -12)}px`}
									role="status"
									aria-live="polite"
								>
									<span>{dateLabel(activeCoord.date)}</span>
									<strong>{currency(activeCoord.total)}</strong>
									{#if activeCoord.delta > 0}
										<small>+{currency(activeCoord.delta)}</small>
									{/if}
								</div>
							{/if}
						</div>
					{/if}
				</div>
			</div>
			<ul class="cumulative-legend" aria-label="Tổng đã trả của từng người">
				{#each endLabels as label (label.memberId)}
					<li
						class="cumulative-legend-row"
						style:--payer-color={label.color}
						style:--label-y={`${label.labelY}px`}
						title={`${label.member.name}: ${currency(label.value)}`}
					>
						<Avatar member={{ ...label.member, color: label.color }} size="small" />
						<span class="cumulative-legend-name">{label.member.name}</span>
						<strong class="cumulative-legend-value">{currency(label.value)}</strong>
					</li>
				{/each}
			</ul>
		</div>
	{:else}
		<p class="cumulative-empty">Chưa có thanh toán.</p>
	{/if}
</section>
