<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { LoaderCircle, Sparkles, X } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import type { AppState } from '$lib/domain/types';
	import { buildRecap } from './compute';
	import { formatRecapDateKey, getRecapCutoffDate, RECAP_SOUNDTRACK_URL, RECAP_YEAR } from './config';
	import type { RecapData } from './types';
	import type { RecapHandle } from './player/entry';

	let {
		appState,
		actor,
		groupName = '',
		floating = false
	}: {
		appState: AppState;
		actor: string;
		groupName?: string;
		floating?: boolean;
	} = $props();

	let open = $state(false);
	let floatingDismissed = $state(false);
	function floatingDismissKey() {
		return `split-food-bill:recap-${RECAP_YEAR}:floating-dismissed:${actor}`;
	}

	onMount(() => {
		if (!floating) return;
		try {
			floatingDismissed = localStorage.getItem(floatingDismissKey()) === '1';
		} catch {
			/* Storage blocked: the button simply stays available. */
		}
	});

	function openFloatingRecap() {
		if (floating) {
			floatingDismissed = true;
			try {
				localStorage.setItem(floatingDismissKey(), '1');
			} catch {
				/* Storage blocked: hide it for this page view only. */
			}
		}
		openRecap();
	}
	let mountEl = $state<HTMLDivElement>();
	let dialogEl = $state<HTMLDivElement>();
	let closeButton = $state<HTMLButtonElement>();
	let recapData = $state<RecapData | null>(null);
	let loading = $state(false);
	let error = $state('');
	let reactHandle: RecapHandle | null = null;

	const canShow = $derived(appState.members.some((member) => member.id === actor && member.active));

	function openRecap() {
		error = '';
		const data = buildRecap(appState, actor, groupName);
		if (!data) {
			error = 'Không tìm thấy thành viên để tạo recap.';
			open = true;
			return;
		}
		recapData = data;
		open = true;
	}

	function closeRecap() {
		open = false;
	}

	// Mount the React/Remotion island only on the client, after the modal opens.
	$effect(() => {
		if (!open || !mountEl || !recapData) return;
		const container = mountEl;
		const data = recapData;
		let cancelled = false;
		loading = true;
		error = '';

		const audioSrc = new URL(RECAP_SOUNDTRACK_URL, window.location.href).href;
		void import('./player/entry')
			.then(({ mountRecap }) => {
				if (cancelled) return;
				reactHandle = mountRecap(container, { data, audioSrc });
			})
			.catch((cause) => {
				if (!cancelled) error = (cause as Error)?.message || 'Không tải được trình phát video.';
			})
			.finally(() => {
				if (!cancelled) loading = false;
			});

		return () => {
			cancelled = true;
			reactHandle?.unmount();
			reactHandle = null;
		};
	});

	// Escape closes, body scroll locks, and focus moves into the dialog.
	$effect(() => {
		if (!open) return;
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		const onKeydown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				closeRecap();
			}
		};
		window.addEventListener('keydown', onKeydown);
		void tick().then(() => closeButton?.focus());
		return () => {
			document.body.style.overflow = previousOverflow;
			window.removeEventListener('keydown', onKeydown);
		};
	});

	function onBackdropClick(event: MouseEvent) {
		if (event.target === event.currentTarget) closeRecap();
	}
</script>

{#if floating}
	{#if canShow && !floatingDismissed}
		<button
			type="button"
			class="recap-2026-fab"
			aria-label={`Xem Năm ${RECAP_YEAR} có gì?`}
			onclick={openFloatingRecap}
		>
			<span class="recap-2026-fab-icon"><Sparkles size={19} aria-hidden="true" /></span>
			<span>Năm {RECAP_YEAR} có gì?</span>
		</button>
	{/if}
{:else if canShow}
	<Button variant="outline" class="recap-2026-trigger" onclick={openRecap}>
		<Sparkles size={17} aria-hidden="true" />
		Năm {RECAP_YEAR} có gì?
	</Button>
{/if}

{#if open}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="recap-2026-overlay" onclick={onBackdropClick}>
		<div
			class="recap-2026-dialog"
			role="dialog"
			aria-modal="true"
			aria-labelledby="recap-2026-title"
			bind:this={dialogEl}
			tabindex="-1"
		>
			<header class="recap-2026-header">
				<div class="recap-2026-heading">
					<span class="recap-2026-kicker">
						<Sparkles size={15} aria-hidden="true" />
						Chia tiền ăn · Năm {RECAP_YEAR} có gì?
					</span>
					<h2 id="recap-2026-title">
						{recapData ? `${recapData.user.name} · ${recapData.meta.groupName}` : `Năm ${RECAP_YEAR} có gì?`}
					</h2>
				</div>
				<button
					type="button"
					class="recap-2026-close"
					aria-label="Đóng video recap"
					bind:this={closeButton}
					onclick={closeRecap}
				>
					<X size={22} aria-hidden="true" />
				</button>
			</header>
			<div class="recap-2026-body">
				{#if loading}
					<div class="recap-2026-loading" role="status">
						<span class="recap-2026-spin"><LoaderCircle size={24} aria-hidden="true" /></span>
						Đang chuẩn bị video…
					</div>
				{/if}
				{#if error}
					<div class="recap-2026-error" role="alert">{error}</div>
				{/if}
				<div class="recap-2026-mount" bind:this={mountEl}></div>
			</div>
			<div class="recap-2026-footnote">
				Số liệu tính đến hết ngày {recapData?.meta.cutoffLabel ?? formatRecapDateKey(getRecapCutoffDate())}
			</div>
		</div>
	</div>
{/if}

<style>
	:global(.recap-2026-trigger) {
		background: var(--md-sys-color-tertiary-container);
		color: var(--md-sys-color-on-tertiary-container);
		border-color: color-mix(in srgb, var(--md-sys-color-tertiary) 38%, transparent);
		font-weight: 650;
	}

	.recap-2026-fab {
		position: fixed;
		right: 1.75rem;
		bottom: 1.75rem;
		z-index: 80;
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.55rem 1.15rem 0.55rem 0.6rem;
		border-radius: 999px;
		border: 1px solid rgba(233, 196, 106, 0.55);
		background: linear-gradient(135deg, #2f6049 0%, #1f4433 100%);
		color: #f7efe0;
		font-family: 'Inter Variable', system-ui, sans-serif;
		font-weight: 700;
		font-size: 0.95rem;
		letter-spacing: 0.01em;
		white-space: nowrap;
		box-shadow:
			0 14px 36px rgba(17, 40, 28, 0.32),
			0 0 0 4px rgba(233, 196, 106, 0.1);
		cursor: pointer;
		animation: recap-2026-glow 3.2s ease-in-out infinite;
	}

	.recap-2026-fab:hover {
		filter: brightness(1.07);
		box-shadow:
			0 16px 42px rgba(17, 40, 28, 0.4),
			0 0 0 5px rgba(233, 196, 106, 0.16);
	}

	.recap-2026-fab:focus-visible {
		outline: 2px solid #e9c46a;
		outline-offset: 3px;
	}

	.recap-2026-fab-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.9rem;
		height: 1.9rem;
		border-radius: 999px;
		background: rgba(233, 196, 106, 0.2);
		color: #f2d58a;
	}

	@keyframes recap-2026-glow {
		0%,
		100% {
			box-shadow:
				0 14px 36px rgba(17, 40, 28, 0.32),
				0 0 0 4px rgba(233, 196, 106, 0.1);
		}
		50% {
			box-shadow:
				0 16px 42px rgba(17, 40, 28, 0.38),
				0 0 0 7px rgba(233, 196, 106, 0.18);
		}
	}

	.recap-2026-overlay {
		position: fixed;
		inset: 0;
		z-index: 500;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
		background: rgba(6, 14, 10, 0.78);
		backdrop-filter: blur(6px);
	}

	.recap-2026-dialog {
		width: min(1240px, 94vw);
		height: min(calc(94vw * 0.5625 + 104px), 802px, 94dvh);
		max-height: 94dvh;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: 24px;
		border: 1px solid rgba(233, 196, 106, 0.25);
		background: #0b1711;
		box-shadow: 0 30px 100px rgba(0, 0, 0, 0.55);
		color: #f7efe0;
		outline: none;
	}

	.recap-2026-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 14px 18px 14px 22px;
		border-bottom: 1px solid rgba(247, 239, 224, 0.1);
		background: #0f1f17;
		flex-shrink: 0;
	}

	.recap-2026-heading {
		min-width: 0;
	}

	.recap-2026-kicker {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: #e9c46a;
	}

	.recap-2026-heading h2 {
		margin: 3px 0 0;
		font-family: 'Playfair Display Variable', Georgia, serif;
		font-size: clamp(1.05rem, 1.9vw, 1.45rem);
		font-weight: 700;
		line-height: 1.15;
		letter-spacing: -0.01em;
		color: #f7efe0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.recap-2026-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		border-radius: 999px;
		border: 1px solid rgba(247, 239, 224, 0.16);
		background: rgba(247, 239, 224, 0.06);
		color: #f7efe0;
		cursor: pointer;
	}

	.recap-2026-close:hover,
	.recap-2026-close:focus-visible {
		background: rgba(247, 239, 224, 0.14);
		outline: none;
	}

	.recap-2026-body {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		background: #08120d;
	}

	.recap-2026-mount {
		flex: 1;
		min-width: 0;
		min-height: 0;
		width: 100%;
		height: 100%;
	}

	.recap-2026-loading,
	.recap-2026-error {
		position: absolute;
		inset: 0;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 20px;
		text-align: center;
		color: #f7efe0;
		font-size: 14px;
		font-weight: 500;
		pointer-events: none;
	}

	.recap-2026-error {
		color: #ffb4a8;
		pointer-events: auto;
	}

	.recap-2026-spin {
		display: inline-flex;
		animation: recap-2026-spin 0.9s linear infinite;
	}

	.recap-2026-footnote {
		flex-shrink: 0;
		padding: 8px 18px;
		border-top: 1px solid rgba(247, 239, 224, 0.08);
		background: #0f1f17;
		text-align: center;
		font-size: 11px;
		color: rgba(247, 239, 224, 0.5);
	}

	@keyframes recap-2026-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (max-width: 48rem) {
		.recap-2026-fab {
			right: 1rem;
			bottom: calc(5.25rem + env(safe-area-inset-bottom, 0px));
			padding: 0.5rem 1rem 0.5rem 0.55rem;
			font-size: 0.9rem;
		}

		.recap-2026-overlay {
			padding: 0;
			align-items: stretch;
			justify-content: stretch;
			background: #08120d;
			backdrop-filter: none;
		}

		.recap-2026-dialog {
			width: 100vw;
			height: 100dvh;
			max-height: none;
			border-radius: 0;
			border: none;
			box-shadow: none;
		}

		.recap-2026-header {
			padding: calc(10px + env(safe-area-inset-top)) 12px 10px 16px;
		}

		.recap-2026-footnote {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.recap-2026-spin,
		.recap-2026-fab {
			animation: none;
		}
	}
</style>
