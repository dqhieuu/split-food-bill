<script lang="ts">
	import { RotateCcw } from '@lucide/svelte';
	import type { Bill, LedgerEntry, Member } from '$lib/domain/types';
	import { currency, shortCurrency, dateLabel } from '$lib/domain/ledger';
	import {
		cumulativePayerPayments,
		dailyPayerPaymentEvents,
		type CumulativePayerSeries,
		type CumulativePayments
	} from '$lib/domain/spending';
	import Avatar from '../Avatar.svelte';
	import DateRangeSelector from '../DateRangeSelector.svelte';

	const AXIS_HEIGHT = 28;
	const PAD_X = 10;
	const CHART_TONES = 16;
	const DRAG_THRESHOLD = 6;
	const MAX_TOOLTIP_EVENTS = 4;

	type ChartMember = Pick<Member, 'id' | 'name' | 'color' | 'active' | 'avatarUrl'>;
	type PayerLayer = CumulativePayerSeries & { member: ChartMember; color: string };
	type DragSelectionState = {
		pointerId: number;
		originX: number;
		startIndex: number;
		currentIndex: number;
		moved: boolean;
	};

	function clampDate(value: string, start: string, end: string) {
		return value < start ? start : value > end ? end : value;
	}
	function sliceSeries(
		source: CumulativePayments,
		bounds: { start: string; end: string } | null
	): CumulativePayments {
		if (!source.points.length || !source.start || !source.end) return source;
		const startKey = bounds?.start ?? source.start;
		const endKey = bounds?.end ?? source.end;
		let startIndex = source.points.findIndex((point) => point.date >= startKey);
		if (startIndex < 0) startIndex = source.points.length - 1;
		let endIndex = source.points.length - 1;
		while (endIndex > startIndex && source.points[endIndex].date > endKey) endIndex--;
		if (startIndex === 0 && endIndex === source.points.length - 1) return source;
		const baselineTotal = startIndex > 0 ? source.points[startIndex - 1].total : 0;
		const points = source.points.slice(startIndex, endIndex + 1).map((point) => ({
			date: point.date,
			delta: point.delta,
			total: point.total - baselineTotal
		}));
		const payers = source.payers
			.map((payer) => {
				const baseline = startIndex > 0 ? (payer.cumulative[startIndex - 1] ?? 0) : 0;
				const cumulative = payer.cumulative
					.slice(startIndex, endIndex + 1)
					.map((value) => value - baseline);
				return {
					memberId: payer.memberId,
					total: cumulative.at(-1) ?? 0,
					cumulative
				};
			})
			.filter((payer) => payer.total > 0);
		return {
			points,
			payers,
			total: points.at(-1)?.total ?? 0,
			start: points[0]?.date ?? source.start,
			end: points.at(-1)?.date ?? source.end
		};
	}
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

	let {
		ledger,
		members,
		bills
	}: {
		ledger: LedgerEntry[];
		members: ChartMember[];
		bills: Pick<Bill, 'id' | 'description'>[];
	} = $props();
	let chartWidth = $state(0);
	let plotAreaHeight = $state(0);
	let activeIndex = $state<number | null>(null);
	let zoomRange = $state<{ start: string; end: string } | null>(null);
	let drag = $state<DragSelectionState | null>(null);
	let hoveredMemberId = $state<string | null>(null);
	let rangeStartInput = $state('');
	let rangeEndInput = $state('');

	const activeMembers = $derived(members.filter((member) => member.active));
	const allSeries = $derived(
		cumulativePayerPayments(
			ledger,
			activeMembers.map((member) => member.id)
		)
	);
	const viewBounds = $derived.by(() => {
		if (!allSeries.start || !allSeries.end) return null;
		if (!zoomRange) return { start: allSeries.start, end: allSeries.end };
		let start = clampDate(zoomRange.start, allSeries.start, allSeries.end);
		let end = clampDate(zoomRange.end, allSeries.start, allSeries.end);
		if (start > end) [start, end] = [end, start];
		return { start, end };
	});
	const series = $derived(sliceSeries(allSeries, viewBounds));
	const isZoomed = $derived(
		!!allSeries.start &&
			!!allSeries.end &&
			!!viewBounds &&
			(viewBounds.start !== allSeries.start || viewBounds.end !== allSeries.end)
	);
	$effect(() => {
		rangeStartInput = viewBounds?.start ?? '';
		rangeEndInput = viewBounds?.end ?? '';
	});
	const plotHeight = $derived(Math.max(120, plotAreaHeight - AXIS_HEIGHT));
	const memberById = $derived(new Map(members.map((member) => [member.id, member])));
	const billById = $derived(new Map(bills.map((bill) => [bill.id, bill])));
	const memberSlot = $derived(new Map(members.map((member, index) => [member.id, index])));
	const eventsByDate = $derived(
		dailyPayerPaymentEvents(
			ledger,
			activeMembers.map((member) => member.id)
		)
	);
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
	const highlightedMemberId = $derived(
		hoveredMemberId && payerLayers.some((layer) => layer.memberId === hoveredMemberId)
			? hoveredMemberId
			: null
	);
	const chartLabel = $derived(
		series.start && series.end
			? `Tổng đã trả xếp chồng của ${payerLayers.length} người từ ${dateLabel(series.start)} đến ${dateLabel(series.end)}: ${currency(series.total)}`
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
	function eventLabel(source: LedgerEntry['source'], reference: string, description: string) {
		const text = (
			source === 'bill' ? (billById.get(reference)?.description ?? description) : description
		).trim();
		if (text) return text;
		if (source === 'qr') return 'Thanh toán QR';
		if (source === 'manual') return 'Thanh toán thủ công';
		if (source === 'import') return 'Giao dịch nhập';
		return 'Hóa đơn';
	}
	const activeEvents = $derived.by(() => {
		const coord = activeCoord;
		if (!coord) return [];
		return (eventsByDate.get(coord.date) ?? [])
			.map((event) => ({
				key: `${event.source}:${event.reference}:${event.payerId}`,
				label: eventLabel(event.source, event.reference, event.description),
				payerName: memberById.get(event.payerId)?.name ?? event.payerId,
				amount: event.amount
			}))
			.sort(
				(a, b) =>
					b.amount - a.amount ||
					a.label.localeCompare(b.label, 'vi') ||
					a.payerName.localeCompare(b.payerName, 'vi')
			);
	});
	const visibleTooltipEvents = $derived(activeEvents.slice(0, MAX_TOOLTIP_EVENTS));
	const hiddenTooltipEvents = $derived(activeEvents.slice(MAX_TOOLTIP_EVENTS));
	const hiddenTooltipAmount = $derived(
		hiddenTooltipEvents.reduce((sum, event) => sum + event.amount, 0)
	);
	const tooltipWidth = $derived(Math.min(320, Math.max(0, chartWidth - 16)));
	const tooltipLeft = $derived.by(() => {
		const coord = activeCoord;
		if (!coord) return 0;
		if (!activeEvents.length) return coord.x;
		const half = tooltipWidth / 2;
		return Math.min(Math.max(half, coord.x), Math.max(half, chartWidth - half));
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
		const legendOrder = new Map(
			[...items]
				.sort((a, b) => b.value - a.value || a.member.name.localeCompare(b.member.name, 'vi'))
				.map((item, index) => [item.memberId, index])
		);
		return items.map((item, index) => {
			const labelY = ys[index];
			const leaderPath =
				Math.abs(labelY - item.endY) < 0.5
					? `M ${formatCoord(endX)} ${formatCoord(item.endY)} L ${formatCoord(leaderEndX)} ${formatCoord(labelY)}`
					: `M ${formatCoord(endX)} ${formatCoord(item.endY)} C ${formatCoord(endX + 12)} ${formatCoord(item.endY)} ${formatCoord(chartWidth + 2)} ${formatCoord(labelY)} ${formatCoord(leaderEndX)} ${formatCoord(labelY)}`;
			return { ...item, labelY, leaderPath, legendOrder: legendOrder.get(item.memberId) ?? index };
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

	const dragSelection = $derived.by(() => {
		const current = drag;
		if (!current?.moved || !geometry) return null;
		const lastIndex = Math.max(0, series.points.length - 1);
		const from = Math.min(lastIndex, Math.max(0, Math.min(current.startIndex, current.currentIndex)));
		const to = Math.min(lastIndex, Math.max(0, Math.max(current.startIndex, current.currentIndex)));
		const xFrom = geometry.xs[from] ?? 0;
		const xTo = geometry.xs[to] ?? 0;
		const left = Math.min(xFrom, xTo);
		const right = Math.max(xFrom, xTo);
		const startDate = series.points[from]?.date ?? '';
		const endDate = series.points[to]?.date ?? '';
		if (!startDate || !endDate) return null;
		const mid = left + (right - left) / 2;
		const labelX = chartWidth <= 160 ? chartWidth / 2 : Math.max(78, Math.min(chartWidth - 78, mid));
		const label =
			startDate === endDate
				? dateLabel(startDate)
				: `${dateLabel(startDate)} – ${dateLabel(endDate)}`;
		return { left, width: Math.max(0, right - left), label, labelX };
	});

	function applyRange(start: string, end: string) {
		const fullStart = allSeries.start;
		const fullEnd = allSeries.end;
		if (!fullStart || !fullEnd) return;
		let nextStart = clampDate(start, fullStart, fullEnd);
		let nextEnd = clampDate(end, fullStart, fullEnd);
		if (nextStart > nextEnd) [nextStart, nextEnd] = [nextEnd, nextStart];
		activeIndex = null;
		drag = null;
		hoveredMemberId = null;
		if (nextStart === fullStart && nextEnd === fullEnd) zoomRange = null;
		else zoomRange = { start: nextStart, end: nextEnd };
	}
	function resetRange() {
		zoomRange = null;
		activeIndex = null;
		drag = null;
		hoveredMemberId = null;
	}
	function setHoveredPayer(memberId: string | null) {
		if (drag) return;
		hoveredMemberId = memberId;
	}
	function viewIndexFromClientX(clientX: number, target: HTMLElement) {
		const count = series.points.length;
		if (!count) return 0;
		const rect = target.getBoundingClientRect();
		if (rect.width <= 0 || count === 1) return 0;
		const inner = Math.max(1, rect.width - PAD_X * 2);
		const offset = Math.max(0, Math.min(inner, clientX - rect.left - PAD_X));
		return Math.round((offset / inner) * (count - 1));
	}
	function handlePointerDown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		const target = event.currentTarget as HTMLElement;
		const index = viewIndexFromClientX(event.clientX, target);
		activeIndex = index;
		drag = {
			pointerId: event.pointerId,
			originX: event.clientX,
			startIndex: index,
			currentIndex: index,
			moved: false
		};
		try {
			target.setPointerCapture(event.pointerId);
		} catch {
			/* Pointer capture is unavailable in some older environments. */
		}
	}
	function handlePointerMove(event: PointerEvent) {
		const target = event.currentTarget as HTMLElement;
		const current = drag;
		if (current && current.pointerId === event.pointerId) {
			const index = viewIndexFromClientX(event.clientX, target);
			const moved = current.moved || Math.abs(event.clientX - current.originX) >= DRAG_THRESHOLD;
			drag = { ...current, currentIndex: index, moved };
			activeIndex = moved ? null : index;
			if (moved) hoveredMemberId = null;
			return;
		}
		activeIndex = viewIndexFromClientX(event.clientX, target);
	}
	function handlePointerUp(event: PointerEvent) {
		const current = drag;
		if (!current || current.pointerId !== event.pointerId) return;
		drag = null;
		const target = event.currentTarget as HTMLElement;
		try {
			target.releasePointerCapture(event.pointerId);
		} catch {
			/* The capture may already be released. */
		}
		const index = viewIndexFromClientX(event.clientX, target);
		if (!current.moved) {
			activeIndex = index;
			return;
		}
		const from = Math.min(current.startIndex, index);
		const to = Math.max(current.startIndex, index);
		if (to <= from) return;
		const startDate = series.points[from]?.date;
		const endDate = series.points[to]?.date;
		if (!startDate || !endDate) return;
		applyRange(startDate, endDate);
	}
	function handlePointerCancel(event: PointerEvent) {
		if (drag?.pointerId === event.pointerId) {
			drag = null;
			activeIndex = null;
		}
	}
	function handlePointerLeave(event: PointerEvent) {
		if (drag) return;
		if (event.pointerType !== 'touch') activeIndex = null;
	}
	function payerIdFromTarget(target: EventTarget | null) {
		return (target as Element | null)?.closest?.('[data-payer-id]')?.getAttribute('data-payer-id') ?? null;
	}
	function handlePlotPointerOver(event: PointerEvent) {
		const payerId = payerIdFromTarget(event.target);
		if (payerId) setHoveredPayer(payerId);
	}
	function handlePlotPointerOut(event: PointerEvent) {
		const payerId = payerIdFromTarget(event.target);
		if (!payerId || hoveredMemberId !== payerId) return;
		if (payerIdFromTarget(event.relatedTarget) === payerId) return;
		hoveredMemberId = null;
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
		<h2>Tổng đã trả</h2>
		{#if allSeries.points.length}
			<div class="cumulative-range-controls">
				<DateRangeSelector
					bind:start={rangeStartInput}
					bind:end={rangeEndInput}
					min={allSeries.start ?? ''}
					max={allSeries.end ?? ''}
					label="Khoảng thời gian biểu đồ"
					onchange={({ start, end }) => applyRange(start, end)}
				/>
				{#if isZoomed}
					<button
						type="button"
						class="cumulative-reset"
						onclick={resetRange}
						title="Đặt lại toàn bộ khoảng thời gian"
					>
						<RotateCcw size={14} aria-hidden="true" /> Đặt lại
					</button>
				{/if}
			</div>
			<div class="cumulative-summary">
				<span>Tổng cộng</span>
				<strong>{currency(series.total)}</strong>
			</div>
		{/if}
	</div>
	{#if allSeries.points.length}
		{#if series.points.length && series.total > 0}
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
							class:selecting={drag?.moved}
							role="slider"
							tabindex="0"
							aria-label="Biểu đồ tổng đã trả xếp chồng theo từng người. Kéo ngang để phóng to một khoảng, dùng phím mũi tên trái và phải để xem từng ngày."
							aria-orientation="horizontal"
							aria-valuemin={0}
							aria-valuemax={Math.max(0, series.points.length - 1)}
							aria-valuenow={keyboardIndex}
							aria-valuetext={keyboardValueText}
							onpointermove={handlePointerMove}
							onpointerdown={handlePointerDown}
							onpointerup={handlePointerUp}
							onpointercancel={handlePointerCancel}
							onpointerleave={handlePointerLeave}
							onpointerover={handlePlotPointerOver}
							onpointerout={handlePlotPointerOut}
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
										class:dimmed={highlightedMemberId !== null &&
											highlightedMemberId !== layer.memberId}
										class:highlighted={highlightedMemberId === layer.memberId}
										style:--payer-color={layer.color}
										data-payer-id={layer.memberId}
										d={layer.areaPath}
									/>
								{/each}
								<path class="cumulative-total-line" d={geometry.totalPath} />
								{#each endLabels as label (label.memberId)}
									<path
										class="cumulative-leader"
										class:dimmed={highlightedMemberId !== null &&
											highlightedMemberId !== label.memberId}
										class:highlighted={highlightedMemberId === label.memberId}
										style:--payer-color={label.color}
										d={label.leaderPath}
									/>
									{#if activeIndex !== series.points.length - 1}
										<circle
											class="cumulative-end-dot"
											class:dimmed={highlightedMemberId !== null &&
												highlightedMemberId !== label.memberId}
											class:highlighted={highlightedMemberId === label.memberId}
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
										class:dimmed={highlightedMemberId !== null &&
											highlightedMemberId !== label.memberId}
										class:highlighted={highlightedMemberId === label.memberId}
										style:left={`${geometry.endpointX}px`}
										style:top={`${label.labelY}px`}
										style:--payer-color={label.color}
										data-payer-id={label.memberId}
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
							{#if dragSelection}
								<div
									class="cumulative-selection"
									style:left={`${dragSelection.left}px`}
									style:width={`${dragSelection.width}px`}
									style:height={`${plotHeight}px`}
									aria-hidden="true"
								></div>
								<div
									class="cumulative-selection-label"
									style:left={`${dragSelection.labelX}px`}
									aria-hidden="true"
								>
									{dragSelection.label}
								</div>
							{/if}
							{#if activeCoord}
								<div
									class="cumulative-tooltip"
									class:has-events={activeEvents.length > 0}
									class:below={!activeEvents.length && tooltipBelow}
									class:align-start={!activeEvents.length && tooltipAlign === 'start'}
									class:align-end={!activeEvents.length && tooltipAlign === 'end'}
									style:left={`${tooltipLeft}px`}
									style:top={activeEvents.length
										? `${Math.min(10, Math.max(0, plotHeight))}px`
										: `${activeCoord.y + (tooltipBelow ? 14 : -12)}px`}
									style:width={activeEvents.length ? `${tooltipWidth}px` : undefined}
									role="status"
									aria-live="polite"
								>
									<span>{dateLabel(activeCoord.date)}</span>
									<strong>{currency(activeCoord.total)}</strong>
									{#if activeCoord.delta > 0}
										<small>+{currency(activeCoord.delta)}</small>
									{/if}
									{#if activeEvents.length}
										<ul class="cumulative-tooltip-events">
											{#each visibleTooltipEvents as event (event.key)}
												<li class="cumulative-tooltip-event">
													<span class="cumulative-tooltip-event-main">
														<span class="cumulative-tooltip-bill" title={event.label}
															>{event.label}</span
														>
														<span class="cumulative-tooltip-payer" title={`${event.payerName} trả`}
															>{event.payerName} trả</span
														>
													</span>
													<strong class="cumulative-tooltip-amount"
														>+{currency(event.amount)}</strong
													>
												</li>
											{/each}
											{#if hiddenTooltipEvents.length}
												<li class="cumulative-tooltip-more">
													+{hiddenTooltipEvents.length} khoản khác · +{currency(hiddenTooltipAmount)}
												</li>
											{/if}
										</ul>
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
						class:dimmed={highlightedMemberId !== null &&
							highlightedMemberId !== label.memberId}
						class:highlighted={highlightedMemberId === label.memberId}
						style:--payer-color={label.color}
						style:--label-y={`${label.labelY}px`}
						style:order={label.legendOrder}
						title={`${label.member.name}: ${currency(label.value)}`}
						onpointerenter={() => setHoveredPayer(label.memberId)}
						onpointerleave={() => {
							if (hoveredMemberId === label.memberId) hoveredMemberId = null;
						}}
					>
						<Avatar member={{ ...label.member, color: label.color }} size="small" />
						<span class="cumulative-legend-name">{label.member.name}</span>
						<strong class="cumulative-legend-value">{currency(label.value)}</strong>
					</li>
				{/each}
			</ul>
		</div>
		{:else}
			<p class="cumulative-empty">Không có thanh toán trong khoảng này.</p>
		{/if}
	{:else}
		<p class="cumulative-empty">Chưa có thanh toán.</p>
	{/if}
</section>
