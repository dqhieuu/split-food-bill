<script lang="ts">
	import { Input } from '$lib/components/ui/input';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Switch } from '$lib/components/ui/switch';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';

	let name = $state('Cơm gà và nước');
	let amount = $state('100.000');
	let checked = $state(true);
	let notification = $state(false);
	let tab = $state<'manual' | 'equal'>('manual');
	let unit = $state<1000 | 1>(1000);
	let theme = $state<'light' | 'dark' | 'system'>('system');
	let { theme: previewTheme = 'light' }: { theme?: 'light' | 'dark' } = $props();
	$effect(() => {
		document.documentElement.dataset.theme = previewTheme;
		document.documentElement.style.colorScheme = previewTheme;
	});
</script>

<div class="showcase">
	<section>
		<h3>Segmented controls</h3>
		<div class="row">
			<div class="segmented-control" role="group" aria-label="Cách chia">
				<button class:active={tab === 'manual'} onclick={() => (tab = 'manual')}>Nhập từng người</button>
				<button class:active={tab === 'equal'} onclick={() => (tab = 'equal')}>Chia đều</button>
			</div>
			<div class="unit-control">
				<span>Đơn vị</span>
				<div class="segmented-control" role="group" aria-label="Đơn vị">
					<button class:active={unit === 1000} onclick={() => (unit = 1000)}>Nghìn đồng</button>
					<button class:active={unit === 1} onclick={() => (unit = 1)}>Đồng</button>
				</div>
			</div>
		</div>
	</section>

	<section>
		<h3>Theme picker</h3>
		<div class="theme-picker" role="group" aria-label="Giao diện">
			<button class:active={theme === 'light'} onclick={() => (theme = 'light')}>Sáng</button>
			<button class:active={theme === 'dark'} onclick={() => (theme = 'dark')}>Tối</button>
			<button class:active={theme === 'system'} onclick={() => (theme = 'system')}>Hệ thống</button>
		</div>
	</section>

	<section>
		<h3>Inputs</h3>
		<div class="form-grid">
			<label class="field">
				<span>Mô tả</span>
				<Input aria-label="Mô tả" bind:value={name} />
			</label>
			<label class="field">
				<span>Số tiền</span>
				<Input aria-label="Số tiền" bind:value={amount} />
			</label>
		</div>
	</section>

	<section>
		<h3>Selection</h3>
		<div class="row">
			<label class="checkbox-label">
				<Checkbox aria-label="Đã thanh toán" bind:checked />
				Đã thanh toán
			</label>
			<label class="checkbox-label">
				<Switch aria-label="Thông báo Discord" bind:checked={notification} />
				Thông báo Discord
			</label>
		</div>
	</section>

	<section>
		<h3>Badges & pills</h3>
		<div class="row">
			<Badge>Mới</Badge>
			<Badge variant="secondary">Phụ</Badge>
			<Badge variant="destructive">Quá hạn</Badge>
			<Badge variant="outline">Nháp</Badge>
			<span class="status-pill success">Thành công</span>
			<span class="status-pill danger">Lỗi</span>
			<span class="mini-pill">Phần của bạn</span>
		</div>
	</section>

	<section>
		<h3>Button</h3>
		<div class="row">
			<Button>Lưu thay đổi</Button>
			<Button variant="outline">Huỷ</Button>
		</div>
	</section>
</div>

<style>
	.showcase {
		display: flex;
		flex-direction: column;
		gap: calc(var(--spacing) * 6);
		padding: calc(var(--spacing) * 6);
		border: 1px solid var(--md-sys-color-outline-variant);
		border-radius: 0.75rem;
		background: var(--md-sys-color-surface-bright);
		color: var(--md-sys-color-on-surface);
	}
	.showcase h3 {
		margin-bottom: calc(var(--spacing) * 2.5);
		color: var(--md-sys-color-on-surface-variant);
		font-size: var(--md-sys-typescale-label-large-size);
		font-weight: 600;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: calc(var(--spacing) * 3);
	}
	.form-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(13.75rem, 1fr));
		gap: calc(var(--spacing) * 3.5);
	}
	.checkbox-label {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--spacing) * 2);
		font-size: var(--md-sys-typescale-body-medium-size);
	}
</style>
