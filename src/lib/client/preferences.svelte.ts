export type Theme = 'light' | 'dark' | 'system';

const THEME_KEY = 'lunchroom-theme';
const themeOrder: Theme[] = ['light', 'dark', 'system'];
let systemDarkQuery: MediaQueryList | undefined;
let systemThemeBound = false;

// Test-only controls are visible locally or in an explicitly marked test build.
export const isTestEnv = import.meta.env.DEV || import.meta.env.VITE_APP_ENV === 'test';

export const preferences = $state({ theme: 'system' as Theme, testView: isTestEnv });

function read(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}
function write(key: string, value: string) {
	try {
		localStorage.setItem(key, value);
	} catch {
		/* Preferences are a convenience; private mode simply forgets them. */
	}
}
function isTheme(value: string | null): value is Theme {
	return themeOrder.includes(value as Theme);
}
function applyTheme(theme: Theme) {
	const dark =
		theme === 'system'
			? (systemDarkQuery ??= matchMedia('(prefers-color-scheme: dark)')).matches
			: theme === 'dark';
	document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function initPreferences() {
	const saved = read(THEME_KEY);
	preferences.theme = isTheme(saved) ? saved : 'system';
	applyTheme(preferences.theme);
	preferences.testView = isTestEnv && read('lunchroom-test-view') !== 'prod';
	systemDarkQuery ??= matchMedia('(prefers-color-scheme: dark)');
	if (!systemThemeBound) {
		systemThemeBound = true;
		systemDarkQuery.addEventListener('change', () => {
			if (preferences.theme === 'system') applyTheme('system');
		});
	}
}
export function setTheme(theme: Theme) {
	preferences.theme = theme;
	applyTheme(theme);
	write(THEME_KEY, theme);
}
export function nextTheme(theme: Theme): Theme {
	return themeOrder[(themeOrder.indexOf(theme) + 1) % themeOrder.length];
}
export function setTestView(testView: boolean) {
	preferences.testView = isTestEnv && testView;
	write('lunchroom-test-view', testView ? 'test' : 'prod');
}
