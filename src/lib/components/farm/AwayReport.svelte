<script lang="ts">
	import { Gift, Swords, X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { sentence } from '$lib/domain/farm/log';
	import type { LogEntry } from '$lib/domain/farm/types';
	import Bones from './Bones.svelte';
	import { clockTime } from './words';

	let {
		entries,
		away,
		waiting,
		boxes,
		name,
		canRevenge,
		onRevenge,
		onDiary,
		onClose
	}: {
		/** Oldest first. */
		entries: LogEntry[];
		/** False for news that came while the page was open. */
		away: boolean;
		waiting: number;
		boxes: number;
		name: (uid: string) => string;
		canRevenge: (entry: LogEntry) => boolean;
		onRevenge: () => void;
		onDiary: () => void;
		onClose: () => void;
	} = $props();
	const MOST = 5;
	const shown = $derived(entries.slice(-MOST));
</script>

<section class="away-report" aria-labelledby="away-title">
	<header>
		<h3 id="away-title">{away ? 'Trong lúc bạn đi vắng' : 'Ở trại vừa có chuyện'}</h3>
		<button type="button" class="farm-icon-button" aria-label="Đóng bảng tin" onclick={onClose}>
			<X size={18} />
		</button>
	</header>
	{#if away}
		<p class="away-sum">
			{#if waiting > 0}<span>Đàn chó kiếm được <Bones n={waiting} /></span>{/if}
			{#if boxes}<span><Gift size={16} aria-hidden="true" /> Có {boxes} thùng đồ chờ mở</span>{/if}
		</p>
	{/if}
	<ol>
		{#each shown as entry (entry.id)}
			<li>
				<time datetime={new Date(entry.at).toISOString()}>{clockTime(entry.at)}</time>
				<span>
					{sentence(entry, name)}
					{#if entry.bones}<span class:gain={entry.bones > 0} class:loss={entry.bones < 0}>
							<Bones n={entry.bones} signed />
						</span>{/if}
					{#if canRevenge(entry)}
						<Button size="sm" variant="destructive" onclick={onRevenge}><Swords /> Trả thù</Button>
					{/if}
				</span>
			</li>
		{/each}
	</ol>
	{#if entries.length > MOST}
		<button type="button" class="farm-link" onclick={onDiary}>
			Còn {entries.length - MOST} chuyện nữa trong nhật ký
		</button>
	{/if}
</section>
