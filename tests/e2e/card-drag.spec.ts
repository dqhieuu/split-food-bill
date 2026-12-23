import { test, expect, type Page } from '@playwright/test';

/** Dragging profile cards with a finger. Cards come from a stubbed reply, so no member's collection is touched. */
const DOGS = ['cun-khoc-nhe', 'doge-sut-sui', 'cun-nhin-xuong-doi', 'cun-nup-cua', 'cun-bep-ma'];
const hang = (ids: string[]) => ids.map((cardId) => ({ cardId, finish: 'plain' }));
const today = '2026-12-23';

async function openProfile(page: Page) {
	const state = {
		checkIns: [today],
		rolls: 0,
		totalRolls: 5,
		cards: Object.fromEntries(DOGS.map((id) => [id, { copies: { plain: 1 }, first: today }])),
		showcase: hang(DOGS.slice(0, 4))
	};
	const saved: string[][] = [];
	// Hung cards make the profile ask the farm for marks; nothing here may reach a real farm.
	await page.route('**/api/groups/*/farm/**', (route) => route.fulfill({ status: 404, json: {} }));
	await page.route('**/api/groups/*/gacha', (route) =>
		route.request().method() === 'GET' ? route.fulfill({ json: { state, today } }) : route.fallback()
	);
	await page.route('**/api/groups/*/gacha/showcase', (route) => {
		if (route.request().method() !== 'POST') return route.fallback();
		state.showcase = route.request().postDataJSON().cards;
		saved.push(state.showcase.map(({ cardId }) => cardId));
		return route.fulfill({ json: { state, today } });
	});
	// Answers the badge news too, which would otherwise save to the real record.
	await page.route('**/api/groups/*/gacha/badges-seen', (route) =>
		route.request().method() === 'POST'
			? route.fulfill({ json: { state: { ...state, showcase: [] }, today, fresh: {} } })
			: route.fallback()
	);
	await page.goto('/');
	await page.getByRole('button', { name: 'Đăng nhập bằng Discord', exact: true }).click();
	await page.waitForURL('**/auth/mock**');
	const signedIn = page.waitForResponse('**/api/groups/*/state');
	await page.getByRole('button').first().click();
	await signedIn;
	await expect(page.locator('.account-button')).toBeVisible();
	await expect(page.locator('.loading-panel')).toHaveCount(0, { timeout: 25_000 });
	await page.goto('/profile');
	await expect(page.locator('.hung-cards [data-hook] .gacha-card')).toHaveCount(4, { timeout: 25_000 });
	return saved;
}

async function openEditor(page: Page) {
	const saved = await openProfile(page);
	const hooks = page.locator('.hook-tray .gacha-card');
	await page.getByRole('button', { name: 'Sửa', exact: true }).tap();
	await expect(hooks).toHaveCount(4);
	// The dialog zooms in, so wait until its cards stop moving.
	await page
		.locator('.app-modal')
		.evaluate((dialog) => Promise.all(dialog.getAnimations().map((a) => a.finished)));
	return { saved, hooks };
}

async function finger(page: Page) {
	const client = await page.context().newCDPSession(page);
	const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
		client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
	return {
		down: (x: number, y: number) => send('touchStart', [[x, y]]),
		move: (x: number, y: number) => send('touchMove', [[x, y]]),
		up: () => send('touchEnd', [])
	};
}
async function centre(page: Page, selector: string, index = 0) {
	const box = (await page.locator(selector).nth(index).boundingBox())!;
	return [box.x + box.width / 2, box.y + box.height / 2] as const;
}
/** Holds, wobbling the way a real fingertip does, then drags in steps. */
async function drag(
	page: Page,
	from: readonly [number, number],
	to: readonly [number, number],
	{ wobble = 0, hold = 320 } = {}
) {
	const touch = await finger(page);
	await touch.down(...from);
	for (let step = 1; step <= 4; step++) {
		await page.waitForTimeout(hold / 4);
		if (wobble) await touch.move(from[0] + (step % 2 ? wobble : 0), from[1] + (step % 2 ? 0 : wobble));
	}
	for (let step = 1; step <= 8; step++)
		await touch.move(from[0] + ((to[0] - from[0]) * step) / 8, from[1] + ((to[1] - from[1]) * step) / 8);
	await touch.up();
}

for (const [device, viewport] of [
	['phone', { width: 390, height: 844 }],
	['tablet', { width: 820, height: 1180 }]
] as const) {
	test.describe(`touch on a ${device}`, () => {
		test.use({ viewport, hasTouch: true, isMobile: true });

		for (const [name, options] of [
			['a still finger', {}],
			['a finger that wobbles while holding', { wobble: 3 }],
			['a long hold', { wobble: 2, hold: 900 }]
		] as const)
			test(`board: ${name} swaps two cards`, async ({ page }) => {
				const saved = await openProfile(page);
				await page.locator('.hung-cards').scrollIntoViewIfNeeded();
				await page.locator('.hung-cards li').nth(3).scrollIntoViewIfNeeded();
				await drag(
					page,
					await centre(page, '.hung-cards li', 0),
					await centre(page, '.hung-cards li', 1),
					options
				);
				await expect.poll(() => saved).toEqual([[DOGS[1], DOGS[0], DOGS[2], DOGS[3]]]);
			});

		test('board: a quick swipe over a card still scrolls the page', async ({ page }) => {
			const saved = await openProfile(page);
			const scrolled = () =>
				page.evaluate(() =>
					Math.max(
						...[document.scrollingElement!, ...document.querySelectorAll('*')].map((el) => el.scrollTop)
					)
				);
			const before = await scrolled();
			const [x, y] = await centre(page, '.hung-cards li', 0);
			const touch = await finger(page);
			await touch.down(x, y);
			for (let step = 1; step <= 10; step++) {
				await touch.move(x, y - step * 25);
				await page.waitForTimeout(16);
			}
			await touch.up();
			await expect.poll(scrolled).toBeGreaterThan(before + 80);
			expect(saved).toEqual([]);
		});

		test('board: a wobble the browser does not filter out, as in Safari, keeps the hold', async ({
			page
		}) => {
			const saved = await openProfile(page);
			await page.locator('.hung-cards li').nth(3).scrollIntoViewIfNeeded();
			const from = await centre(page, '.hung-cards li', 0);
			const to = await centre(page, '.hung-cards li', 1);
			await page.evaluate(
				async ([from, to]) => {
					const target = document.elementFromPoint(from[0], from[1])!;
					const fire = (kind: 'start' | 'move' | 'end', x: number, y: number) => {
						const at = { clientX: x, clientY: y, bubbles: true, cancelable: true };
						const touch = new Touch({ identifier: 7, target, clientX: x, clientY: y });
						const touches = kind === 'end' ? [] : [touch];
						const pointer = { start: 'pointerdown', move: 'pointermove', end: 'pointerup' }[kind];
						const buttons = kind === 'end' ? 0 : 1;
						target.dispatchEvent(
							new PointerEvent(pointer, {
								...at,
								pointerId: 7,
								pointerType: 'touch',
								isPrimary: true,
								buttons
							})
						);
						target.dispatchEvent(
							new TouchEvent(`touch${kind}`, {
								...at,
								touches,
								targetTouches: touches,
								changedTouches: [touch]
							})
						);
					};
					const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
					fire('start', from[0], from[1]);
					for (const [x, y] of [
						[1, 0],
						[2, 1],
						[0, 2]
					]) {
						await wait(50);
						fire('move', from[0] + x, from[1] + y);
					}
					await wait(200);
					for (let step = 1; step <= 5; step++)
						fire('move', from[0] + ((to[0] - from[0]) * step) / 5, from[1] + ((to[1] - from[1]) * step) / 5);
					fire('end', to[0], to[1]);
				},
				[from, to]
			);
			await expect.poll(() => saved).toEqual([[DOGS[1], DOGS[0], DOGS[2], DOGS[3]]]);
		});

		test('editor: cards can be dragged onto a hook and off it', async ({ page }) => {
			const { saved, hooks } = await openEditor(page);
			await drag(
				page,
				await centre(page, '.showcase-choices li button'),
				await centre(page, '.hook-tray li', 0),
				{ wobble: 3 }
			);
			await drag(page, await centre(page, '.hook-tray li', 1), await centre(page, '.showcase-choices'), {
				wobble: 3
			});
			await expect(hooks).toHaveCount(3);
			await page.getByRole('button', { name: 'Lưu thẻ treo' }).tap();
			await expect.poll(() => saved).toEqual([[DOGS[4], DOGS[2], DOGS[3]]]);
		});

		test('editor: a quick tap takes a card down and hangs another', async ({ page }) => {
			const { saved, hooks } = await openEditor(page);
			await page.locator('.hook-tray li button').first().tap();
			await expect(hooks).toHaveCount(3);
			await page.locator('.showcase-choices li button').last().tap();
			await expect(hooks).toHaveCount(4);
			await page.getByRole('button', { name: 'Lưu thẻ treo' }).tap();
			await expect.poll(() => saved).toEqual([[DOGS[4], DOGS[1], DOGS[2], DOGS[3]]]);
		});
	});
}

for (const hasTouch of [false, true])
	test.describe(`mouse on a computer ${hasTouch ? 'with' : 'without'} a touch screen`, () => {
		test.use({ hasTouch });
		test('dragging on the board works at once', async ({ page }) => {
			const saved = await openProfile(page);
			const from = await centre(page, '.hung-cards li', 0);
			const to = await centre(page, '.hung-cards li', 1);
			await page.mouse.move(...from);
			await page.mouse.down();
			await page.mouse.move(...to, { steps: 8 });
			await page.mouse.up();
			await expect.poll(() => saved).toEqual([[DOGS[1], DOGS[0], DOGS[2], DOGS[3]]]);
		});
	});
