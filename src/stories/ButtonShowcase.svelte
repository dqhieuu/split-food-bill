<script lang="ts">
	import { Plus, QrCode, Undo2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';

	let { theme = 'light' }: { theme?: 'light' | 'dark' } = $props();
	$effect(() => {
		document.documentElement.dataset.theme = theme;
		document.documentElement.style.colorScheme = theme;
	});
</script>

<div class="showcase">
	<section>
		<h3>Variants</h3>
		<div class="row">
			<Button>Tạo hoá đơn</Button>
			<Button variant="outline">Huỷ</Button>
			<Button variant="secondary">Phụ</Button>
			<Button variant="ghost">Bỏ qua</Button>
			<Button variant="destructive">Xoá</Button>
			<Button variant="link">Xem thêm</Button>
		</div>
	</section>
	<section>
		<h3>With icons</h3>
		<div class="row">
			<Button><Plus size={16} /> Thêm hoá đơn</Button>
			<Button variant="outline"><QrCode size={16} /> Mã QR</Button>
			<Button variant="outline"><Undo2 size={14} /> Hoàn tác</Button>
		</div>
	</section>
	<section>
		<h3>Disabled</h3>
		<div class="row">
			<Button disabled>Tạo hoá đơn</Button>
			<Button variant="outline" disabled>Mã QR</Button>
		</div>
	</section>
</div>

<style>
	.showcase {
		display: flex;
		flex-direction: column;
		gap: calc(var(--spacing) * 5);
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
		gap: calc(var(--spacing) * 2.5);
	}
</style>
