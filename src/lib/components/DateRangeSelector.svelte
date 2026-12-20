<script lang="ts">
	import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, RotateCcw } from '@lucide/svelte';
	import { DateRangePicker, Portal, type DateRange } from 'bits-ui';
	import { parseDate, type DateValue } from '@internationalized/date';

	type DateRangeChange = { start: string; end: string; source: 'start' | 'end' };

	let {
		start = $bindable(''),
		end = $bindable(''),
		min = '',
		max = '',
		label = 'Khoảng thời gian',
		onchange
	}: {
		start?: string;
		end?: string;
		min?: string;
		max?: string;
		label?: string;
		onchange?: (change: DateRangeChange) => void;
	} = $props();

	function parseDateValue(value: string) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
		try {
			return parseDate(value);
		} catch {
			return undefined;
		}
	}
	function isoDate(value: DateValue | undefined) {
		return value ? value.toString().slice(0, 10) : '';
	}
	function formatDate(value: string) {
		const [year, month, day] = value.split('-');
		return year && month && day ? `${day}/${month}/${year}` : value;
	}

	let open = $state(false);
	let selected = $state<DateRange>({
		start: parseDateValue(start),
		end: parseDateValue(end)
	});
	let lastStart = start;
	let lastEnd = end;

	$effect(() => {
		if (start === lastStart && end === lastEnd) return;
		lastStart = start;
		lastEnd = end;
		selected = { start: parseDateValue(start), end: parseDateValue(end) };
	});

	const minDate = $derived(parseDateValue(min));
	const maxDate = $derived(parseDateValue(max));
	const hasRange = $derived(!!start || !!end);
	const bounded = $derived(!!min || !!max);
	const resetDisabled = $derived(
		min && max ? start === min && end === max : bounded ? false : !hasRange
	);
	const selectedStart = $derived(isoDate(selected.start));
	const selectedEnd = $derived(isoDate(selected.end));
	const hasSelection = $derived(!!selectedStart || !!selectedEnd);
	const rangeText = $derived(
		hasSelection
			? `${selectedStart ? formatDate(selectedStart) : '…'} – ${selectedEnd ? formatDate(selectedEnd) : '…'}`
			: 'Từ ngày – Đến ngày'
	);
	const resetLabel = $derived(bounded ? 'Đặt lại' : 'Xóa lọc');

	function handleValueChange(next: DateRange) {
		selected = next;
		const nextStart = isoDate(next.start);
		const nextEnd = isoDate(next.end);
		if (!nextStart || !nextEnd) return;
		if (nextStart === start && nextEnd === end) return;
		const source: DateRangeChange['source'] = nextStart !== start ? 'start' : 'end';
		start = nextStart;
		end = nextEnd;
		lastStart = nextStart;
		lastEnd = nextEnd;
		onchange?.({ start: nextStart, end: nextEnd, source });
	}
	function handleOpenChange(next: boolean) {
		if (!next && (!selected.start || !selected.end)) {
			selected = { start: parseDateValue(start), end: parseDateValue(end) };
		}
		open = next;
	}
	function reset() {
		const nextStart = min;
		const nextEnd = max;
		selected = { start: parseDateValue(nextStart), end: parseDateValue(nextEnd) };
		start = nextStart;
		end = nextEnd;
		lastStart = nextStart;
		lastEnd = nextEnd;
		open = false;
		onchange?.({ start: nextStart, end: nextEnd, source: 'start' });
	}
</script>

<DateRangePicker.Root
	class="date-range"
	bind:open
	onOpenChange={handleOpenChange}
	bind:value={selected}
	onValueChange={handleValueChange}
	minValue={minDate}
	maxValue={maxDate}
	locale="vi-VN"
	weekStartsOn={1}
	weekdayFormat="narrow"
	monthFormat={(month) => `Tháng ${month}`}
	yearFormat={(year) => `${year}`}
	fixedWeeks
	preventDeselect
	calendarLabel={label}
>
	<DateRangePicker.Trigger
		class="date-range-trigger"
		aria-label={`${label}: ${rangeText}`}
		title={`${label}: ${rangeText}`}
	>
		<CalendarDays size={16} aria-hidden="true" />
		<span class="date-range-value" class:placeholder={!hasSelection}>{rangeText}</span>
		<ChevronDown class="date-range-chevron" size={15} aria-hidden="true" />
	</DateRangePicker.Trigger>
	<Portal>
		<DateRangePicker.Content
			class="date-range-popover"
			side="bottom"
			align="start"
			sideOffset={8}
			strategy="fixed"
			collisionPadding={12}
		>
			<DateRangePicker.Calendar class="date-range-calendar">
				{#snippet children({ months, weekdays })}
					<DateRangePicker.Header class="date-range-header">
						<DateRangePicker.PrevButton class="date-range-nav" aria-label="Tháng trước">
							<ChevronLeft size={16} aria-hidden="true" />
						</DateRangePicker.PrevButton>
						<DateRangePicker.Heading class="date-range-heading">
							{#snippet children({ headingValue })}
								{@const match = headingValue.match(/^Tháng\s+(\d+)\s+(\d+)$/)}
								{match ? `Tháng ${match[1]}/${match[2]}` : headingValue}
							{/snippet}
						</DateRangePicker.Heading>
						<DateRangePicker.NextButton class="date-range-nav" aria-label="Tháng sau">
							<ChevronRight size={16} aria-hidden="true" />
						</DateRangePicker.NextButton>
					</DateRangePicker.Header>
					{#each months as month (month.value.toString())}
						<DateRangePicker.Grid class="date-range-grid">
							<DateRangePicker.GridHead>
								<DateRangePicker.GridRow>
									{#each weekdays as weekday (weekday)}
										<DateRangePicker.HeadCell class="date-range-weekday">
											{weekday}
										</DateRangePicker.HeadCell>
									{/each}
								</DateRangePicker.GridRow>
							</DateRangePicker.GridHead>
							<DateRangePicker.GridBody>
								{#each month.weeks as week, weekIndex (weekIndex)}
									<DateRangePicker.GridRow>
										{#each week as date (date.toString())}
											<DateRangePicker.Cell
												{date}
												month={month.value}
												class="date-range-cell"
											>
												<DateRangePicker.Day class="date-range-day">
													{date.day}
												</DateRangePicker.Day>
											</DateRangePicker.Cell>
										{/each}
									</DateRangePicker.GridRow>
								{/each}
							</DateRangePicker.GridBody>
						</DateRangePicker.Grid>
					{/each}
				{/snippet}
			</DateRangePicker.Calendar>
			<div class="date-range-footer">
				<span>{rangeText}</span>
				<button
					type="button"
					class="date-range-reset"
					disabled={resetDisabled}
					onclick={reset}
				>
					<RotateCcw size={13} aria-hidden="true" />
					{resetLabel}
				</button>
			</div>
		</DateRangePicker.Content>
	</Portal>
</DateRangePicker.Root>
