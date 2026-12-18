<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { EditorView, basicSetup } from 'codemirror';
	import { json } from '@codemirror/lang-json';
	import { LoaderCircle, Play, Send, Trash2 } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button';
	import { ApiError, runDiscordReplInteraction } from '$lib/client/api';
	import type { DiscordEmbed } from '$lib/domain/notifications';
	import type { AppState } from '$lib/domain/types';
	import DiscordPreview from './DiscordPreview.svelte';

	type Preset = 'balance' | 'select' | 'ping' | 'custom';
	type Mode = 'simulator' | 'json';
	type SelectMenu = {
		customId: string;
		placeholder: string;
		options: { label: string; value: string }[];
	};
	type SimButton = {
		label: string;
		style: number;
		url?: string;
		customId?: string;
	};
	type SimFile = {
		name: string;
		type: string;
		data: string;
	};
	type ReplEntry = {
		id: string;
		at: string;
		ok: boolean;
		status: number;
		request: string;
		response: string;
		content: string;
		embeds: DiscordEmbed[];
		files?: SimFile[];
	};
	type SimMessage = {
		id: string;
		kind: 'user' | 'bot' | 'system';
		at: string;
		text: string;
		author?: string;
		content?: string;
		embeds?: DiscordEmbed[];
		selects?: SelectMenu[];
		buttons?: SimButton[];
		files?: SimFile[];
		ephemeral?: boolean;
		pending?: boolean;
		error?: boolean;
		request?: string;
		response?: string;
	};

	const BALANCE_GROUP_SELECT_PREFIX = 'balance:group:';
	const INTERACTION_APPLICATION_COMMAND = 2;
	const INTERACTION_MESSAGE_COMPONENT = 3;
	const COMPONENT_TYPE_BUTTON = 2;
	const COMPONENT_TYPE_STRING_SELECT = 3;
	const BUTTON_STYLE_PRIMARY = 1;
	const BUTTON_STYLE_LINK = 5;
	const RESPONSE_UPDATE_MESSAGE = 7;
	const EPHEMERAL_FLAG = 64;

	let { appState, actor, groupId = '' }: { appState: AppState; actor: string; groupId?: string } = $props();

	const discordIdFor = (uid: string) => (uid.startsWith('discord_') ? uid.slice(8) : uid);
	// The view is keyed by group + actor, so the initial prop is the intended starting selection.
	// svelte-ignore state_referenced_locally
	let actorId = $state(discordIdFor(actor));
	let mode = $state<Mode>('simulator');
	let preset = $state<Preset>('balance');
	let text = $state('');
	let error = $state('');
	let running = $state(false);
	let entries = $state<ReplEntry[]>([]);
	let command = $state('');
	let messages = $state<SimMessage[]>([]);
	let simBusy = $state(false);
	let chatHost: HTMLDivElement;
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
					type: INTERACTION_MESSAGE_COMPONENT,
					user: { id: userId },
					data: {
						component_type: COMPONENT_TYPE_STRING_SELECT,
						custom_id: `${BALANCE_GROUP_SELECT_PREFIX}${userId}`,
						values: [groupId || 'local']
					}
				},
				null,
				2
			);
		return JSON.stringify(
			{
				type: INTERACTION_APPLICATION_COMMAND,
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

	async function setMode(next: Mode) {
		mode = next;
		if (next === 'json') {
			await tick();
			editorView?.requestMeasure();
		}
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

	function parseFiles(body: unknown): SimFile[] {
		if (!body || typeof body !== 'object') return [];
		const files = (body as { files?: unknown }).files;
		if (!Array.isArray(files)) return [];
		return files.flatMap((file) => {
			if (!file || typeof file !== 'object') return [];
			const { name, type, data } = file as { name?: unknown; type?: unknown; data?: unknown };
			if (typeof name !== 'string' || typeof type !== 'string' || typeof data !== 'string') return [];
			return [{ name, type, data }];
		});
	}

	function describeResponse(body: unknown) {
		if (!body || typeof body !== 'object')
			return { content: '', embeds: [] as DiscordEmbed[], files: [] as SimFile[] };
		const data = (body as { data?: unknown }).data;
		if (!data || typeof data !== 'object')
			return { content: '', embeds: [] as DiscordEmbed[], files: parseFiles(body) };
		const { content, embeds } = data as { content?: unknown; embeds?: unknown };
		return {
			content: typeof content === 'string' ? content : '',
			embeds: Array.isArray(embeds) ? (embeds as DiscordEmbed[]) : [],
			files: parseFiles(body)
		};
	}

	function parseComponents(components: unknown): { selects: SelectMenu[]; buttons: SimButton[] } {
		const selects: SelectMenu[] = [];
		const buttons: SimButton[] = [];
		if (!Array.isArray(components)) return { selects, buttons };
		for (const row of components) {
			if (!row || typeof row !== 'object') continue;
			const children = (row as { components?: unknown }).components;
			if (!Array.isArray(children)) continue;
			for (const child of children) {
				if (!child || typeof child !== 'object') continue;
				const component = child as {
					type?: unknown;
					style?: unknown;
					label?: unknown;
					url?: unknown;
					custom_id?: unknown;
					placeholder?: unknown;
					options?: unknown;
				};
				if (component.type === COMPONENT_TYPE_BUTTON) {
					const style = typeof component.style === 'number' ? component.style : BUTTON_STYLE_PRIMARY;
					const label = typeof component.label === 'string' ? component.label : 'Nút';
					if (style === BUTTON_STYLE_LINK && typeof component.url === 'string')
						buttons.push({ label, style, url: component.url });
					else if (typeof component.custom_id === 'string')
						buttons.push({ label, style, customId: component.custom_id });
					continue;
				}
				if (component.type !== COMPONENT_TYPE_STRING_SELECT || typeof component.custom_id !== 'string')
					continue;
				const options = Array.isArray(component.options)
					? component.options.flatMap((option) => {
							if (!option || typeof option !== 'object') return [];
							const { label, value } = option as { label?: unknown; value?: unknown };
							if (typeof value !== 'string') return [];
							return [{ label: typeof label === 'string' ? label : value, value }];
						})
					: [];
				selects.push({
					customId: component.custom_id,
					placeholder:
						typeof component.placeholder === 'string' ? component.placeholder : 'Chọn một tùy chọn',
					options
				});
			}
		}
		return { selects, buttons };
	}

	function parseInteractionResponse(body: unknown) {
		const payload = body && typeof body === 'object' ? (body as { type?: unknown; data?: unknown }) : {};
		const data =
			payload.data && typeof payload.data === 'object'
				? (payload.data as { content?: unknown; embeds?: unknown; components?: unknown; flags?: unknown })
				: {};
		const flags = typeof data.flags === 'number' ? data.flags : 0;
		const components = parseComponents(data.components);
		return {
			type: typeof payload.type === 'number' ? payload.type : 0,
			content: typeof data.content === 'string' ? data.content : '',
			embeds: Array.isArray(data.embeds) ? (data.embeds as DiscordEmbed[]) : [],
			selects: components.selects,
			buttons: components.buttons,
			files: parseFiles(body),
			ephemeral: (flags & EPHEMERAL_FLAG) !== 0
		};
	}

	function timeLabel() {
		return new Date().toLocaleTimeString('vi-VN');
	}

	function actorName() {
		return (
			appState.members.find((member) => discordIdFor(member.id) === actorId)?.name ?? `Discord ${actorId}`
		);
	}

	function initials(name: string) {
		return (
			name
				.split(/\s+/)
				.filter(Boolean)
				.slice(0, 2)
				.map((word) => Array.from(word)[0])
				.join('')
				.toLocaleUpperCase('vi') || '?'
		);
	}

	function describeError(cause: unknown) {
		const status = cause instanceof ApiError ? `HTTP ${cause.status}: ` : '';
		return status + (cause instanceof Error ? cause.message : String(cause));
	}

	async function scrollChat() {
		await tick();
		if (chatHost) chatHost.scrollTop = chatHost.scrollHeight;
	}

	function pushSystemMessage(text: string, isError = false) {
		messages = [
			...messages,
			{ id: crypto.randomUUID(), kind: 'system', at: timeLabel(), text, error: isError }
		];
		void scrollChat();
	}

	function clearConversation() {
		messages = [];
	}

	async function submitCommand(event?: SubmitEvent) {
		event?.preventDefault();
		if (simBusy) return;
		const raw = command.trim();
		if (!raw) return;
		const match = raw.match(/^\/([A-Za-z0-9_-]+)/);
		if (!match) {
			pushSystemMessage('Nhập lệnh bắt đầu bằng dấu /, ví dụ /balance.', true);
			return;
		}
		command = '';
		const requestPayload = {
			type: INTERACTION_APPLICATION_COMMAND,
			user: { id: actorId },
			data: { name: match[1] }
		};
		const request = JSON.stringify(requestPayload, null, 2);
		const botId = crypto.randomUUID();
		messages = [
			...messages,
			{
				id: crypto.randomUUID(),
				kind: 'user',
				at: timeLabel(),
				text: raw,
				author: actorName()
			},
			{
				id: botId,
				kind: 'bot',
				at: timeLabel(),
				text: '',
				pending: true
			}
		];
		simBusy = true;
		await scrollChat();
		try {
			const body = await runDiscordReplInteraction(requestPayload);
			const parsed = parseInteractionResponse(body);
			messages = messages.map((message) =>
				message.id === botId
					? {
							...message,
							pending: false,
							content: parsed.content,
							embeds: parsed.embeds,
							selects: parsed.selects,
							buttons: parsed.buttons,
							files: parsed.files,
							ephemeral: parsed.ephemeral,
							request,
							response: JSON.stringify(body, null, 2)
						}
					: message
			);
		} catch (cause) {
			messages = messages.filter((message) => message.id !== botId);
			pushSystemMessage(describeError(cause), true);
		} finally {
			simBusy = false;
			await scrollChat();
		}
	}

	async function sendComponentInteraction(message: SimMessage, data: Record<string, unknown>) {
		if (simBusy) return;
		const requestPayload = { type: INTERACTION_MESSAGE_COMPONENT, user: { id: actorId }, data };
		const request = JSON.stringify(requestPayload, null, 2);
		const previous = { ...message };
		simBusy = true;
		messages = messages.map((entry) => (entry.id === message.id ? { ...entry, pending: true } : entry));
		await scrollChat();
		try {
			const body = await runDiscordReplInteraction(requestPayload);
			const parsed = parseInteractionResponse(body);
			if (parsed.type === RESPONSE_UPDATE_MESSAGE) {
				messages = messages.map((entry) =>
					entry.id === message.id
						? {
								...entry,
								pending: false,
								content: parsed.content,
								embeds: parsed.embeds,
								selects: parsed.selects,
								buttons: parsed.buttons,
								files: parsed.files,
								ephemeral: parsed.ephemeral,
								request,
								response: JSON.stringify(body, null, 2)
							}
						: entry
				);
			} else {
				messages = [
					...messages.map((entry) => (entry.id === message.id ? { ...entry, pending: false } : entry)),
					{
						id: crypto.randomUUID(),
						kind: 'bot',
						at: timeLabel(),
						text: '',
						content: parsed.content,
						embeds: parsed.embeds,
						selects: parsed.selects,
						buttons: parsed.buttons,
						files: parsed.files,
						ephemeral: parsed.ephemeral,
						request,
						response: JSON.stringify(body, null, 2)
					}
				];
			}
		} catch (cause) {
			messages = messages.map((entry) => (entry.id === message.id ? { ...previous, pending: false } : entry));
			pushSystemMessage(describeError(cause), true);
		} finally {
			simBusy = false;
			await scrollChat();
		}
	}

	async function chooseSelect(message: SimMessage, select: SelectMenu, event: Event) {
		const element = event.currentTarget as HTMLSelectElement;
		const value = element.value;
		element.value = '';
		if (!value) return;
		await sendComponentInteraction(message, {
			component_type: COMPONENT_TYPE_STRING_SELECT,
			custom_id: select.customId,
			values: [value]
		});
	}

	async function clickButton(message: SimMessage, button: SimButton) {
		if (!button.customId) return;
		await sendComponentInteraction(message, {
			component_type: COMPONENT_TYPE_BUTTON,
			custom_id: button.customId
		});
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
			const { content, embeds, files } = describeResponse(body);
			addEntry({
				id: crypto.randomUUID(),
				at: timeLabel(),
				ok: true,
				status: 200,
				request,
				response: JSON.stringify(body, null, 2),
				content,
				embeds,
				files
			});
		} catch (cause) {
			const status = cause instanceof ApiError ? cause.status : 0;
			const message = cause instanceof Error ? cause.message : String(cause);
			addEntry({
				id: crypto.randomUUID(),
				at: timeLabel(),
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
				Mô phỏng hội thoại Discord cục bộ hoặc gửi payload JSON trực tiếp tới Worker, bỏ qua lớp xác thực
				webhook. Chỉ dùng khi Giao diện QA đang bật.
			</p>
		</div>
	</div>
	<div class="discord-repl-body">
		<div class="discord-repl-top">
			<label class="discord-repl-field">
				<span>Tài khoản Discord</span>
				<select aria-label="Tài khoản Discord" value={actorId} onchange={changeActor}>
					{#each actorOptions as option}
						<option value={option.value}>{option.label}</option>
					{/each}
				</select>
			</label>
			<div class="segmented-control" role="group" aria-label="Chế độ Discord REPL">
				<button
					type="button"
					class:active={mode === 'simulator'}
					aria-pressed={mode === 'simulator'}
					onclick={() => setMode('simulator')}>Mô phỏng Discord</button
				><button
					type="button"
					class:active={mode === 'json'}
					aria-pressed={mode === 'json'}
					onclick={() => setMode('json')}>Payload JSON</button
				>
			</div>
		</div>

		<div class="discord-repl-sim" hidden={mode !== 'simulator'}>
			<div
				class="discord-sim-chat"
				bind:this={chatHost}
				aria-live="polite"
				aria-label="Hội thoại mô phỏng Discord"
			>
				{#if !messages.length}
					<div class="discord-sim-empty">
						<p>Nhập lệnh như <code>/balance</code> để mô phỏng một lượt tương tác Discord.</p>
						<button type="button" onclick={() => (command = '/balance')}>Dùng /balance</button>
					</div>
				{/if}
				{#each messages as message (message.id)}
					{#if message.kind === 'user'}
						<div class="discord-sim-message user">
							<span class="discord-sim-avatar user" aria-hidden="true">{initials(message.author ?? '')}</span>
							<div class="discord-sim-message-main">
								<header>
									<strong>{message.author}</strong><time>{message.at}</time>
								</header>
								<p>{message.text}</p>
							</div>
						</div>
					{:else if message.kind === 'system'}
						<p
							class="discord-sim-system"
							class:error={message.error}
							role={message.error ? 'alert' : 'status'}
						>
							{message.text}
						</p>
					{:else}
						<div class="discord-sim-message bot">
							<span class="discord-sim-avatar" aria-hidden="true">CTA</span>
							<div class="discord-sim-message-main">
								<header>
									<strong>Chia tiền ăn</strong><small>APP</small><time>{message.at}</time
									>{#if message.ephemeral}<span class="discord-sim-ephemeral">Chỉ bạn thấy</span>{/if}
								</header>
								{#if message.pending}
									<p class="discord-sim-pending"><LoaderCircle class="spin" size={14} /> Đang trả lời…</p>
								{:else}
									{#if message.content}<p class="discord-sim-content">{message.content}</p>{/if}
									{#if message.embeds?.length}
										<DiscordPreview
											message={{ content: '', embeds: message.embeds ?? [] }}
											showAuthor={false}
											attachments={message.files ?? []}
										/>
									{/if}
									{#if message.buttons?.length}
										<div class="discord-sim-buttons">
											{#each message.buttons as button (button.url ?? button.customId ?? button.label)}
												{#if button.url}
													<a
														class="discord-sim-button"
														href={button.url}
														target="_blank"
														rel="noopener noreferrer">{button.label}</a
													>
												{:else}
													<button
														type="button"
														class="discord-sim-button"
														class:primary={button.style === BUTTON_STYLE_PRIMARY}
														disabled={simBusy}
														onclick={() => clickButton(message, button)}>{button.label}</button
													>
												{/if}
											{/each}
										</div>
									{/if}
									{#if message.selects?.length}
										<div class="discord-sim-selects">
											{#each message.selects as select (select.customId)}
												<select
													aria-label={select.placeholder}
													disabled={simBusy}
													onchange={(event) => chooseSelect(message, select, event)}
												>
													<option value="" disabled selected>{select.placeholder}</option>
													{#each select.options as option (option.value)}
														<option value={option.value}>{option.label}</option>
													{/each}
												</select>
											{/each}
										</div>
									{/if}
									{#if message.request && message.response}
										<details class="discord-sim-details">
											<summary>Chi tiết tương tác</summary>
											<pre>{message.response}</pre>
										</details>
									{/if}
								{/if}
							</div>
						</div>
					{/if}
				{/each}
			</div>
			<form class="discord-sim-composer" onsubmit={submitCommand}>
				<input
					aria-label="Lệnh Discord"
					placeholder="Nhập lệnh, ví dụ /balance"
					autocomplete="off"
					bind:value={command}
					disabled={simBusy}
				/>
				<Button type="submit" disabled={simBusy || !command.trim()}>
					{#if simBusy}<LoaderCircle class="spin" size={16} />Đang gửi…{:else}<Send size={16} />Gửi{/if}
				</Button>
			</form>
			<div class="discord-repl-actions">
				<span class="fine-print">
					Lệnh ví dụ:
					<button type="button" class="discord-sim-link" onclick={() => (command = '/balance')}
						>/balance</button
					>
				</span>
				{#if messages.length}
					<Button variant="ghost" onclick={clearConversation}><Trash2 size={15} />Xóa hội thoại</Button>
				{/if}
			</div>
		</div>

		<div class="discord-repl-json" hidden={mode !== 'json'}>
			<div class="discord-repl-controls">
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
								<DiscordPreview
									message={{ content: entry.content, embeds: entry.embeds }}
									attachments={entry.files ?? []}
								/>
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
	</div>
</section>
