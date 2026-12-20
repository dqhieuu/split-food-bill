<script lang="ts">
	const scale = [
		['0', '0px'],
		['0.5', '2px'],
		['1', '4px'],
		['1.5', '6px'],
		['2', '8px'],
		['2.5', '10px'],
		['3', '12px'],
		['3.5', '14px'],
		['4', '16px'],
		['5', '20px'],
		['6', '24px'],
		['8', '32px'],
		['9', '36px'],
		['10', '40px'],
		['12', '48px'],
		['14', '56px'],
		['16', '64px'],
		['18', '72px']
	];
</script>

<div class="spacing-page">
	<header>
		<p class="eyebrow">Tailwind spacing scale</p>
		<h2>--spacing: 0.25rem · 4px grid</h2>
	</header>
	<div class="cols">
		<div class="labels">
			{#each scale as [mult, px]}
				<div class="row">
					<code>--spacing × {mult}</code>
					<span>{px}</span>
				</div>
			{/each}
		</div>
		<div class="bars">
			{#each scale as [mult]}
				<div class="row">
					<span class="bar" style:width={`calc(var(--spacing) * ${mult})`}></span>
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.spacing-page {
		padding: calc(var(--spacing) * 6);
		border: 1px solid var(--md-sys-color-outline-variant);
		border-radius: calc(var(--spacing) * 3.5);
		background: var(--md-sys-color-surface);
		color: var(--md-sys-color-on-surface);
		font-family: var(--font-sans);
	}
	header {
		margin-bottom: calc(var(--spacing) * 5);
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
	.cols {
		display: grid;
		grid-template-columns: minmax(13.75rem, 17.5rem) minmax(0, 1fr);
		gap: calc(var(--spacing) * 6);
	}
	.row {
		display: flex;
		align-items: center;
		gap: calc(var(--spacing) * 3);
		min-height: calc(var(--spacing) * 8);
		border-top: 1px solid var(--md-sys-color-outline-variant);
	}
	.labels code {
		color: var(--md-sys-color-on-surface);
		font-size: var(--md-sys-typescale-label-medium-size);
	}
	.labels span {
		margin-left: auto;
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-label-medium-size);
	}
	.bar {
		display: block;
		height: calc(var(--spacing) * 3);
		border-radius: calc(var(--spacing) * 0.5);
		background: var(--md-sys-color-primary);
	}
	@media (max-width: 45rem) {
		.cols {
			grid-template-columns: 1fr;
			gap: 0;
		}
		.bars {
			display: none;
		}
	}
</style>
