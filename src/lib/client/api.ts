import { initializeApp, getApps } from 'firebase/app';
import { goto } from '$app/navigation';
import {
	connectAuthEmulator,
	getAuth,
	onAuthStateChanged,
	signInWithCustomToken,
	signOut,
	updateProfile,
	type Auth
} from 'firebase/auth';
import type { AppState, Group, GroupDeltaChanges, Session, SettlementFlowUpdate } from '$lib/domain/types';
import { ApiError } from './api-error';

export { ApiError } from './api-error';
export const apiBase = () =>
	import.meta.env.VITE_WORKER_API_URL || (import.meta.env.DEV ? 'http://127.0.0.1:8787' : '');
let auth: Auth | undefined;

type AuthConfig = {
	mode: string;
	firebase: { apiKey: string; projectId: string; authDomain?: string };
	authEmulatorUrl?: string;
};

const CONFIG_CACHE_PREFIX = 'split-food-bill:auth-config:';

function readCachedConfig(base: string): AuthConfig | null {
	try {
		const raw = localStorage.getItem(`${CONFIG_CACHE_PREFIX}${base}`);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<AuthConfig>;
		if (
			parsed.mode === 'production' &&
			typeof parsed.firebase?.apiKey === 'string' &&
			typeof parsed.firebase?.projectId === 'string'
		)
			return parsed as AuthConfig;
	} catch {
		// Ignore corrupted or blocked storage
	}
	return null;
}

function writeCachedConfig(base: string, config: AuthConfig) {
	try {
		if (config.mode === 'production' && config.firebase?.apiKey && config.firebase?.projectId)
			localStorage.setItem(`${CONFIG_CACHE_PREFIX}${base}`, JSON.stringify(config));
		else localStorage.removeItem(`${CONFIG_CACHE_PREFIX}${base}`);
	} catch {
		// Ignore blocked storage
	}
}

// Firebase keeps the stored user after an invalid refresh token, so the app has to end that session itself.
const EXPIRED_SESSION_CODES = ['auth/invalid-refresh-token', 'auth/user-token-expired'];

async function currentToken(): Promise<string | undefined> {
	try {
		return await auth?.currentUser?.getIdToken();
	} catch (cause) {
		if (EXPIRED_SESSION_CODES.includes((cause as { code?: string }).code ?? ''))
			throw new ApiError('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.', 401);
		throw cause;
	}
}

async function request(path: string, options: RequestInit = {}, authenticated = true) {
	const base = apiBase();
	if (!base) throw new Error('Chưa cấu hình địa chỉ Cloudflare Worker.');
	const token = authenticated ? await currentToken() : undefined;
	const hasStringBody = typeof options.body === 'string';
	const response = await fetch(`${base}${path}`, {
		...options,
		headers: {
			...(hasStringBody ? { 'content-type': 'application/json' } : {}),
			...(token ? { authorization: `Bearer ${token}` } : {}),
			...options.headers
		}
	});
	if (!response.ok) {
		const data = await response.json().catch(() => ({}));
		throw new ApiError(data.message || 'Không xử lý được yêu cầu.', response.status);
	}
	return response;
}
export async function requestJson(path: string, options: RequestInit = {}, authenticated = true) {
	return (await request(path, options, authenticated)).json();
}
export async function initializeAuth() {
	const base = apiBase();
	const authCode = new URLSearchParams(location.hash.slice(1)).get('auth_code');
	if (authCode) history.replaceState(history.state, '', location.pathname + location.search);
	const cached = readCachedConfig(base);
	const fetchAndStoreConfig = async () => {
		const fresh = (await requestJson('/config', {}, false)) as AuthConfig;
		writeCachedConfig(base, fresh);
		return fresh;
	};
	const config = cached ?? (await fetchAndStoreConfig());
	if (cached) void fetchAndStoreConfig().catch(() => {});
	const app = getApps()[0] || initializeApp(config.firebase);
	if (!auth) {
		auth = getAuth(app);
		if (config.mode === 'local' && config.authEmulatorUrl) {
			if (!['127.0.0.1', 'localhost'].includes(location.hostname))
				throw new Error('Chế độ thử nghiệm chỉ dùng trên máy cục bộ.');
			connectAuthEmulator(auth, config.authEmulatorUrl, { disableWarnings: true });
		}
		await new Promise<void>((resolve) => {
			const unsubscribe = onAuthStateChanged(auth!, () => {
				unsubscribe();
				resolve();
			});
		});
	}
	if (authCode) {
		const verifier = sessionStorage.getItem('discord-login-verifier');
		if (!verifier) throw new Error('Không tìm thấy phiên đăng nhập trên trình duyệt này.');
		const response = await requestJson(
			'/auth/exchange',
			{ method: 'POST', body: JSON.stringify({ code: authCode, verifier }) },
			false
		);
		sessionStorage.removeItem('discord-login-verifier');
		await signInWithCustomToken(auth, response.token);
		const returnTo = sessionStorage.getItem('discord-login-return');
		sessionStorage.removeItem('discord-login-return');
		if (returnTo?.startsWith('/') && new URL(returnTo, location.origin).origin === location.origin)
			await goto(returnTo, { replace: true });
	}
	if (auth.currentUser && !/^discord_\d{17,20}$/.test(auth.currentUser.uid)) await signOut(auth);
	return { signedIn: !!auth.currentUser, local: config.mode === 'local', uid: auth.currentUser?.uid };
}
export async function beginDiscordLogin() {
	sessionStorage.setItem('discord-login-return', location.pathname + location.search);
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	const encode = (bytes: Uint8Array) =>
		btoa(String.fromCharCode(...bytes))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '');
	const verifier = encode(bytes);
	sessionStorage.setItem('discord-login-verifier', verifier);
	const challenge = encode(
		new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
	);
	location.assign(
		`${apiBase()}/auth/discord?challenge=${challenge}&origin=${encodeURIComponent(location.origin)}`
	);
}
export async function logout() {
	if (auth) await signOut(auth);
}
export async function getSession(): Promise<Session> {
	const session = await requestJson('/api/session');
	const user = auth?.currentUser;
	const nextName = session.user.name;
	const nextPhoto = session.user.avatarUrl || null;
	if (user && (user.displayName !== nextName || (user.photoURL || null) !== nextPhoto))
		void updateProfile(user, { displayName: nextName, photoURL: nextPhoto }).catch(() => {});
	return session;
}
export async function selectGroup(id: string) {
	return requestJson(`/api/groups/${id}/select`, { method: 'POST', body: '{}' });
}
export async function saveDiscordNotificationPreference(
	enabled: boolean
): Promise<{ preferences: { discordBillNotifications: boolean } }> {
	return requestJson('/api/preferences', {
		method: 'POST',
		body: JSON.stringify({ discordBillNotifications: enabled })
	});
}
export async function saveSettlementFlowPreference(groupId: string, change: SettlementFlowUpdate) {
	await requestJson('/api/preferences', {
		method: 'POST',
		keepalive: true,
		body: JSON.stringify({ settlementFlow: { groupId, ...change } })
	});
}
export async function saveNotificationCursor(groupId: string, cursor: string | null) {
	await requestJson('/api/preferences', {
		method: 'POST',
		keepalive: true,
		body: JSON.stringify({ notifications: { groupId, cursor } })
	});
}
export type GroupState = { state: AppState; actor: string; group: Group };
export type GroupStateDelta = {
	delta: true;
	fromVersion: number;
	group: Group;
	actor: string;
	changes: GroupDeltaChanges;
};
export type GroupStateReply = GroupState | GroupStateDelta | { unchanged: true; actor: string; group: Group };
export async function fetchState(groupId: string): Promise<GroupState>;
export async function fetchState(groupId: string, since: number | undefined): Promise<GroupStateReply>;
export async function fetchState(groupId: string, since?: number) {
	return requestJson(`/api/groups/${groupId}/state${since === undefined ? '' : `?since=${since}&delta=1`}`);
}
export async function sendCommand(
	groupId: string,
	command: string,
	data: unknown
): Promise<{ state: AppState; group?: Group; result: { reference?: string } }> {
	return requestJson(`/api/groups/${groupId}/commands/${command}`, {
		method: 'POST',
		body: JSON.stringify(data)
	});
}
/** Local-only QA helper: sends a Discord interaction payload without the webhook signature layer. */
export async function runDiscordReplInteraction(payload: unknown): Promise<unknown> {
	return requestJson('/api/discord/repl', {
		method: 'POST',
		body: JSON.stringify(payload)
	});
}
export async function uploadBillImage(groupId: string, image: Blob): Promise<string> {
	const { imageId } = await requestJson(`/api/groups/${groupId}/images`, {
		method: 'POST',
		headers: { 'content-type': image.type },
		body: image
	});
	return imageId;
}
export type AiSettings = {
	endpoint: string;
	model: string;
	reasoningEffort?: import('$lib/domain/ai').ReasoningEffort;
	hasApiKey: boolean;
};
export async function fetchAiSettings(groupId: string): Promise<AiSettings> {
	return requestJson(`/api/groups/${groupId}/ai-settings`);
}
export async function scanBillImage(
	groupId: string,
	imageId: string
): Promise<import('$lib/domain/ai').BillScan> {
	return requestJson(`/api/groups/${groupId}/ai/scan`, {
		method: 'POST',
		body: JSON.stringify({ imageId })
	});
}
/** Images sit behind the API's bearer auth, so they are fetched as blobs rather than linked directly. */
export async function fetchBillImage(groupId: string, imageId: string): Promise<Blob> {
	return (await request(`/api/groups/${groupId}/images/${encodeURIComponent(imageId)}`)).blob();
}
