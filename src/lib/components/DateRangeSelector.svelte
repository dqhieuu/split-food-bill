<script lang="ts">
	import { Input } from '$lib/components/ui/input';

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

	function normalize(value: string) {
		let next = value;
		if (min && next < min) next = min;
		if (max && next > max) next = max;
		return next;
	}
	function handleStart(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const nextStart = input.value ? normalize(input.value) : min || '';
		let nextEnd = end;
		if (nextStart && nextEnd && nextStart > nextEnd) nextEnd = nextStart;
		start = nextStart;
		end = nextEnd;
		onchange?.({ start, end, source: 'start' });
	}
	function handleEnd(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const nextEnd = input.value ? normalize(input.value) : max || '';
		let nextStart = start;
		if (nextStart && nextEnd && nextEnd < nextStart) nextStart = nextEnd;
		start = nextStart;
		end = nextEnd;
		onchange?.({ start, end, source: 'end' });
	}
</script>

<div class="date-range" role="group" aria-label={label}>
	<Input
		type="date"
		aria-label="Từ ngày"
		bind:value={start}
		{min}
		{max}
		onchange={handleStart}
	/>
	<span class="date-range-sep" aria-hidden="true">–</span>
	<Input
		type="date"
		aria-label="Đến ngày"
		bind:value={end}
		{min}
		{max}
		onchange={handleEnd}
	/>
</div>
