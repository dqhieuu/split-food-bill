<!-- Shortcuts for trying out the farm. Shown in the QA view only, and only a local Worker answers them. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { farmCheat } from '$lib/client/farm-cheat.svelte';
	import type { FarmStore } from '$lib/client/farm-store.svelte';
	import type { GachaStore } from '$lib/client/gacha-store.svelte';
	import { ApiError } from '$lib/client/api-error';
	import { Button } from '$lib/components/ui/button';
	import { CHEAT_BOXES, CHEAT_COPIES, CHEAT_ROLLS, type Cheat, type Luck } from '$lib/domain/farm/cheat';
	import { MAX_LEVEL } from '$lib/domain/farm/config';
	import { ERAS } from '$lib/domain/farm/levels';
	import type { FarmState } from '$lib/domain/farm/types';
	import type { Attempt } from './words';

	let {
		store,
		gacha,
		farm,
		attempt,
		onaway,
		onreset
	}: {
		store: FarmStore;
		gacha: GachaStore;
		farm: FarmState;
		attempt: Attempt;
		/** Time was skipped: the farm tells what happened as after a real absence. */
		onaway: () => void;
		/** The farm is gone, and this room with it. */
		onreset: () => void;
	} = $props();

	type Shortcut = { name: string; done: string; cheat: Cheat };
	const GIFTS: Shortcut[] = [
		{ name: 'Đầy ví xương', done: 'Ví đầy rồi.', cheat: { do: 'bones' } },
		{ name: 'Đủ đồ nghề, mỗi món 5 cái', done: 'Kho đủ mọi món.', cheat: { do: 'items' } },
		{
			name: `Đủ thẻ, mỗi bản ${CHEAT_COPIES} tấm`,
			done: 'Có đủ mọi thẻ và mọi kiểu in.',
			cheat: { do: 'cards' }
		},
		{
			name: `${CHEAT_ROLLS} lượt quay`,
			done: `Thêm ${CHEAT_ROLLS} lượt quay.`,
			cheat: { do: 'rolls' }
		},
		{
			name: `${CHEAT_BOXES} thùng mỗi loại`,
			done: 'Thùng đang chờ trong kho đồ.',
			cheat: { do: 'boxes' }
		},
		{
			name: 'Xóa giới hạn trong ngày',
			done: 'Trộm, đổi thẻ, nhận thưởng, tiệc và tiệm đều làm lại được.',
			cheat: { do: 'limits' }
		}
	];
	const PEOPLE: Shortcut[] = [
		{
			name: 'Mời hàng xóm mở trại',
			done: 'Cả nhóm đều có trại, chưa ai bật khiên.',
			cheat: { do: 'neighbours' }
		},
		{ name: 'Cho hàng xóm trộm 1 con', done: 'Mất một con rồi, đi trả thù thôi.', cheat: { do: 'robbed' } },
		{ name: 'Nhận lời mời đổi thẻ', done: 'Có lời mời mới ở Trao đổi thẻ.', cheat: { do: 'offered' } }
	];
	const TIMES = [
		{ name: '1 giờ', hours: 1 },
		{ name: '6 giờ', hours: 6 },
		{ name: '1 ngày', hours: 24 },
		{ name: '7 ngày', hours: 168 }
	];
	const LUCKS: { id: Luck; name: string }[] = [
		{ id: '', name: 'Như thật' },
		{ id: 'best', name: 'Luôn thắng' },
		{ id: 'worst', name: 'Luôn thua' }
	];

	let level = $state(untrack(() => farm.level));
	let sure = $state(false);

	async function run(cheat: Cheat, done: string) {
		const work = store.post('cheat', cheat).catch((cause: unknown) => {
			if (cause instanceof ApiError && cause.status === 404)
				throw new Error('Máy chủ này không nhận cheat. Cheat chỉ chạy với Worker trên máy bạn.');
			throw cause;
		});
		const reply = await attempt(work, done);
		if (!reply) return;
		if (cheat.do === 'time') onaway();
		void gacha.load();
		if (cheat.do === 'reset') return onreset();
		await store.load();
		// The rooms of the neighbours and the market keep what they read last.
		void store.loadNeighbours().catch(() => {});
		void store.loadTrades().catch(() => {});
	}
	const setLevel = (to: number) => {
		level = to;
		void run({ do: 'level', level: to }, `Trại đang ở cấp ${to}.`);
	};
</script>

{#snippet shortcuts(list: Shortcut[])}
	<div class="cheat-grid">
		{#each list as { name, done, cheat } (cheat.do)}
			<Button variant="outline" disabled={store.busy} onclick={() => run(cheat, done)}>{name}</Button>
		{/each}
	</div>
{/snippet}

<div class="cheat">
	<section>
		<Button
			disabled={store.busy}
			onclick={() => run({ do: 'all' }, `Mở hết rồi: cấp ${MAX_LEVEL}, đầy ví, đủ thẻ, đủ đồ.`)}
		>
			Mở khóa tất cả
		</Button>
		<p class="farm-hint">
			Lên cấp {MAX_LEVEL}, đầy ví, đủ thẻ, đủ đồ, thêm thùng và lượt quay, xóa giới hạn trong ngày.
		</p>
	</section>

	<section aria-labelledby="cheat-luck">
		<h3 id="cheat-luck">May rủi</h3>
		<div class="segmented-control" role="group" aria-labelledby="cheat-luck">
			{#each LUCKS as { id, name } (id)}
				<button
					type="button"
					class:active={farmCheat.luck === id}
					aria-pressed={farmCheat.luck === id}
					onclick={() => (farmCheat.luck = id)}
				>
					{name}
				</button>
			{/each}
		</div>
		<p class="farm-hint">
			Áp dụng cho Đập cộng, Nồi nâng bậc, Lửa nhỏ, Đổi đời, mở thùng, ghép đồ và đi trộm.
		</p>
	</section>

	<section aria-labelledby="cheat-level">
		<h3 id="cheat-level">Cấp trại</h3>
		<form
			class="cheat-level"
			onsubmit={(event) => {
				event.preventDefault();
				setLevel(Math.min(MAX_LEVEL, Math.max(1, Math.round(level) || 1)));
			}}
		>
			<input type="number" min="1" max={MAX_LEVEL} required aria-label="Cấp muốn đặt" bind:value={level} />
			<Button type="submit" variant="outline" disabled={store.busy}>Đặt cấp</Button>
		</form>
		<div class="cheat-grid">
			{#each ERAS as { id, name, from } (id)}
				<Button variant="outline" disabled={store.busy} onclick={() => setLevel(from)}>
					Cấp {from}, {name}
				</Button>
			{/each}
		</div>
	</section>

	<section aria-labelledby="cheat-time">
		<h3 id="cheat-time">Tua thời gian</h3>
		<div class="cheat-row">
			{#each TIMES as { name, hours } (hours)}
				<Button
					variant="outline"
					disabled={store.busy}
					onclick={() => run({ do: 'time', hours }, `Đã qua ${name}.`)}
				>
					{name}
				</Button>
			{/each}
		</div>
		<p class="farm-hint">
			Xương, thùng, sự kiện và bùa đều tính như bạn đi vắng chừng đó. Lịch điểm danh không đổi.
		</p>
	</section>

	<section aria-labelledby="cheat-gifts">
		<h3 id="cheat-gifts">Cho thêm</h3>
		{@render shortcuts(GIFTS)}
	</section>

	<section aria-labelledby="cheat-people">
		<h3 id="cheat-people">Hàng xóm</h3>
		{@render shortcuts(PEOPLE)}
	</section>

	<section aria-labelledby="cheat-back">
		<h3 id="cheat-back">Làm lại</h3>
		<div class="cheat-grid">
			<Button
				variant="outline"
				disabled={store.busy}
				onclick={() => run({ do: 'restore' }, 'Trại và thẻ đã về như trước khi cheat.')}
			>
				Trả lại trại trước khi cheat
			</Button>
			{#if sure}
				<Button
					variant="destructive"
					disabled={store.busy}
					onclick={() => run({ do: 'reset' }, 'Trại đã dỡ. Bạn là người mới.')}
				>
					Chắc chắn dỡ trại
				</Button>
			{:else}
				<Button variant="outline" disabled={store.busy} onclick={() => (sure = true)}>
					Dỡ trại, làm người mới
				</Button>
			{/if}
		</div>
		<p class="farm-hint">
			Lần cheat đầu tiên cất lại trại và thẻ của bạn. Trả lại thì mọi thứ làm từ lúc đó sẽ mất; trại hàng xóm
			và nhật ký giữ nguyên.
		</p>
	</section>
</div>

<style>
	.cheat {
		display: grid;
		gap: 1.75rem;
	}

	section {
		display: grid;
		gap: 0.75rem;
	}

	h3 {
		margin: 0;
	}

	.cheat-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}

	.cheat-row,
	.cheat-level {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	input {
		width: 6rem;
		min-height: 2.75rem;
		padding-inline: 0.75rem;
		border: 1px solid var(--md-sys-color-outline);
		border-radius: 0.5rem;
		font: inherit;
		font-variant-numeric: tabular-nums;
		color: inherit;
		background: var(--md-sys-color-surface-bright);
	}
</style>
