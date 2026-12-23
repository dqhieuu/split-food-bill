<script lang="ts" module>
	import { ApiError } from '$lib/client/api-error';
	import { percents } from '$lib/domain/farm/chance';

	/** One chance, rounded together with its opposite so the two always make 100. */
	export const percent = (chance: number, digits = 2): string => percents([chance, 1 - chance], digits)[0];
	/** No answer came back, so it may have gone through: only the very same request may be sent again. */
	export const isLost = (cause: unknown): boolean => !(cause instanceof ApiError) || cause.status >= 500;
	export const said = (cause: unknown): string =>
		cause instanceof Error ? cause.message : 'Trại không trả lời. Vui lòng thử lại.';
	export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** After a show: a closing dialog hands the focus back a moment later, to a button that is often disabled by now. */
	export const refocus = (find: () => HTMLElement | null | undefined): void =>
		void setTimeout(() => find()?.focus({ preventScroll: true }), 80);
	export type OddsPart = { id: string; label: string; chance: number };
</script>

<script lang="ts">
	import '$lib/styles/views/farm-play.css';

	let {
		parts,
		label,
		small = false,
		hit = ''
	}: {
		/** Side by side in this order; together they make 1. */
		parts: OddsPart[];
		label: string;
		small?: boolean;
		/** The part that came true. */
		hit?: string;
	} = $props();
	const numbers = $derived(percents(parts.map(({ chance }) => chance)));
</script>

<div class="odds" class:small role="group" aria-label={label}>
	<div class="odds-bar" aria-hidden="true">
		{#each parts as { id, chance } (id)}
			<i data-part={id} style:flex-grow={chance} class:hit={hit === id}></i>
		{/each}
	</div>
	<ul>
		{#each parts as { id, label: name }, index (id)}
			<li class:hit={hit === id} data-part={id}>
				<span><i data-part={id} aria-hidden="true"></i>{name}</span>
				<strong>{numbers[index]}</strong>
			</li>
		{/each}
	</ul>
</div>
