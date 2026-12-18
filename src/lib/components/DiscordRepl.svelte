<script lang="ts">
	import { onMount } from 'svelte';
	import { EditorView, basicSetup } from 'codemirror';
	import { json } from '@codemirror/lang-json';
	import { LoaderCircle, Play, Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { ApiError, runDiscordReplInteraction } from '$lib/client/api';
	import type { DiscordEmbed } from '$lib/domain/notifications';
	import type { AppState } from '$lib/domain/types';
	import DiscordPreview from './DiscordPreview.svelte';

	type Preset = 'balance' | 'select' | 'ping' | 'custom';
	type ReplEntry = {
		id: string;
		at: string;
		ok: boolean;
		status: number;
		request: string;
		response: string;
		content: string;
		embeds: DiscordEmbed[];
	};

	const BALANCE_GROUP_SELECT_PREFIX = 'balance:group:';
	let { appState, actor, groupId = '' }: { appState: AppState; actor: string; groupId?: string } = $props();

	const discordIdFor = (uid: string) => (uid.startsWith('discord_') ? uid.slice(8) : uid);
	// The view is keyed by group + actor, so the initial prop is the intended starting selection.
	// svelte-ignore state_referenced_locally
	let actorId = $state(discordIdFor(actor));
	let preset = $state<Preset>('balance');
	let text = $state('');
	let error = $state('');
	let running = $state(false);
	let entries = $state<ReplEntry[]>([]);
	let editorHost: HTMLDivElement;
	let editorView: EditorView | undefined;
	let updatingDocument = false;

	const actorOptions = $derived(
		[...appState.members]
			.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
			.map((member) => ({
				label: `${member.name} · ${discordIdFor(member.id)}${member.active ? '' : ' (ngừng hoạt động)'}`,
				value: discordIdFor(member.id)
			}))
	);

	function buildPreset(kind: Exclude<Preset, 'custom'>, userId = actorId): string {
		if (kind === 'ping') return JSON.stringify({ type: 1 }, null, 2);
		if (kind === 'select')
			return JSON.stringify(
				{
					type: 3,
					user: { id: userId },
					data: {
						component_type: 3,
						custom_id: `${BALANCE_GROUP_SELECT_PREFIX}${userId}`,
						values: [groupId || 'local']
					}
				},
				null,
				2
			);
		return JSON.stringify(
			{
				type: 2,
				user: { id: userId },
				data: { name: 'balance' }
			},
			null,
			2
		);
	}

	function setEditorText(next: string) {
		text = next;
		if (!editorView) return;
		updatingDocument = true;
		editorView.dispatch({
			changes: { from: 0, to: editorView.state.doc.length, insert: next }
		});
		updatingDocument = false;
	}

	function applyPreset(kind: Preset) {
		if (kind === 'custom') return;
		preset = kind;
		setEditorText(buildPreset(kind));
	}

	function changeActor(event: Event) {
		actorId = (event.currentTarget as HTMLSelectElement).value;
		if (preset !== 'custom') applyPreset(preset);
	}

	onMount(() => {
		const initial = buildPreset('balance');
		text = initial;
		editorView = new EditorView({
			doc: initial,
			parent: editorHost,
			extensions: [
				basicSetup,
				json(),
				EditorView.lineWrapping,
				EditorView.contentAttributes.of({
					'aria-label': 'Payload JSON tương tác Discord'
				}),
				EditorView.updateListener.of((update) => {
					if (!update.docChanged) return;
					text = update.state.doc.toString();
					if (!updatingDocument && preset !== 'custom') preset = 'custom';
				}),
				EditorView.domEventHandlers({
					keydown(event) {
						if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
							event.preventDefault();
							void execute();
							return true;
						}
						return false;
					}
				})
			]
		});
		return () => editorView?.destroy();
	});

	function addEntry(entry: ReplEntry) {
		entries = [entry, ...entries].slice(0, 20);
	}

	function describeResponse(body: unknown) {
		if (!body || typeof body !== 'object') return { content: '', embeds: [] as DiscordEmbed[] };
		const data = (body as { data?: unknown }).data;
		if (!data || typeof data !== 'object') return { content: '', embeds: [] as DiscordEmbed[] };
		const { content, embeds } = data as { content?: unknown; embeds?: unknown };
		return {
			content: typeof content === 'string' ? content : '',
			embeds: Array.isArray(embeds) ? (embeds as DiscordEmbed[]) : []
		};
	}

	async function execute() {
		if (running) return;
		error = '';
		const request = text;
		let payload: unknown;
		try {
			payload = JSON.parse(request);
		} catch (cause) {
			error = `Payload JSON không hợp lệ: ${cause instanceof Error ? cause.message : String(cause)}`;
			return;
		}
		running = true;
		try {
			const body = await runDiscordReplInteraction(payload);
			const { content, embeds } = describeResponse(body);
			addEntry({
				id: crypto.randomUUID(),
				at: new Date().toLocaleTimeString('vi-VN'),
				ok: true,
				status: 200,
				request,
				response: JSON.stringify(body, null, 2),
				content,
				embeds
			});
		} catch (cause) {
			const status = cause instanceof ApiError ? cause.status : 0;
			const message = cause instanceof Error ? cause.message : String(cause);
			addEntry({
				id: crypto.randomUUID(),
				at: new Date().toLocaleTimeString('vi-VN'),
				ok: false,
				status,
				request,
				response: JSON.stringify({ message }, null, 2),
				content: '',
				embeds: []
			});
		} finally {
			running = false;
		}
	}
</script>

<section class="panel discord-repl" aria-label="Discord REPL">
	<div class="panel-heading">
		<div>
			<h2>Discord REPL <span class="qa-badge">QA</span></h2>
			<p>
				Gửi payload tương tác Discord trực tiếp tới Worker cục bộ, bỏ qua lớp xác thực webhook. Chỉ dùng khi
				Giao diện QA đang bật.
			</p>
		</div>
	</div>
	<div class="discord-repl-body">
		<div class="discord-repl-controls">
			<label class="discord-repl-field">
				<span>Tài khoản Discord</span>
				<select aria-label="Tài khoản Discord" value={actorId} onchange={changeActor}>
					{#each actorOptions as option}
						<option value={option.value}>{option.label}</option>
					{/each}
				</select>
			</label>
			<label class="discord-repl-field">
				<span>Mẫu tương tác</span>
				<select
					aria-label="Mẫu tương tác"
					value={preset}
					onchange={(event) => applyPreset(event.currentTarget.value as Preset)}
				>
					{#if preset === 'custom'}<option value="custom">Tùy chỉnh</option>{/if}
					<option value="balance">Lệnh /balance</option>
					<option value="select">Chọn nhóm</option>
					<option value="ping">PING</option>
				</select>
			</label>
		</div>
		<div class="discord-repl-editor-wrap">
			<div class="discord-repl-editor" bind:this={editorHost}></div>
		</div>
		<div class="discord-repl-actions">
			<Button onclick={execute} disabled={running}>
				{#if running}<LoaderCircle class="spin" size={16} />Đang chạy…{:else}<Play size={16} />Chạy{/if}
			</Button>
			<span class="fine-print">Ctrl/⌘ + Enter</span>
			{#if entries.length}
				<Button variant="ghost" onclick={() => (entries = [])}><Trash2 size={15} />Xóa lịch sử</Button>
			{/if}
		</div>
		{#if error}<p class="validation-error" role="alert">{error}</p>{/if}
		{#if entries.length}
			<div class="discord-repl-output" aria-live="polite">
				{#each entries as entry (entry.id)}
					<article class="discord-repl-entry" data-ok={entry.ok}>
						<header>
							<span class="discord-repl-status" data-ok={entry.ok}
								>{entry.status ? `HTTP ${entry.status}` : 'Lỗi'}</span
							>
							<time>{entry.at}</time>
						</header>
						{#if entry.content}<p class="discord-repl-content">{entry.content}</p>{/if}
						{#if entry.embeds.length}
							<DiscordPreview message={{ content: entry.content, embeds: entry.embeds }} />
						{/if}
						<pre>{entry.response}</pre>
						<details>
							<summary>Payload đã gửi</summary>
							<pre>{entry.request}</pre>
						</details>
					</article>
				{/each}
			</div>
		{/if}
	</div>
</section>
