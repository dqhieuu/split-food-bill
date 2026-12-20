<script lang="ts">
	import { onDestroy } from 'svelte';

	let { theme = 'light' }: { theme?: 'light' | 'dark' } = $props();
	$effect(() => {
		document.documentElement.dataset.theme = theme;
		document.documentElement.style.colorScheme = theme;
	});
	onDestroy(() => {
		document.documentElement.dataset.theme = 'light';
		document.documentElement.style.colorScheme = 'light';
	});

	const m3 = (role: string) => `--md-sys-color-${role}`;
	const groups = [
		{
			title: 'Primary',
			tokens: [
				'primary',
				'on-primary',
				'primary-container',
				'on-primary-container',
				'primary-fixed',
				'primary-fixed-dim',
				'on-primary-fixed',
				'on-primary-fixed-variant'
			].map(m3)
		},
		{
			title: 'Secondary',
			tokens: [
				'secondary',
				'on-secondary',
				'secondary-container',
				'on-secondary-container',
				'secondary-fixed',
				'secondary-fixed-dim',
				'on-secondary-fixed',
				'on-secondary-fixed-variant'
			].map(m3)
		},
		{
			title: 'Tertiary',
			tokens: [
				'tertiary',
				'on-tertiary',
				'tertiary-container',
				'on-tertiary-container',
				'tertiary-fixed',
				'tertiary-fixed-dim',
				'on-tertiary-fixed',
				'on-tertiary-fixed-variant'
			].map(m3)
		},
		{
			title: 'Error',
			tokens: ['error', 'on-error', 'error-container', 'on-error-container'].map(m3)
		},
		{
			title: 'Neutral surfaces & outlines',
			tokens: [
				'background',
				'on-background',
				'surface',
				'on-surface',
				'surface-variant',
				'on-surface-variant',
				'surface-tint',
				'surface-dim',
				'surface-bright',
				'surface-container-lowest',
				'surface-container-low',
				'surface-container',
				'surface-container-high',
				'surface-container-highest',
				'outline',
				'outline-variant',
				'inverse-surface',
				'inverse-on-surface',
				'inverse-primary',
				'shadow',
				'scrim'
			].map(m3)
		},
		{
			title: 'App extensions',
			tokens: [
				'--app-primary-hover',
				'--app-success',
				'--app-on-success',
				'--app-success-container',
				'--app-on-success-container',
				'--app-surface-translucent',
				'--app-surface-selected',
				'--app-on-surface-selected',
				'--app-scrim',
				'--app-state-hover',
				'--app-state-hover-strong',
				'--app-state-ring',
				'--app-state-success',
				'--app-state-gold',
				'--app-shadow-soft',
				'--app-shadow',
				'--app-shadow-strong',
				'--app-data-low',
				'--app-data-high',
				'--app-data-gold',
				'--app-data-gold-bright',
				'--app-brand-green',
				'--app-white',
				'--app-black'
			]
		}
	];
</script>

<div class="token-page">
	<section class="theme-panel">
		<header>
			<span class="theme-badge">{theme === 'light' ? 'Sáng' : 'Tối'}</span>
			<h2>{theme === 'light' ? 'Light scheme' : 'Dark scheme'}</h2>
		</header>
		<p class="source">
			Official role names follow <code>--md-sys-color-*</code>. App extensions are prefixed
			<code>--app-*</code>.
		</p>
		{#each groups as group}
			<div class="token-group">
				<h3>{group.title}</h3>
				<div class="token-grid">
					{#each group.tokens as token}
						<div class="token-card">
							<span class="token-swatch" style:background={`var(${token})`}></span>
							<code>{token}</code>
						</div>
					{/each}
				</div>
			</div>
		{/each}
	</section>
</div>

<style>
	.token-page {
		font-family: var(--font-sans);
	}
	.theme-panel {
		padding: calc(var(--spacing) * 5);
		border: 1px solid var(--md-sys-color-outline-variant);
		border-radius: 0.875rem;
		background: var(--md-sys-color-surface);
		color: var(--md-sys-color-on-surface);
	}
	.theme-panel header {
		display: flex;
		align-items: center;
		gap: calc(var(--spacing) * 2.5);
		margin-bottom: calc(var(--spacing) * 1.5);
	}
	.theme-panel h2 {
		font-size: var(--md-sys-typescale-title-medium-size);
	}
	.source {
		margin-bottom: calc(var(--spacing) * 4);
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-label-large-size);
	}
	.source code {
		font-size: var(--md-sys-typescale-label-medium-size);
	}
	.theme-badge {
		padding: calc(var(--spacing) * 0.5) calc(var(--spacing) * 2);
		border-radius: 999px;
		background: var(--md-sys-color-secondary-container);
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-label-medium-size);
		font-weight: 600;
	}
	.token-group + .token-group {
		margin-top: calc(var(--spacing) * 4);
	}
	.token-group h3 {
		margin-bottom: calc(var(--spacing) * 2);
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-label-medium-size);
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}
	.token-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11.875rem, 1fr));
		gap: calc(var(--spacing) * 2);
	}
	.token-card {
		display: flex;
		align-items: center;
		gap: calc(var(--spacing) * 2);
		min-width: 0;
		padding: calc(var(--spacing) * 1.5);
		border: 1px solid var(--md-sys-color-outline-variant);
		border-radius: 0.5rem;
		background: var(--md-sys-color-surface-container-low);
	}
	.token-swatch {
		flex-shrink: 0;
		width: 1.5rem;
		height: 1.5rem;
		border: 1px solid var(--md-sys-color-outline-variant);
		border-radius: 0.375rem;
	}
	.token-card code {
		overflow: hidden;
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-label-medium-size);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
