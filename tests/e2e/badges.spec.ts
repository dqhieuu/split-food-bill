import { test, expect, type Locator, type Page } from '@playwright/test';

/** Badges on the profile. The gacha record is stubbed, so nothing is saved for any member. */
const today = '2026-12-23';

async function open(page: Page, { seen }: { seen?: 'all' } = {}) {
	const state: Record<string, unknown> & { badges?: string[]; badgesSeen?: Record<string, number> } = {
		checkIns: ['2026-12-21', '2026-12-22', today],
		rolls: 0,
		totalRolls: 128,
		cards: {
			'cun-khoc-nhe': { first: today, copies: { plain: 3, foil: 1 } },
			'doge-sut-sui': { first: today, copies: { color: 1 } }
		},
		showcase: [{ cardId: 'cun-khoc-nhe', finish: 'foil' }]
	};
	const pins: string[][] = [];
	const announced: Record<string, number>[] = [];
	const reply = (more = {}) => ({ json: { state, today, ...more } });
	await page.route('**/api/groups/*/gacha', (route) =>
		route.request().method() === 'GET' ? route.fulfill(reply()) : route.fallback()
	);
	await page.route('**/api/groups/*/gacha/badges', (route) => {
		if (route.request().method() !== 'POST') return route.fallback();
		state.badges = route.request().postDataJSON().badges;
		pins.push(state.badges!);
		return route.fulfill(reply());
	});
	await page.route('**/api/groups/*/gacha/badges-seen', (route) => {
		if (route.request().method() !== 'POST') return route.fallback();
		const { levels } = route.request().postDataJSON();
		state.badgesSeen = { ...state.badgesSeen, ...levels };
		announced.push(levels);
		return route.fulfill(reply({ fresh: seen === 'all' ? {} : levels }));
	});
	await page.goto('/');
	await page.getByRole('button', { name: 'Đăng nhập bằng Discord', exact: true }).click();
	await page.waitForURL('**/auth/mock**');
	const signedIn = page.waitForResponse('**/api/groups/*/state');
	await page.getByRole('button').first().click();
	await signedIn;
	await expect(page.locator('.loading-panel')).toHaveCount(0, { timeout: 25_000 });
	return { pins, announced };
}
const board = (page: Page) => page.locator('.badge-board');
const slots = (page: Page) => page.locator('.badge-tray .badge-art');

for (const [device, viewport] of [
	['computer', { width: 1280, height: 900 }],
	['phone', { width: 390, height: 844 }]
] as const)
	test.describe(`badges on a ${device}`, () => {
		test.use({ viewport, hasTouch: device === 'phone', isMobile: device === 'phone' });

		test('old activity pops up badge by badge, once, and the rest in one note', async ({ page }) => {
			const { announced } = await open(page);
			const news = page.locator('.badge-news');
			const titles: string[] = [];
			await expect(news).toBeVisible({ timeout: 25_000 });
			for (let i = 0; i < 5; i++) {
				titles.push(await news.locator('small').innerText());
				await page.getByRole('button', { name: 'Đóng thông báo' }).click();
				if (i < 4) await expect(news).toBeVisible();
			}
			expect(titles.slice(0, 4).join()).toMatch(/^(Nhận huy hiệu (Kim cương|Bạch kim|Vàng),?){4}$/);
			expect(titles[4]).toMatch(/^Và \d+ huy hiệu khác$/);
			await expect(news).toHaveCount(0);
			await page.waitForTimeout(1500);
			expect(announced).toHaveLength(1);
			expect(announced[0]).toMatchObject({ rolls: 3, 'check-ins': 1 });
			await page.reload();
			await expect(page.locator('.loading-panel')).toHaveCount(0, { timeout: 25_000 });
			await page.waitForTimeout(4000);
			await expect(news).toHaveCount(0);
			expect(announced).toHaveLength(1);
		});

		const press = (target: Locator) => (device === 'phone' ? target.tap() : target.click());

		test('the member picks badges in the book and the board shows them', async ({ page }) => {
			const { pins } = await open(page, { seen: 'all' });
			await page.goto('/profile');
			await expect(board(page).locator('.badge-art')).toHaveCount(5, { timeout: 25_000 });
			await press(board(page).getByRole('button', { name: /^Sửa/ }));
			await expect(slots(page)).toHaveCount(5);
			await expect(page.locator('.badge-book li')).toHaveCount(100);
			for (let left = 4; left >= 0; left--) {
				await press(page.locator('.badge-tray button:not([aria-disabled="true"])').first());
				await expect(slots(page)).toHaveCount(left);
			}
			const item = (name: string) =>
				page.locator('.badge-book li > *').filter({ has: page.getByText(name, { exact: true }) });
			await press(item('Nghiện quay'));
			await press(item('Có mặt!'));
			await expect(slots(page)).toHaveCount(2);
			await expect(item('Có mặt!')).toHaveAttribute('aria-pressed', 'true');
			// Locked badges are only information.
			expect(await item('Ăn Tết').evaluate((element) => element.tagName)).toBe('DIV');
			await press(page.getByRole('button', { name: 'Lưu huy hiệu' }));
			await expect(page.getByRole('dialog')).toHaveCount(0);
			expect(pins).toEqual([['rolls', 'check-ins']]);
			await expect(board(page).locator('.pinned-badges strong')).toHaveText(['Nghiện quay', 'Có mặt!']);
			await expect(board(page).locator('.badge-counter').first()).toHaveText('128');
		});
	});
