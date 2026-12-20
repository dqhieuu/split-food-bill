<script lang="ts">
	let { label = 'Đang tải dữ liệu…' }: { label?: string } = $props();
	const barHeights = [42, 66, 54, 84, 62, 92, 48, 76];
	const rowWidths = [72, 58, 66, 44];
</script>

<div class="loading-skeleton" role="status" aria-live="polite" aria-busy="true">
	<span class="sr-only">{label}</span>
	<div class="skeleton-heading" aria-hidden="true">
		<div class="skeleton-block skeleton-heading-title"></div>
		<div class="skeleton-block skeleton-heading-action"></div>
	</div>
	<div class="skeleton-layout" aria-hidden="true">
		<section class="panel skeleton-card skeleton-card-chart">
			<div class="skeleton-card-head">
				<div class="skeleton-block skeleton-title"></div>
				<div class="skeleton-block skeleton-pill"></div>
			</div>
			<div class="skeleton-chart">
				{#each barHeights as height}
					<span class="skeleton-block skeleton-bar" style:height={`${height}%`}></span>
				{/each}
			</div>
		</section>
		<section class="panel skeleton-card skeleton-card-list">
			<div class="skeleton-card-head">
				<div class="skeleton-block skeleton-title"></div>
				<div class="skeleton-block skeleton-pill skeleton-pill-short"></div>
			</div>
			<div class="skeleton-rows">
				{#each rowWidths as width}
					<div class="skeleton-row">
						<div class="skeleton-block skeleton-avatar"></div>
						<div class="skeleton-row-text">
							<div class="skeleton-block skeleton-line" style:width={`${width}%`}></div>
							<div
								class="skeleton-block skeleton-subline"
								style:width={`${Math.max(24, width - 24)}%`}
							></div>
						</div>
						<div class="skeleton-block skeleton-amount"></div>
					</div>
				{/each}
			</div>
		</section>
		<section class="panel skeleton-card skeleton-card-wide">
			<div class="skeleton-card-head">
				<div class="skeleton-block skeleton-title"></div>
				<div class="skeleton-block skeleton-pill skeleton-pill-short"></div>
			</div>
			<div class="skeleton-table">
				{#each Array.from({ length: 5 }) as _}
					<div class="skeleton-table-row">
						<div class="skeleton-block skeleton-cell"></div>
						<div class="skeleton-block skeleton-cell"></div>
						<div class="skeleton-block skeleton-cell"></div>
						<div class="skeleton-block skeleton-cell"></div>
					</div>
				{/each}
			</div>
		</section>
	</div>
</div>
