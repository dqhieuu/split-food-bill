import { test, expect, type Locator, type Page } from '@playwright/test';
import { ACHIEVEMENTS } from '../../src/lib/domain/achievement-list';

/** Badges on the profile. The gacha record is stubbed, so nothing is saved for any member. */
const today = '2026-12-23';

async function open(page: Page, { seen }: { seen?: 'all' } = {}) {
	const known = seen === 'all' ? Object.fromEntries(ACHIEVEMENTS.map(({ id }) => [id, 5])) : undefined;
	const state: Record<string, unknown> & { badges?: string[]; badgesSeen?: Record<string, number> } = {
		checkIns: ['2026-12-21', '2026-12-22', today],
		rolls: 0,
		totalRolls: 128,
		cards: {
			'cun-khoc-nhe': { first: today, copies: { plain: 3, foil: 1 } },
			'doge-sut-sui': { first: today, copies: { color: 1 } }
		},
		showcase: [{ cardId: 'cun-khoc-nhe', finish: 'foil' }],
		...(known ? { badgesSeen: known } : {})
	};
	const pins: string[][] = [];
	const announced: Record<string, number>[] = [];
	const reply = (more = {}) => ({ json: { state, today, ...more } });
	// Hung cards make the profile ask the farm for marks; nothing here may reach a real farm.
	await page.route('**/api/groups/*/farm/**', (route) => route.fulfill({ status: 404, json: {} }));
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
		return route.fulfill(reply({ fresh: levels }));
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

		const press = (target: Locator) => (device === 'phone' ? target.tap() : target.click());

		test('old activity is shown one by one without getting in the way, and can be skipped', async ({
			page
		}) => {
			const { announced } = await open(page);
			const news = page.locator('.badge-news');
			await expect(news).toBeVisible({ timeout: 25_000 });
			// In the middle of the room beside the sidebar, which a phone does not have.
			const offCentre = await news.evaluate((element) => {
				const middle = (box: DOMRect) => box.left + box.width / 2;
				const bar = document.querySelector('.topbar')!;
				return middle(element.getBoundingClientRect()) - middle(bar.getBoundingClientRect());
			});
			expect(Math.abs(offCentre)).toBeLessThan(1);
			const names = new Set<string>();
			await expect
				.poll(async () => names.add(await news.locator('strong').innerText({ timeout: 3000 })).size, {
					intervals: [300],
					timeout: 15_000
				})
				.toBeGreaterThan(3);
			// Announced a few at a time, so leaving now would not lose the rest.
			expect(announced.every((levels) => Object.keys(levels).length <= 6)).toBe(true);
			await expect(page.locator('p[role="status"]').filter({ hasText: /huy hiệu mới/ })).toHaveCount(1);

			// Whatever lies under the badge still gets the click, and typing keeps its focus.
			const under = await news.locator('.badge-news-text').evaluate((element) => {
				const box = element.getBoundingClientRect();
				return !!document.elementFromPoint(box.x + 5, box.y + box.height / 2)?.closest('.badge-news');
			});
			expect(under).toBe(false);
			await press(
				page
					.getByRole('link', { name: /Tổng quan|Tổng/ })
					.locator('visible=true')
					.first()
			);
			await expect(page).toHaveURL(/overview/);
			await expect(news).toBeVisible();

			await press(page.getByRole('button', { name: /^Bỏ qua/ }));
			await expect(news).toHaveCount(0);
			await page.waitForTimeout(2500);
			await expect(news).toHaveCount(0);
			const total = new Set(announced.flatMap((levels) => Object.keys(levels))).size;
			expect(total).toBeGreaterThan(60);
			await page.reload();
			await expect(page.locator('.loading-panel')).toHaveCount(0, { timeout: 25_000 });
			await page.waitForTimeout(3500);
			await expect(news).toHaveCount(0);
		});

		test('leaving halfway picks the show up where it stopped', async ({ page }) => {
			const { announced } = await open(page);
			const news = page.locator('.badge-news');
			await expect(news).toBeVisible({ timeout: 25_000 });
			await page.reload();
			await expect(news).toBeVisible({ timeout: 25_000 });
			const ids = announced.flatMap((levels) => Object.keys(levels));
			expect(ids.length).toBeGreaterThan(6);
			expect(new Set(ids).size).toBe(ids.length);
		});

		test('a badge on the wall opens the book at that badge', async ({ page }) => {
			await open(page, { seen: 'all' });
			await page.goto('/profile');
			await expect(board(page).locator('.badge-art')).toHaveCount(5, { timeout: 25_000 });
			const last = board(page).locator('.pinned-badges button').last();
			const name = await last.locator('strong').innerText();
			await press(last);
			const found = page.locator('.badge-book [data-found]');
			await expect(found).toHaveCount(1);
			await expect(found.locator('strong')).toHaveText(name);
			await expect(found).toBeInViewport({ ratio: 0.9 });
			await expect(found.locator('> *')).toBeFocused();
			// Its group is the open tab, scrolled into the row on a phone.
			const tab = (await page.locator('.badge-tabs [aria-pressed="true"]').boundingBox())!;
			expect(tab.x).toBeGreaterThanOrEqual(0);
			expect(tab.x + tab.width).toBeLessThanOrEqual(viewport.width);
		});

		test('the member picks badges in the book and the board shows them', async ({ page }) => {
			const { pins } = await open(page, { seen: 'all' });
			await page.goto('/profile');
			await expect(board(page).locator('.badge-art')).toHaveCount(5, { timeout: 25_000 });
			await press(board(page).getByRole('button', { name: /^Sửa/ }));
			await expect(slots(page)).toHaveCount(5);
			await expect(page.locator('.badge-tabs button')).toHaveCount(16);
			const turnTo = (title: string) => press(page.locator('.badge-tabs button').filter({ hasText: title }));
			await turnTo('Trại chó');
			await expect(page.locator('.badge-book li')).toHaveCount(18);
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
			await turnTo('Theo lịch');
			expect(await item('Ăn Tết').evaluate((element) => element.tagName)).toBe('DIV');
			await press(page.getByRole('button', { name: 'Lưu huy hiệu' }));
			await expect(page.getByRole('dialog')).toHaveCount(0);
			expect(pins).toEqual([['rolls', 'check-ins']]);
			await expect(board(page).locator('.pinned-badges strong')).toHaveText(['Nghiện quay', 'Có mặt!']);
			await expect(board(page).locator('.badge-counter').first()).toHaveText('128');
		});
	});
