import { test, expect, type Locator, type Page } from '@playwright/test';
import type { HungCard } from '../../src/lib/domain/check-in';
import type { CardKey } from '../../src/lib/domain/farm/types';
import { AN, BINH, CARDS, CHI, farmServer, type FarmServer } from './farm-server';

test.use({ serviceWorkers: 'block' });

const [STOLEN, BROKEN, KEPT, GONE] = ['quoc-vuong-cun', 'cun-mu-ech', 'cun-khoc-nhe', 'doge-sut-sui'].map(
	(id) => `${id}:plain` as CardKey
);
const nameOf = (key: CardKey) => CARDS.find((card) => card.id === key.split(':')[0])!.name;
const MARKS = '**/api/groups/local/farm/marks';

let server: FarmServer;
let problems: string[];
let expected: RegExp | null;
let asked: string[];

test.beforeEach(({ page }) => {
	server = farmServer();
	problems = [];
	expected = null;
	asked = [];
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') problems.push(message.text());
	});
	page.on('request', (request) => {
		if (/\/farm\//.test(new URL(request.url()).pathname)) asked.push(new URL(request.url()).pathname);
	});
	member(AN, [STOLEN, BROKEN, KEPT, GONE]);
	member(BINH, [KEPT, STOLEN]);
	member(CHI, []);
});
test.afterEach(() => {
	expect(server.strays).toEqual([]);
	expect(problems.filter((text) => !expected?.test(text))).toEqual([]);
});

function member(uid: string, hung: CardKey[]) {
	server.settle(uid, Object.fromEntries([STOLEN, BROKEN, KEPT, GONE].map((key) => [key, 1])), {
		cards: { [STOLEN]: { stolen: 1 }, [BROKEN]: { broken: 1 }, [GONE]: { given: 1 } }
	} as never);
	server.gacha(uid).showcase = hung.map((key) => {
		const [cardId, finish] = key.split(':');
		return { cardId, finish } as HungCard;
	});
}
const hook = (page: Page, key: CardKey) =>
	page.locator('.hung-cards li').filter({ has: page.locator(`img[src="/gacha/${key.split(':')[0]}.webp"]`) });
const mark = (scope: Page | Locator) => scope.locator('.lost-mark');
const press = (page: Page, target: Locator) =>
	page.viewportSize()!.width < 1000 ? target.tap() : target.click();

for (const width of [390, 1440])
	test.describe(`marks on hung dogs at ${width} px`, () => {
		test.use({ viewport: { width, height: 900 }, hasTouch: width < 1000, isMobile: width < 1000 });

		test('a stolen dog is stamped, a broken one cracks, and one question serves everybody', async ({
			page
		}) => {
			await server.install(page, '/profile');
			await expect(mark(hook(page, STOLEN))).toHaveText('Đã mất');
			await expect(mark(hook(page, BROKEN)).locator('svg')).toBeVisible();
			await expect(mark(hook(page, BROKEN))).not.toContainText('Đã mất');
			await expect(mark(hook(page, GONE))).toHaveText('Đã rời trại');
			await expect(mark(hook(page, KEPT))).toHaveCount(0);
			await expect(hook(page, STOLEN)).toContainText('đã bị trộm');
			await expect(hook(page, BROKEN)).toContainText('đã vỡ');
			// The first hung dog poses on the badge, mark included.
			await expect(mark(page.locator('.member-badge'))).toHaveText('Đã mất');

			const picker = page.getByLabel('Xem trang của');
			await picker.selectOption(BINH);
			await expect(page.locator('#badge-name')).toHaveText('Bình');
			await expect(mark(hook(page, STOLEN))).toHaveText('Đã mất');
			await expect(mark(page)).toHaveCount(1);
			await picker.selectOption(CHI);
			await expect(page.locator('#badge-name')).toHaveText('Chi');
			await expect(page.locator('.dog-board')).toContainText('Chi chưa treo chú chó nào');
			await expect(mark(page)).toHaveCount(0);
			// Only the question itself: neither the code nor the drawings of the farm.
			expect(asked).toEqual(['/api/groups/local/farm/marks']);
		});

		test('the owner takes a lost dog down like any other', async ({ page }) => {
			await server.install(page, '/profile');
			await expect(mark(hook(page, STOLEN))).toBeVisible();
			await press(page, page.getByRole('button', { name: 'Sửa', exact: true }));
			const hung = page.locator('.hook-tray').getByRole('button', { name: `Gỡ ${nameOf(STOLEN)}` });
			await expect(mark(hung)).toHaveText('Đã mất');
			await press(page, hung);
			await press(page, page.getByRole('button', { name: 'Lưu thẻ treo' }));
			await expect(page.getByRole('dialog')).toHaveCount(0);
			await expect(hook(page, STOLEN)).toHaveCount(0);
			await expect(mark(hook(page, BROKEN))).toBeVisible();
			await expect(mark(page.locator('.member-badge')).locator('svg')).toBeVisible();
			expect(server.gacha().showcase).toHaveLength(3);
		});

		test('the profile does not wait for the marks and does not move when they arrive', async ({ page }) => {
			await server.install(page, '/overview');
			let answer = () => {};
			let hungWhenAsked = -1;
			await page.route(MARKS, async (route) => {
				hungWhenAsked = await page.locator('.hung-cards .gacha-card').count();
				await new Promise<void>((resolve) => (answer = resolve));
				await route.fallback();
			});
			await page.goto('/profile');
			await expect.poll(() => hungWhenAsked, { timeout: 25_000 }).toBe(4);
			await expect(page.locator('.pull-board')).toBeVisible();
			await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
			const places = () =>
				page
					.locator('.profile-stage :is(section, li, h2, .gacha-card, .badge-cover img)')
					.evaluateAll((all) =>
						all.map((element) => {
							const { x, y, width, height } = element.getBoundingClientRect();
							return [x, y, width, height].map(Math.round).join(' ');
						})
					);
			// The cards swing once when they appear.
			await page.waitForTimeout(1200);
			const before = await places();
			answer();
			await expect(mark(hook(page, STOLEN))).toBeVisible();
			expect(await places()).toEqual(before);
		});

		test('a server without a farm, or no server at all, is no trouble', async ({ page }) => {
			expected = /404|Failed to load resource/;
			server.missing = true;
			await server.install(page, '/profile');
			await expect(page.locator('.hung-cards .gacha-card')).toHaveCount(4);
			await expect.poll(() => asked.length).toBe(1);
			await page.waitForTimeout(500);
			await expect(mark(page)).toHaveCount(0);
			await expect(page.getByRole('alert')).toHaveCount(0);

			await page.route(MARKS, (route) => route.abort('internetdisconnected'));
			await page.goto('/profile');
			await expect(page.locator('.hung-cards .gacha-card')).toHaveCount(4, { timeout: 25_000 });
			await expect.poll(() => asked.length).toBe(2);
			await page.waitForTimeout(500);
			await expect(mark(page)).toHaveCount(0);
			await expect(page.getByRole('alert')).toHaveCount(0);
		});
	});

test('nobody asks when nothing hangs', async ({ page }) => {
	member(AN, []);
	await server.install(page, '/profile');
	await expect(page.locator('.dog-board')).toContainText('Bạn chưa treo chú chó nào');
	await page.waitForTimeout(500);
	expect(asked).toEqual([]);
});

const DOGS = [KEPT, GONE, 'cun-nhin-xuong-doi:plain', 'cun-nup-cua:plain', BROKEN, STOLEN] as CardKey[];
const PLUS = [1, 2, 4, 8, 16, 32];
for (const motion of ['reduce', 'no-preference'] as const)
	test(`the fire around a dog grows with every doubling, motion ${motion}`, async ({ page }) => {
		server.settle(AN, Object.fromEntries(DOGS.map((key) => [key, 1])), {
			level: 30,
			dogs: DOGS,
			plus: Object.fromEntries(DOGS.map((key, index) => [key, PLUS[index]]))
		});
		await page.emulateMedia({ reducedMotion: motion });
		await server.install(page);
		const scene = page.locator('.farm-stage .farm-scene');
		await expect(scene.locator('.farm-dog')).toHaveCount(6, { timeout: 25_000 });
		const dog = (plus: number) =>
			scene.locator('.farm-dog').filter({ has: page.getByText(`+${plus}`, { exact: true }) });
		await expect(dog(1).locator('.fire')).toHaveCount(0);
		const widths: number[] = [];
		for (const plus of PLUS.slice(1)) {
			const ring = dog(plus).locator('.fire-ring');
			await expect(ring).toBeVisible();
			// Dogs at the back are drawn smaller, so the ring is compared with its dog.
			widths.push(
				await ring.evaluate(
					(element: HTMLElement) =>
						+getComputedStyle(element).filter.match(/drop-shadow\(.*?\) ([\d.]+)px/)![1] / element.offsetWidth
				)
			);
		}
		expect(widths.toSorted((a, b) => a - b)).toEqual(widths);
		expect(new Set(widths).size).toBe(widths.length);
		const animated = await scene.evaluate((element) =>
			element
				.getAnimations({ subtree: true })
				.flatMap((animation) =>
					(animation.effect as KeyframeEffect).target!.closest('.fire')
						? (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame))
						: []
				)
		);
		if (motion === 'reduce') expect(animated).toEqual([]);
		else
			expect(
				new Set(
					animated.filter((name) => !['offset', 'computedOffset', 'easing', 'composite'].includes(name))
				)
			).toEqual(new Set(['transform', 'opacity']));
	});
