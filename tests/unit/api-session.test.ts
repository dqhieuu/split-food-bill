import { beforeEach, describe, expect, test, vi } from 'vitest';

const getIdToken = vi.fn<() => Promise<string>>();

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
	connectAuthEmulator: vi.fn(),
	getAuth: () => ({ currentUser: { uid: 'discord_100000000000000001', getIdToken } }),
	onAuthStateChanged: (_auth: unknown, next: () => void) => {
		queueMicrotask(next);
		return () => {};
	},
	signInWithCustomToken: vi.fn(),
	signOut: vi.fn(),
	updateProfile: vi.fn()
}));

const authError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

async function signedInApi() {
	vi.resetModules();
	const api = await import('../../src/lib/client/api');
	await api.initializeAuth();
	return api;
}

describe('requests with a stored Firebase session', () => {
	const fetchMock = vi.fn();

	beforeEach(() => {
		getIdToken.mockReset();
		fetchMock.mockReset();
		fetchMock.mockImplementation(async () =>
			Response.json({ mode: 'local', firebase: { apiKey: 'demo', projectId: 'demo' } })
		);
		vi.stubGlobal('fetch', fetchMock);
		vi.stubGlobal('location', { hash: '', pathname: '/', search: '', hostname: '127.0.0.1' });
	});

	test.each(['auth/invalid-refresh-token', 'auth/user-token-expired'])(
		'reports %s as an expired session without calling the Worker',
		async (code) => {
			const api = await signedInApi();
			getIdToken.mockRejectedValue(authError(code));
			fetchMock.mockClear();

			const failure = await api.requestJson('/api/session').catch((cause: unknown) => cause);

			expect(failure).toBeInstanceOf(api.ApiError);
			expect(failure).toMatchObject({
				status: 401,
				message: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'
			});
			expect(fetchMock).not.toHaveBeenCalled();
		}
	);

	test('keeps the session when the token refresh fails because of the network', async () => {
		const api = await signedInApi();
		const offline = authError('auth/network-request-failed');
		getIdToken.mockRejectedValue(offline);

		await expect(api.requestJson('/api/session')).rejects.toBe(offline);
	});
});
