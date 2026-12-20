<script lang="ts">
	let { theme = 'light' }: { theme?: 'light' | 'dark' } = $props();
	$effect(() => {
		document.documentElement.dataset.theme = theme;
		document.documentElement.style.colorScheme = theme;
	});

	const roles = [
		'display-large',
		'display-medium',
		'display-small',
		'headline-large',
		'headline-medium',
		'headline-small',
		'title-large',
		'title-medium',
		'title-small',
		'body-large',
		'body-medium',
		'body-small',
		'label-large',
		'label-medium',
		'label-small'
	];
</script>

<div class="type-page">
	<header>
		<p class="eyebrow">Material 3 type scale</p>
		<h2>{theme === 'light' ? 'Light theme' : 'Dark theme'}</h2>
		<p class="source">Inter Variable · Vietnamese subset</p>
	</header>
	{#each roles as role}
		<div class="type-row">
			<code>--md-sys-typescale-{role}</code>
			<p
				class="sample"
				style:font-family={`var(--md-sys-typescale-${role}-font)`}
				style:font-size={`var(--md-sys-typescale-${role}-size)`}
				style:line-height={`var(--md-sys-typescale-${role}-line-height)`}
				style:font-weight={`var(--md-sys-typescale-${role}-weight)`}
				style:letter-spacing={`var(--md-sys-typescale-${role}-tracking)`}
			>
				Chia tiền ăn 123.456 ₫
			</p>
		</div>
	{/each}
</div>

<style>
	.type-page {
		padding: calc(var(--spacing) * 6);
		border: 1px solid var(--md-sys-color-outline-variant);
		border-radius: 0.875rem;
		background: var(--md-sys-color-surface);
		color: var(--md-sys-color-on-surface);
		font-family: var(--font-sans);
	}
	header {
		margin-bottom: calc(var(--spacing) * 4);
	}
	.eyebrow {
		margin-bottom: var(--spacing);
		color: var(--md-sys-color-primary);
		font-size: var(--md-sys-typescale-label-large-size);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	h2 {
		font-size: var(--md-sys-typescale-title-large-size);
		line-height: var(--md-sys-typescale-title-large-line-height);
	}
	.source {
		margin-top: var(--spacing);
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-body-small-size);
	}
	.type-row {
		display: grid;
		grid-template-columns: minmax(13.75rem, 18.75rem) minmax(0, 1fr);
		align-items: baseline;
		gap: calc(var(--spacing) * 4);
		padding: calc(var(--spacing) * 2.5) 0;
		border-top: 1px solid var(--md-sys-color-outline-variant);
	}
	.type-row code {
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-label-medium-size);
	}
	.sample {
		overflow-wrap: anywhere;
	}
	@media (max-width: 45rem) {
		.type-row {
			grid-template-columns: 1fr;
			gap: var(--spacing);
		}
	}
</style>
