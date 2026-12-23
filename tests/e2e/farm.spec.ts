import { test, expect, type Locator, type Page } from '@playwright/test';
import type { CardKey, FarmState, LogEntry, SmashOutcome } from '../../src/lib/domain/farm/types';
import {
	AN,
	BINH,
	CARDS,
	CHI,
	ITEMS,
	LEVELS,
	START,
	TODAY,
	farmServer,
	smashOdds,
	type Cards,
	type FarmServer
} from './farm-server';

/** The dog farm, served from memory by the Worker's own rules. Every name is made up. */
// The sign-in helpers below never show the local group, but a trace would still hold whatever went wrong.
test.use({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });

const HOUR = 3_600_000;
const plain = (id: string) => `${id}:plain` as CardKey;
const nameOf = (key: CardKey) => CARDS.find((card) => card.id === key.split(':')[0])!.name;
const C = ['cun-khoc-nhe', 'doge-sut-sui', 'cun-nhin-xuong-doi', 'cun-nup-cua', 'cun-bep-ma'].map(plain);
const U = ['cun-tien-buom', 'cun-mu-ech'].map(plain);
const UR = plain('quoc-vuong-cun');
const FOOD = plain('xuong-ong');
const owned = (keys: CardKey[], copies = 1): Cards => Object.fromEntries(keys.map((key) => [key, copies]));

let server: FarmServer;
let problems: string[] = [];
/** A test that loses a reply or has no farm API expects the browser to say so. */
let expected: RegExp | null = null;

test.beforeEach(({ page }) => {
	server = farmServer();
	problems = [];
	expected = null;
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') problems.push(message.text());
	});
});
test.afterEach(() => {
	expect(server.strays).toEqual([]);
	expect(problems.filter((text) => !expected?.test(text))).toEqual([]);
});

const panel = (page: Page) => page.getByRole('region', { name: 'Khu trại', exact: true });
const room = (page: Page) => page.locator('#farm-room');
const notice = (page: Page) => page.locator('.farm-notice');
const wallet = (page: Page) => page.locator('.farm-wallet');
async function hasBones(page: Page, bones: number) {
	// Scenes and books cover the wallet of the island.
	if (!(await wallet(page).count())) await home(page);
	await expect(wallet(page)).toHaveAttribute(
		'aria-label',
		new RegExp(`^Bạn có ${bones.toLocaleString('vi-VN').replaceAll('.', '\\.')} xương`)
	);
}
/** A phone's sidebar swipe swallows mouse clicks, so fingers tap. */
const press = (page: Page, target: Locator) =>
	page.viewportSize()!.width < 1000 ? target.tap() : target.click();
const button = (scope: Page | Locator, name: string | RegExp) =>
	scope.getByRole('button', { name, exact: typeof name === 'string' });

async function open(page: Page, motion: 'reduce' | 'no-preference' = 'reduce') {
	await page.emulateMedia({ reducedMotion: motion });
	await server.install(page);
	await expect(panel(page).locator('h2').first()).toBeVisible({ timeout: 25_000 });
}
/** Back on the island, whatever room is open. */
async function home(page: Page) {
	if (await room(page).count()) await press(page, button(room(page), /^Đóng /));
	await expect(room(page)).toHaveCount(0);
}
const door = (page: Page, tab: string) =>
	panel(page)
		.locator('[data-open]:visible', { hasText: new RegExp(`^\\s*${tab}`) })
		.first();
async function enter(page: Page, tab: string) {
	await home(page);
	await press(page, door(page, tab));
	await expect(room(page)).toBeVisible();
}
/** A farm far enough for every room, with spare cards to play with. */
function standard(state: Partial<FarmState> = {}, cards: Cards = {}) {
	server.settle(
		AN,
		{ ...owned(C, 11), ...owned(U, 3), [FOOD]: 4, ...cards },
		{
			level: 20,
			bones: 1_500_000,
			dogs: C.slice(0, 3),
			shop: { date: TODAY, items: ['banana', 'sausage', 'feed'], bought: [false, false, false] },
			...state
		}
	);
}
function neighbour(uid: string, cards: Cards, state: Partial<FarmState> = {}) {
	const dogs = Object.keys(cards) as CardKey[];
	server.settle(uid, cards, {
		level: 20,
		bones: 500_000,
		dogs: dogs.slice(0, 4),
		// Already stocked, so that scripted draws are not spent on the shop.
		shop: { date: TODAY, items: [], bought: [] },
		...state
	});
}

test('first visit: the hut is given, dogs move in, bones are collected and the farm grows', async ({
	page
}) => {
	server.cards(AN, owned(U));
	await open(page);
	await expect(panel(page)).toContainText('Tặng bạn một cái chòi rách');
	expect(server.farm()).toBeUndefined();
	await press(page, button(page, 'Nhận chòi'));
	await expect(notice(page)).toContainText('Chòi là của bạn');
	expect(server.farm().dogs.toSorted()).toEqual(U.toSorted());
	for (const key of U) await expect(button(panel(page), new RegExp(`^${nameOf(key)}`))).toBeVisible();

	// A day later.
	server.now += 24 * HOUR;
	await page.reload();
	const collect = button(panel(page), /^Thu /);
	await expect(collect).toBeEnabled({ timeout: 25_000 });
	await press(page, collect);
	await expect(collect).toBeDisabled();
	expect(server.farm().bones).toBeGreaterThanOrEqual(LEVELS[1].price);
	await hasBones(page, server.farm().bones);

	await expect(page.locator('.farm-prop[data-prop="2"]')).toHaveCount(0);
	await press(page, button(panel(page), /^Nâng cấp/));
	await expect(notice(page)).toContainText(`Trại lên cấp 2, có thêm ${LEVELS[1].prop}`);
	await expect(page.locator('.farm-prop[data-prop="2"]')).toHaveCount(1);
	await expect(panel(page).locator('.farm-title')).toContainText('Cấp 2');
});

test('the member arranges the team by hand and is asked before a valuable dog goes out', async ({ page }) => {
	standard({ autoFill: true }, { [UR]: 1 });
	await open(page);
	const ask = panel(page).locator('.farm-banner', { hasText: `Thả ${nameOf(UR)} ra trại chứ?` });
	await expect(ask).toBeVisible();
	await press(page, button(ask, 'Giữ trong nhà'));
	await expect(ask).toHaveCount(0);
	expect(server.farm().home).toContain(UR);

	await enter(page, 'Đàn chó');
	const sheet = page.getByRole('dialog');
	const show = async (key: CardKey) => {
		await press(page, button(room(page), new RegExp(nameOf(key))).first());
		await expect(sheet).toBeVisible();
	};
	const close = async () => {
		await page.keyboard.press('Escape');
		await expect(sheet).toHaveCount(0);
	};

	const auto = room(page).getByRole('switch', { name: 'Tự xếp' });
	await expect(auto).toBeChecked();
	await press(page, auto);
	await expect(auto).not.toBeChecked();
	expect(server.farm().autoFill).toBe(false);

	await show(U[0]);
	await press(page, button(sheet, 'Ghim ngoài trại'));
	await expect.poll(() => server.farm().pinned).toEqual([U[0]]);
	await press(page, button(sheet, 'Giữ trong nhà'));
	await expect.poll(() => server.farm().home).toContain(U[0]);
	expect(server.farm().pinned).toEqual([]);
	await press(page, button(sheet, /^Canh cổng/));
	await expect.poll(() => server.farm().guards).toEqual([U[0]]);
	await close();

	await show(UR);
	await press(page, button(sheet, /^Thả ra/));
	const sure = page.getByRole('dialog', { name: 'Thả ra ngoài thật chứ?' });
	await press(page, button(sure, 'Để trong nhà'));
	await expect(sure).toHaveCount(0);
	expect(server.farm().dogs).not.toContain(UR);
	await press(page, button(sheet, /^Thả ra/));
	await press(page, button(sure, 'Thả ra'));
	await expect.poll(() => server.farm().dogs).toContain(UR);
});

test('what happened while away is told, marked unread in the diary and can be avenged', async ({ page }) => {
	const away = START - 8 * HOUR;
	standard({ seenAt: away, settledAt: away });
	neighbour(BINH, owned(C.slice(0, 3)));
	// No event on the way, and the dog comes along.
	server.script(0, 0);
	await server.act(BINH, 'raid', { uid: AN, key: C[0], tools: [], revenge: false }, START - HOUR);
	await open(page);

	const report = page.getByRole('region', { name: 'Trong lúc bạn đi vắng' });
	await expect(report).toContainText('Bình');
	await expect(report).toContainText(nameOf(C[0]));
	await expect(button(report, 'Trả thù')).toBeVisible();
	await expect(panel(page).locator('.farm-effects')).toContainText('Được bảo vệ');

	const diary = door(page, 'Nhật ký');
	await expect(diary).toHaveAccessibleName(/có tin mới/);
	await expect(diary.locator('.farm-dot')).toBeVisible();
	await enter(page, 'Nhật ký');
	await press(page, button(room(page), /^Trộm cắp/));
	const line = room(page)
		.locator('.diary-day li', { hasText: nameOf(C[0]) })
		.first();
	await expect(line).toContainText('Bình');
	// The street's loudspeaker carries the theft too, so it stays new until that tab is read.
	await press(page, button(room(page), /^Loa phường/));
	await expect(room(page).locator('.diary-day li').first()).toContainText('Bình');
	await press(page, button(room(page), /^Trại của tôi/));
	await home(page);
	await expect(diary).not.toHaveAccessibleName(/có tin mới/);

	await enter(page, 'Hàng xóm');
	await expect(room(page).locator('.debt')).toContainText(`Bình đang giữ ${nameOf(C[0])}`);
	await press(page, button(room(page).locator('.debt'), 'Trả thù'));
	await expect(room(page)).toContainText('Đòi nợ ở nhà Bình');
});

test('a box, an item, the shop and a dish', async ({ page }) => {
	standard({ boxes: { plain: 1 } });
	await open(page);

	await enter(page, 'Kho đồ');
	await press(page, button(room(page), 'Mở thùng'));
	const prize = page.getByRole('dialog', { name: 'Trong thùng có…' });
	await expect(prize).toBeVisible();
	const found = server.sent.at(-1)!.result as { item: keyof typeof ITEMS };
	await expect(prize).toContainText(ITEMS[found.item].name);
	await press(page, button(prize, 'Cất vào túi'));
	await expect(prize).toHaveCount(0);
	expect(server.farm().boxes.plain).toBe(0);

	await enter(page, 'Tiệm');
	await press(page, button(room(page), `Mua ${ITEMS.banana.name}`));
	await expect(button(room(page), `${ITEMS.banana.name}, đã mua`)).toBeDisabled();
	await hasBones(page, server.farm().bones);

	await enter(page, 'Kho đồ');
	const before = server.farm().items.banana!;
	await press(page, room(page).locator('.item-card', { hasText: ITEMS.banana.name }));
	await press(page, button(room(page), 'Dùng 1 cái'));
	await expect.poll(() => server.farm().traps).toEqual(['banana']);
	expect(server.farm().items.banana ?? 0).toBe(before - 1);

	await enter(page, 'Bếp');
	await press(page, button(room(page), `Dọn ${nameOf(FOOD)}`));
	await expect(notice(page)).toContainText('Cả đàn chén sạch');
	expect(server.count(FOOD)).toBe(3);
	await home(page);
	await expect(panel(page).locator('.farm-effects')).toContainText('Kiếm thêm 10%');
});

const DOG = C[0];
const FROM = 9;
/** Draws the middle of each slice, in the order the rules lay them out. */
function draw(outcome: SmashOutcome) {
	const odds = smashOdds(FROM + 1);
	const order: SmashOutcome[] = ['up', 'keep', 'drop', 'break'];
	const start = order.slice(0, order.indexOf(outcome)).reduce((sum, id) => sum + odds[id], 0);
	return start + odds[outcome] / 2;
}
const ENDINGS: Record<SmashOutcome, { title: string; plus: number }> = {
	up: { title: 'Lên +10!', plus: 10 },
	keep: { title: 'Vẫn +9', plus: 9 },
	drop: { title: 'Tụt còn +8', plus: 8 },
	break: { title: 'Vỡ mất rồi', plus: 0 }
};

for (const [outcome, ending] of Object.entries(ENDINGS) as [SmashOutcome, (typeof ENDINGS)['up']][])
	test(`smash: ${outcome}, with four chances of 100 and a button that has to be held`, async ({ page }) => {
		standard({ plus: { [DOG]: FROM } });
		const commons = () => C.reduce((sum, key) => sum + server.count(key), 0);
		await open(page);
		await enter(page, 'Lò');
		await press(page, button(room(page), 'Chọn chó để đập'));
		await press(page, button(page.getByRole('dialog'), new RegExp(`${nameOf(DOG)}`)));
		await press(page, button(room(page), 'Bỏ đầy thanh'));

		const chances = room(page).getByRole('group', { name: 'Tỉ lệ khi đập lên +10' }).locator('strong');
		await expect(chances).toHaveCount(4);
		const sum = (await chances.allInnerTexts()).reduce(
			(total, text) => total + Math.round(parseFloat(text.replace(',', '.')) * 100),
			0
		);
		expect(sum).toBe(10_000);

		const hammer = button(room(page), /^Giữ 2 giây để đập, .* vỡ$/);
		if (outcome === 'up') {
			await press(page, hammer);
			await expect(room(page)).toContainText('Chưa đủ 2 giây');
			expect(server.sent.filter(({ action }) => action === 'smash')).toEqual([]);
		}
		server.script(draw(outcome));
		await hammer.focus();
		await page.keyboard.down('Space');
		const show = page.getByRole('dialog');
		await expect(show.locator('.show-text strong').first()).toHaveText(ending.title);
		await page.keyboard.up('Space');
		expect(server.farm().plus[DOG] ?? 0).toBe(ending.plus);
		// Three Commons filled the bar; a broken dog is one card more.
		expect(commons()).toBe(55 - 3 - (outcome === 'break' ? 1 : 0));
		await press(page, button(show, 'Về lò'));
		await expect(show).toHaveCount(0);
	});

test('a pot of 30 cards is boiled, one is taken out and the rest boiled on', async ({ page }) => {
	server.settle(AN, owned(C.slice(0, 3), 11), { level: 20, bones: 1_000_000 });
	await open(page);
	await enter(page, 'Lò');
	await press(page, button(room(page), 'Lẩu chó'));
	await press(page, button(room(page), 'Common 30'));
	await press(page, button(room(page), 'Châm lửa, đun 30 thẻ'));
	const show = page.getByRole('dialog');
	await press(page, button(show, 'Xem nồi'));
	const pot = () => server.farm().pot!.cards.length;
	const first = pot();
	expect(first).toBeGreaterThan(1);
	await expect(room(page)).toContainText(`Nồi đang có ${first} thẻ, đã đun 1 lượt.`);
	// Cards already at the top wait to be taken out; this one is taken out by hand.
	const out = room(page).getByRole('button', { name: /^Vớt \d+, đun tiếp|^Đun tiếp cả/ });
	await press(
		page,
		room(page)
			.getByRole('button', { name: /^Vớt thêm một$|^Vớt (?!\d|hết|cả)/ })
			.first()
	);
	await expect(out).toHaveText(new RegExp(`Vớt 1, đun tiếp ${first - 1}`));
	await press(page, out);
	await expect(show).toBeVisible();
	const boil = server.sent.at(-1)!;
	expect(boil.action).toBe('boil');
	expect(boil.body.keep).toHaveLength(first - 1);
	await expect(show).toContainText('Đã vớt 1 thẻ về kho.');
	await press(page, show.locator('.show-close'));
	await expect(show).toHaveCount(0);
	if (server.farm().pot) await expect(room(page)).toContainText(`Nồi đang có ${pot()} thẻ, đã đun 2 lượt.`);
});

for (const [word, u, title] of [
	['won', 0, `${nameOf(UR)} về nhà!`],
	['lost', 0.999_999, 'Trượt']
] as const)
	test(`swap: ${word}`, async ({ page }) => {
		standard();
		await open(page);
		await enter(page, 'Lò');
		await press(page, button(room(page), 'Bạc'));
		await press(page, button(room(page), 'Chọn con muốn lấy'));
		await press(page, button(page.getByRole('dialog'), new RegExp(nameOf(UR))));
		await press(page, button(room(page), /^Bỏ hết \d+ thẻ này$/));
		server.script(u);
		await press(page, button(room(page), /^Quay, .* trúng$/));
		const show = page.getByRole('dialog');
		await expect(show.locator('.show-text strong').first()).toHaveText(title);
		expect(server.count(UR)).toBe(word === 'won' ? 1 : 0);
		expect(server.count(DOG)).toBe(1);
		await press(page, button(show, 'Về lò'));
		await expect(show).toHaveCount(0);
	});

for (const [word, numbers, title] of [
	['won', [0, 0], 'Ôm được về!'],
	['lost', [0, 0.999_999], 'Bị chó cắn!']
] as const)
	test(`a raid ${word}`, async ({ page }) => {
		standard();
		neighbour(BINH, { [U[0]]: 1, [C[3]]: 1, [C[4]]: 1 });
		neighbour(CHI, owned(C.slice(0, 3)), { shieldUntil: START + 20 * HOUR });
		await open(page);
		await enter(page, 'Hàng xóm');
		const house = (name: string) =>
			room(page).locator('.street > li', { has: page.getByRole('heading', { name, exact: true }) });
		await expect(house('Chi')).toContainText('Được bảo vệ');
		await press(page, button(house('Bình'), /nhà Bình$/));
		await press(page, room(page).locator('.target-list button', { hasText: nameOf(U[0]) }));
		const bones = server.farm().bones;
		server.script(...numbers);
		await press(page, room(page).locator('.raid-go'));
		const show = page.getByRole('dialog');
		await expect(show.locator('.show-text strong').first()).toHaveText(title);
		await press(page, button(show, 'Về nhà'));
		await expect(room(page)).toContainText('Hôm nay đã đi trộm rồi');
		if (word === 'won') {
			expect(server.count(U[0])).toBe(4);
			expect(server.count(U[0], BINH)).toBe(0);
			expect(server.farm(BINH).shieldUntil).toBeGreaterThan(server.now);
			await expect(house('Bình')).toContainText('Trộm lại được sau');
		} else {
			expect(server.count(U[0], BINH)).toBe(1);
			expect(server.farm().bones).toBeLessThan(bones);
			await hasBones(page, server.farm().bones);
		}
	});

test('the market: an offer that is accepted, and one that comes in', async ({ page }) => {
	// Bình spares a dog An lacks, Chi spares another and asks for one of An's.
	standard();
	neighbour(BINH, { [C[3]]: 1 });
	neighbour(CHI, {});
	const [theirs, chis] = [plain('cun-ngoi-sai'), plain('doge-nghi-ngo')];
	server.cards(BINH, { [theirs]: 2 });
	server.cards(CHI, { [chis]: 2 });
	await server.act(CHI, 'offer', { to: AN, give: chis, want: C[1] });
	await open(page);
	await enter(page, 'Trao đổi');

	const incoming = room(page).locator('.offers li', { hasText: 'Chi muốn đổi' });
	await press(page, button(incoming, /^Đồng ý/));
	await expect(room(page).locator('.play-done')).toContainText('Đổi xong với Chi');
	expect(server.count(chis)).toBe(1);
	expect(server.count(C[1], CHI)).toBe(1);

	const idea = room(page).locator('.offers li', { hasText: 'Đổi với Bình' });
	await press(page, button(idea, /^Mời đổi/));
	await expect(room(page).locator('.play-done')).toContainText('Đã gửi lời mời cho Bình');
	const offer = server.sent.at(-1)!.result as { offer: { id: string; give: CardKey } };
	await press(page, button(room(page), /^Lời mời/));
	await expect(room(page).locator('.offers li', { hasText: 'Mời Bình' })).toBeVisible();
	await server.act(BINH, 'accept', { id: offer.offer.id });
	await press(page, button(room(page), 'Tải lại chợ'));
	await expect(room(page).locator('.offers li', { hasText: 'Mời Bình' })).toHaveCount(0);
	expect(server.count(theirs)).toBe(1);
	expect(server.count(offer.offer.give, BINH)).toBe(1);
});

test('a lost reply and a second try: the same request, one result', async ({ page }) => {
	expected = /ERR_CONNECTION_RESET/;
	standard({ plus: { [DOG]: 1 } });
	await open(page);
	await enter(page, 'Lò');
	await press(page, button(room(page), 'Chọn chó để đập'));
	await press(page, button(page.getByRole('dialog'), new RegExp(nameOf(DOG))));
	await press(page, button(room(page), 'Bỏ đầy thanh'));
	const bones = server.farm().bones;
	server.lose = 'smash';
	server.script(0);
	await press(page, button(room(page), /^Đập lên \+2$/));
	const again = button(room(page), 'Thử lại đúng lần đó');
	await expect(again).toBeEnabled();
	const after = { bones: server.farm().bones, copies: server.count(DOG), plus: server.farm().plus[DOG] };
	expect(after.bones).toBeLessThan(bones);
	await press(page, again);
	await expect(page.getByRole('dialog').locator('.show-text strong').first()).toHaveText('Lên +2!');
	const tries = server.sent.filter(({ action }) => action === 'smash');
	expect(tries).toHaveLength(2);
	expect(tries[1].body).toEqual(tries[0].body);
	expect(server.farm()).toMatchObject({ bones: after.bones, smashes: [{ result: 'up' }] });
	expect(server.farm().smashes).toHaveLength(1);
	expect(server.count(DOG)).toBe(after.copies);
	expect(server.farm().plus[DOG]).toBe(after.plus);
});

test('without the farm API the gate says so, leads out, and the farm can be tried again', async ({
	page
}) => {
	expected = /status of 404/;
	standard();
	server.missing = true;
	await open(page);
	await expect(panel(page)).toContainText('Máy chủ chưa dựng xong khu trại');
	await expect(panel(page)).toContainText('Cổng trại đang kẹt');
	await expect(page.getByRole('link', { name: 'Rời trại' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Trại chó' })).toHaveCount(0);
	server.missing = false;
	await press(page, button(panel(page), 'Thử lại'));
	await expect(panel(page).locator('.farm-title')).toContainText('Cấp 20');
});

test('the first visit waits at the gate for the farm and its pictures, a later one goes straight in', async ({
	page
}) => {
	standard();
	const held: (() => void)[] = [];
	let hold = true;
	const wait = () => (hold ? new Promise<void>((resolve) => held.push(resolve)) : Promise.resolve());
	const release = () => held.splice(0).forEach((go) => go());
	await page.route('**/farm/ground-*.svg', async (route) => {
		await wait();
		await route.continue();
	});
	await server.install(page, '/overview');
	const gate = page.locator('.farm-gate');
	const enterFarm = () =>
		page
			.locator('#main-sidebar')
			.getByRole('link', { name: /^Trại chó/ })
			.click();

	await enterFarm();
	await expect(gate.getByRole('status')).toHaveText('Đang quét sân đón bạn…', { timeout: 25_000 });
	await expect(page.locator('#main-sidebar')).toBeHidden();
	await expect(page.locator('.farm-world')).toHaveCount(0);
	// Nothing of the page the farm used to share is seen on the way in.
	await expect(page.getByRole('heading', { name: /Trại chó|Điểm danh|Quay thẻ|Bộ sưu tập/ })).toHaveCount(0);
	await expect.poll(() => held.length).toBeGreaterThan(0);
	hold = false;
	release();
	await expect(panel(page).locator('.farm-title')).toContainText('Cấp 20');
	await expect(gate).toHaveCount(0);

	await page.getByRole('link', { name: 'Rời trại' }).filter({ visible: true }).click();
	await expect(page.locator('#main-sidebar')).toBeVisible();
	hold = true;
	await enterFarm();
	await expect(panel(page).locator('.farm-title')).toContainText('Cấp 20');
	hold = false;
	release();
});

/** Every enabled control of the farm can be brought on screen and is what a finger would hit there. */
const unreachable = (page: Page) =>
	panel(page)
		.page()
		.evaluate(async () => {
			// A room that is still sliding in is not where it will be.
			await Promise.all(
				[...document.querySelectorAll('#farm-room')].flatMap((room) =>
					room.getAnimations().map((animation) => animation.finished)
				)
			);
			const found: string[] = [];
			const controls = document.querySelectorAll<HTMLElement>(
				'.farm-panel button:enabled, .farm-panel select, .farm-panel summary, .farm-panel input'
			);
			for (const control of controls) {
				// The dogs in the picture overlap one another; each is also a card in the list.
				if (control.closest('.farm-scene, [aria-hidden="true"]') || !control.checkVisibility()) continue;
				control.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
				const box = control.getBoundingClientRect();
				const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
				if (!hit || !(control.contains(hit) || hit.closest('label')?.contains(control)))
					found.push(control.getAttribute('aria-label') || control.textContent!.trim().slice(0, 40));
			}
			return found;
		});
const sideways = (page: Page) =>
	page.evaluate(() =>
		[
			document.documentElement,
			// The island itself may be wider than a phone: it is there to be dragged.
			...document.querySelectorAll(
				'#farm-room, .room-body, .slip-paper, .focus-card, .farm-daily, .farm-round'
			)
		]
			.filter((element) => element.scrollWidth > element.clientWidth + 1)
			.map((element) => `${element.id || element.className}: ${element.scrollWidth}`)
	);

for (const [width, height, motion] of [
	[320, 640, 'reduce'],
	[390, 844, 'no-preference'],
	[820, 1180, 'reduce'],
	[1440, 900, 'no-preference']
] as const)
	test.describe(`at ${width} px`, () => {
		const touch = width < 1000;
		test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });

		test(`every room fits and every button can be reached, motion ${motion}`, async ({ page }) => {
			const entry: LogEntry = {
				id: 'a',
				at: START - HOUR,
				tab: 'farm',
				type: 'open'
			};
			standard({ boxes: { plain: 2 }, items: { banana: 2 } }, { [UR]: 2 });
			server.diary(AN, [entry]);
			neighbour(BINH, owned(C.slice(0, 4), 2));
			await open(page, motion);
			expect(await sideways(page)).toEqual([]);
			for (const [tab, ready] of [
				['Đàn chó', '.kennel-grid'],
				['Kho đồ', '.item-grid'],
				['Bếp', '.feast-goals'],
				['Lò', '.forge-columns'],
				['Tiệm', '.shop-shelf'],
				['Hàng xóm', '.street'],
				['Trao đổi', '.wish-row, .market .play-buttons'],
				['Làm đẹp', 'button'],
				['Nhật ký', '.diary-day'],
				['Điểm danh', '.checkin-calendar'],
				['Quay thẻ', '.roll-stage'],
				['Bộ sưu tập', '.collection-grid'],
				['Thành tựu', '.trophy-grid'],
				['67 cấp', '.farm-road']
			]) {
				await enter(page, tab);
				await expect(room(page).locator(ready).first()).toBeVisible();
				expect(await sideways(page), tab).toEqual([]);
				expect(await unreachable(page), tab).toEqual([]);
			}
			// Only the island in full view moves; behind a room it stands still.
			await home(page);
			const moving = page.locator('.farm-stage .farm-scene');
			await moving.scrollIntoViewIfNeeded();
			if (motion === 'reduce')
				expect(
					await moving.evaluate(
						(scene) => scene.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length
					)
				).toBe(0);
			else await expect(moving).toHaveClass(/moving/);
		});
	});

test.describe('furnace fixes', () => {
	const RARE = 'Trong đó có đồ xịn';
	const played = (action: string) => server.sent.filter((sent) => sent.action === action);
	async function forge(page: Page, tab?: string) {
		await enter(page, 'Lò');
		if (tab) await press(page, button(room(page), tab));
	}
	async function anvil(page: Page) {
		await forge(page);
		await press(page, button(room(page), 'Chọn chó để đập'));
		await press(page, button(page.getByRole('dialog'), new RegExp(nameOf(DOG))));
		await press(page, button(room(page), 'Bỏ đầy thanh'));
	}

	test('a smash at odds that changed on another device is refused and costs nothing', async ({ page }) => {
		expected = /status of 409/;
		standard();
		await open(page);
		await anvil(page);
		// Another device smashed the same dog up to +14.
		server.farm().plus = { [DOG]: 14 };
		const before = { bones: server.farm().bones, copies: server.count(DOG) };
		await press(page, button(room(page), 'Đập lên +1'));
		await expect(room(page).locator('.play-error')).toContainText('Cấp cộng đã đổi. Vui lòng xem lại tỉ lệ.');
		expect(played('smash')).toMatchObject([{ status: 409, body: { from: 0, power: 1 } }]);
		expect({ bones: server.farm().bones, copies: server.count(DOG) }).toEqual(before);
		expect(server.farm().plus).toEqual({ [DOG]: 14 });
		await expect(room(page).getByRole('group', { name: 'Tỉ lệ khi đập lên +15' })).toBeVisible();
		await expect(button(room(page), /^Giữ 2 giây để đập, .* vỡ$/)).toBeEnabled();
	});

	test('precious spares are asked about before the pot, low heat and a swap', async ({ page }) => {
		standard({}, { [UR]: 3 });
		await open(page);
		await forge(page, 'Lẩu chó');
		await expect(room(page)).not.toContainText(RARE);
		await press(page, button(room(page), 'Ultra Rare 2'));
		await expect(room(page).locator('.play-warn')).toContainText(`${RARE}: 2 ${nameOf(UR)}`);
		await press(page, button(room(page), 'Châm lửa, đun 2 thẻ'));
		const ask = page.getByRole('dialog', { name: 'Ném đồ xịn vào nồi thật chứ?' });
		await expect(ask).toContainText(nameOf(UR));
		await press(page, button(ask, 'Khoan đã'));
		await expect(ask).toHaveCount(0);

		await press(page, button(room(page), 'Lửa nhỏ'));
		await press(page, button(room(page), /^Ultra Rare/));
		await press(page, button(room(page), 'Bỏ hết 2 thẻ này'));
		await press(page, button(room(page), 'Nấu 2 thẻ'));
		await press(page, button(page.getByRole('dialog', { name: 'Nấu đồ xịn thật chứ?' }), 'Khoan đã'));

		await press(page, button(room(page), 'Bạc'));
		await press(page, button(room(page), 'Chọn con muốn lấy'));
		await press(page, button(page.getByRole('dialog'), new RegExp(nameOf(UR))));
		await press(page, button(room(page), `Bỏ hết 2 bản trùng của ${nameOf(UR)}, bản thường`));
		await press(page, button(room(page), /^Quay, .* trúng$/));
		const swap = page.getByRole('dialog', { name: 'Đem đồ xịn đi đổi thật chứ?' });
		await expect(swap).toContainText(/Có [\d,]+% là trượt/);
		await press(page, button(swap, 'Khoan đã'));
		expect(server.sent.map(({ action }) => action)).toEqual(['visit']);
		expect(server.count(UR)).toBe(3);

		await press(page, button(room(page), /^Quay, .* trúng$/));
		await press(page, button(swap, 'Cứ bỏ vào'));
		await expect(page.locator('.swap-show')).toBeVisible();
		expect(played('swap')).toMatchObject([{ status: 200, body: { fodder: [{ key: UR, count: 2 }] } }]);
	});

	test('nothing goes in for nothing: surplus fodder, odds out of reach and spare copies on low heat', async ({
		page
	}) => {
		standard({ plus: { [C[0]]: 3 } });
		await open(page);
		await enter(page, 'Lò');
		// A dog can be put on the anvil without opening the whole list.
		await press(page, button(room(page), new RegExp(`${nameOf(C[0])}`)));
		const odds = room(page).getByRole('group', { name: /^Tỉ lệ/ });
		await expect(odds).toHaveAccessibleName('Tỉ lệ nếu bỏ đầy thanh, lên +4');
		await press(page, button(room(page), 'Bỏ đầy thanh'));
		await expect(odds).toHaveAccessibleName('Tỉ lệ khi đập lên +4');
		const full = await odds.innerText();
		await press(page, button(room(page), `Bỏ hết 10 bản trùng của ${nameOf(C[1])}, bản thường`));
		expect(await odds.innerText()).toBe(full);
		await press(page, button(room(page), 'Lấy bớt phần dư'));
		await expect(room(page)).toContainText('3/3 điểm');
		expect(await odds.innerText()).toBe(full);

		await press(page, button(room(page), 'Bạc'));
		await press(page, button(room(page), 'Chọn con muốn lấy'));
		await press(page, button(page.getByRole('dialog'), new RegExp(nameOf(UR))));
		await expect(room(page)).toContainText('Bỏ hết phôi đang có thì được nhiều nhất');
		await expect(button(room(page), 'Tới 25%')).toBeEnabled();
		await expect(button(room(page), 'Tới 75%')).toBeDisabled();

		await press(page, button(room(page), 'Lẩu chó'));
		await press(page, button(room(page), /^Common/));
		await expect(room(page)).toContainText(/Trung bình một lượt đun \d+ thẻ: \d+ thẻ lên, \d+ thẻ cháy/);
		await press(page, button(room(page), /^Common/));
		await expect(button(room(page), 'Nồi đang trống')).toBeDisabled();

		await press(page, button(room(page), 'Lửa nhỏ'));
		await press(page, button(room(page), /^Bỏ hết \d+ thẻ này$/));
		const plan = room(page).locator('.low-plan');
		const sure = (await plan.innerText()).match(/Chắc chắn (\d+) thẻ/)![1];
		await press(page, button(room(page), new RegExp(`^Chỉ nấu \\d+ thẻ cho chắc ${sure}$`)));
		await expect(plan).toContainText(`Chắc chắn ${sure} thẻ`);
		await expect(button(room(page), /^Chỉ nấu/)).toHaveCount(0);
		expect(server.sent.map(({ action }) => action)).toEqual(['visit']);
	});

	test('a whole rank is taken out of the pot at once', async ({ page }) => {
		server.settle(AN, owned(C.slice(0, 3), 11), { level: 20, bones: 1_000_000 });
		await open(page);
		await forge(page, 'Lẩu chó');
		await press(page, button(room(page), 'Common 30'));
		await press(page, button(room(page), 'Châm lửa, đun 30 thẻ'));
		await press(page, button(page.getByRole('dialog'), 'Xem nồi'));
		const left = server.farm().pot!.cards;
		const commons = left.filter(({ cardId }) => CARDS.find(({ id }) => id === cardId)!.rank === 'C').length;
		expect(commons).toBeGreaterThan(0);
		await press(page, button(room(page), new RegExp(`^Common ${commons}$`)));
		await expect(button(room(page), `Vớt ${commons}, đun tiếp ${left.length - commons}`)).toBeVisible();
	});

	/** Holds Enter through a whole show. The page's clock stands still but for `runFor`, so load cannot matter. */
	async function holdThrough(page: Page, start: Locator) {
		const show = page.locator('.show');
		const ended = show.locator('.show-close');
		const repeat = async () => {
			for (let press = 0; press < 8; press++) await page.keyboard.down('Enter');
		};
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await start.focus();
		await page.keyboard.down('Enter');
		// A risky smash wants two seconds first.
		await expect(async () => {
			await page.clock.runFor(500);
			await expect(show).toBeVisible({ timeout: 300 });
		}).toPass({ timeout: 20_000 });
		// Time for the dialog to take the focus, or the keys would go nowhere.
		await page.clock.runFor(100);
		await repeat();
		expect(await ended.count(), 'skipped by a held key').toBe(0);
		await expect(async () => {
			await page.clock.runFor(500);
			await expect(ended).toBeVisible({ timeout: 300 });
		}).toPass({ timeout: 20_000 });
		await page.clock.runFor(500);
		await repeat();
		await page.keyboard.up('Enter');
		await page.clock.runFor(500);
		await expect(ended, 'closed by a held key').toBeVisible();
		await ended.focus();
		await page.keyboard.press('Enter');
		await page.clock.resume();
		await expect(show).toHaveCount(0);
	}

	test('a held key neither skips nor closes a smash or a pot', async ({ page }) => {
		test.slow();
		await page.clock.install();
		standard({ plus: { [DOG]: FROM } });
		await open(page, 'no-preference');
		await anvil(page);
		server.script(draw('break'));
		await holdThrough(page, button(room(page), /^Giữ 2 giây để đập/));
		expect(played('smash')).toHaveLength(1);

		await press(page, button(room(page), 'Lẩu chó'));
		await press(page, button(room(page), /^Common/));
		await holdThrough(page, button(room(page), /^Châm lửa/));
		expect(played('pot')).toHaveLength(1);
	});

	test('a held key neither skips nor closes the wheel or a raid', async ({ page }) => {
		test.slow();
		await page.clock.install();
		standard();
		neighbour(BINH, { [U[0]]: 1, [C[3]]: 1, [C[4]]: 1 });
		await open(page, 'no-preference');
		await forge(page, 'Bạc');
		await press(page, button(room(page), 'Chọn con muốn lấy'));
		await press(page, button(page.getByRole('dialog'), new RegExp(nameOf(UR))));
		await press(page, button(room(page), /^Bỏ hết \d+ thẻ này$/));
		await holdThrough(page, button(room(page), /^Quay, .* trúng$/));

		await enter(page, 'Hàng xóm');
		await press(page, button(room(page), /nhà Bình$/));
		await press(page, room(page).locator('.target-list button', { hasText: nameOf(U[0]) }));
		server.script(0, 0);
		await holdThrough(page, room(page).locator('.raid-go'));
		expect(played('raid')).toMatchObject([{ body: { chance: expect.any(Number) } }]);
	});

	test('a raid is played again from the diary', async ({ page }) => {
		standard();
		server.diary(AN, [
			{
				id: 'raid',
				at: START - HOUR,
				tab: 'raid',
				type: 'raid-won',
				other: BINH,
				key: U[0],
				value: 3,
				chance: 0.42,
				tools: ['sack']
			}
		]);
		await open(page);
		await enter(page, 'Nhật ký');
		await press(page, button(room(page), /^Trộm cắp/));
		await press(page, button(room(page), /Xem lại\.$/));
		const show = page.getByRole('dialog', { name: 'Đi trộm nhà Bình' });
		await expect(show.locator('.show-text strong').first()).toHaveText('Ôm được về!');
		await expect(show).toContainText(ITEMS.sack.name);
		await expect(show.getByRole('group', { name: /^Tỉ lệ của chuyến này/ })).toContainText('42,00%');
		await press(page, show.locator('.show-close'));
		await expect(show).toHaveCount(0);
		expect(played('raid')).toEqual([]);
	});

	test('low heat cooks dogs and dishes together', async ({ page }) => {
		standard();
		await open(page);
		await forge(page, 'Lẩu chó');
		await press(page, button(room(page), 'Lửa nhỏ'));
		await press(page, button(room(page), /^Common/));
		// Ten spares of each of five dogs and three of the dish.
		await press(page, button(room(page), 'Bỏ hết 53 thẻ này'));
		await expect(room(page).locator('.low-plan')).toContainText('Chắc chắn 12 thẻ');
		await expect(room(page).locator('.low-plan')).toContainText('94,34% là chó, 5,66% là đồ ăn');
		await press(page, button(room(page), 'Nấu 53 thẻ'));
		const show = page.getByRole('dialog', { name: 'Lửa nhỏ liu riu' });
		await expect(show).toContainText(/Dùng 53 thẻ, ra 1[23] thẻ\./);
		const [{ body, result }] = played('low');
		expect(body.cards).toContainEqual({ key: FOOD, count: 3 });
		expect(body.cards).toHaveLength(6);
		for (const { cardId } of (result as { made: { cardId: string }[] }).made)
			expect(CARDS.find(({ id }) => id === cardId)!.rank).toBe('U');
		await press(page, show.locator('.show-close'));
		await expect(show).toHaveCount(0);
		expect([DOG, FOOD].map((key) => server.count(key))).toEqual([1, 1]);
	});

	test('bones in the furnace, at a gate and at the market can be read in full', async ({ page }) => {
		const best = UR.replace('plain', 'prism') as CardKey;
		standard({ level: 67, bones: 0, plus: { [best]: 40 } }, { [best]: 1 });
		neighbour(BINH, owned(C.slice(0, 4)));
		await open(page);
		await forge(page);
		await press(page, button(room(page), 'Chọn chó để đập'));
		const choice = button(page.getByRole('dialog'), new RegExp(nameOf(UR)));
		// Over a million a day, on a button that has a tap of its own.
		await expect(choice.locator('.bones')).toHaveText(/^\d\.\d{3}\.\d{3}\s+xương$/);
		await press(page, choice);
		await press(page, button(room(page), 'Bỏ đầy thanh'));
		await expect(room(page).locator('.forge-go')).toContainText(/Còn thiếu \d{3}\.\d{3} xương phí/);
		await enter(page, 'Hàng xóm');
		await press(page, button(room(page), /nhà Bình$/));
		await press(page, room(page).locator('.target-list button').first());
		await expect(room(page).locator('.raid-plan .bones')).toHaveText(/^0\s+xương$/);
		await enter(page, 'Trao đổi');
		await expect(room(page).locator('.play-tip .bones')).toHaveText(/^\d{3}\.\d{3}\s+xương$/);
	});

	test('a house, a dog and the plan stand side by side, and a guarded house says why not', async ({
		page
	}) => {
		standard();
		neighbour(BINH, { [U[0]]: 1, [C[3]]: 1, [C[4]]: 1 });
		neighbour(CHI, owned(C.slice(0, 3)), { shieldUntil: START + 20 * HOUR });
		await open(page);
		await enter(page, 'Hàng xóm');
		// The first house that can be robbed is in view, and nothing goes ahead before a dog is chosen.
		await expect(room(page).getByRole('heading', { name: 'Rình nhà Bình' })).toBeVisible();
		await expect(button(room(page), /nhà Bình$/)).toHaveAttribute('aria-pressed', 'true');
		await expect(room(page).locator('.raid-go')).toBeDisabled();
		await press(page, room(page).locator('.target-list button', { hasText: nameOf(U[0]) }));
		const chance = await room(page).locator('.raid-chance strong').innerText();
		await expect(room(page).locator('.raid-go')).toHaveText(`Trộm ${nameOf(U[0])}, ${chance}`);

		await press(page, button(room(page), /nhà Chi$/));
		await press(page, room(page).locator('.target-list button').first());
		await expect(room(page).locator('.plan-go')).toContainText('Trại này đang được bảo vệ. Còn 20 giờ');
		await expect(room(page).locator('.raid-go')).toBeDisabled();
	});

	test('the street ranks everyone by plus level and hands out the endless medal', async ({ page }) => {
		standard({ best: 9 });
		neighbour(BINH, owned(C.slice(0, 3)), { best: 33 });
		neighbour(CHI, owned(C.slice(0, 3)));
		await open(page);
		await enter(page, 'Hàng xóm');
		await press(page, button(room(page), 'Xếp hạng'));
		const board = room(page).getByRole('region', { name: 'Cấp cộng', exact: true });
		await expect(board).toContainText('Búa Vô Cực, bậc 3');
		await expect(board).toContainText('Đập lên +16 là được bậc 4');
		const rows = board.getByRole('list', { name: 'Cấp cộng cao nhất' }).getByRole('listitem');
		await expect(rows).toContainText([/1.*Bình.*bậc 5.*\+33/s, /2.*An.*bậc 3.*\+9/s, /3.*Chi.*Chưa đập/s]);
	});
});

test.describe('main page fixes', () => {
	/** The tab is left and opened again this much later. */
	const comeBack = (page: Page, minutes: number, times = 1) =>
		page.evaluate(
			([minutes, times]) => {
				const real = Date.now;
				let hidden = false;
				Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
				for (let time = 1; time <= times; time++) {
					hidden = true;
					document.dispatchEvent(new Event('visibilitychange'));
					Date.now = () => real() + time * minutes * 60_000;
					hidden = false;
					document.dispatchEvent(new Event('visibilitychange'));
				}
			},
			[minutes, times]
		);
	function reads(page: Page) {
		const seen: string[] = [];
		page.on('request', (request) => {
			const path = new URL(request.url()).pathname;
			if (request.method() === 'GET' && /\/local\/(farm|gacha)$/.test(path))
				seen.push(path.split('/').at(-1)!);
		});
		return seen;
	}

	test('coming back reads the cards and the farm again, once', async ({ page }) => {
		standard({ autoFill: true });
		await open(page);
		const seen = reads(page);
		// Pulled on the phone meanwhile.
		server.cards(AN, { ...owned(C, 11), ...owned(U, 3), [UR]: 1 });
		await comeBack(page, 2, 3);
		await expect(
			panel(page).locator('.farm-banner', { hasText: `Thả ${nameOf(UR)} ra trại chứ?` })
		).toBeVisible();
		expect(seen.toSorted()).toEqual(['farm', 'gacha']);
	});

	test('a dog that the card record does not know yet makes the page read it again', async ({ page }) => {
		const settledAt = START - HOUR;
		standard({ autoFill: true, settledAt });
		await open(page);
		const fresh = plain('cun-ngoi-sai');
		server.cards(AN, { [fresh]: 1 });
		await press(page, button(panel(page), /^Thu /));
		await expect.poll(() => server.farm().dogs).toContain(fresh);
		await enter(page, 'Đàn chó');
		await press(page, button(room(page), new RegExp(nameOf(fresh))).first());
		await expect(page.getByRole('dialog')).toContainText('Đang làm gì');
	});

	test('after days in an open tab the away report tells of bones and boxes again', async ({ page }) => {
		standard();
		await open(page);
		const report = page.getByRole('region', { name: 'Trong lúc bạn đi vắng' });
		await expect(report).toHaveCount(0);
		server.now += 48 * HOUR;
		await comeBack(page, 48 * 60);
		await expect(report).toContainText('Đàn chó kiếm được');
		await expect(report).toContainText('3 thùng đồ chờ mở');
	});

	test('the odds of a box are those of the next one, and its kind is named', async ({ page }) => {
		standard({ boxes: { great: 1, plain: 1 }, fortune: 3 });
		await open(page);
		await enter(page, 'Kho đồ');
		const inside = room(page).locator('.farm-details');
		await press(page, inside.locator('summary'));
		await expect(inside).toContainText('Thùng kế tiếp là thùng xịn. Thần Tài: còn 3 thùng tốt.');
		await expect(inside.locator('.odds-list strong')).toHaveText(['0%', '0%', '83,33%', '16,67%']);
		await press(page, button(room(page), 'Mở thùng'));
		const prize = page.getByRole('dialog', { name: 'Trong thùng có…' });
		await expect(prize).toContainText('từ thùng xịn');
		await press(page, button(prize, 'Cất vào túi'));
		await expect(inside).toContainText('Thùng kế tiếp là thùng tốt.');
		await expect(inside.locator('.odds-list strong')).toHaveText(['0%', '70%', '25%', '5%']);
	});

	test('taking a hat off asks first, and the harmless answer has the focus', async ({ page }) => {
		standard({ wear: { [DOG]: { hat: 'non-la' } } });
		await open(page);
		await enter(page, 'Làm đẹp');
		const sure = page.getByRole('dialog', { name: 'Cởi Nón lá ra thật chứ?' });
		await press(page, button(room(page), 'Cởi ra'));
		await expect(sure).toContainText('mất luôn');
		await expect(button(sure, 'Cứ để vậy')).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(sure).toHaveCount(0);
		expect(server.farm().wear[DOG]).toEqual({ hat: 'non-la' });
		// Another hat says what happens to this one.
		await press(page, button(room(page), /^Mũ len/));
		await expect(room(page)).toContainText('mất luôn Nón lá đang dùng');

		await press(page, button(room(page), 'Cởi ra'));
		await press(page, button(sure, 'Cởi ra'));
		await expect(sure).toHaveCount(0);
		expect(server.farm().wear[DOG]).toBeUndefined();
	});

	test('clothes are tried on for free, and a scene is picked by its picture', async ({ page }) => {
		standard({ level: 62, bones: 2_000_000 });
		await open(page);
		await enter(page, 'Làm đẹp');
		await press(page, button(room(page), /^Nón lá/));
		await expect(room(page)).toContainText('Đang thử Nón lá');
		await press(page, button(room(page), 'Thôi'));
		await expect(room(page)).not.toContainText('Đang thử');
		// Too dear: it can still be tried on, and the till says what is missing.
		await press(page, button(room(page), /^Vương miện/));
		await expect(room(page).locator('.style-till')).toContainText('Còn thiếu');
		await expect(button(room(page), 'Chưa đủ xương')).toBeDisabled();
		expect(server.farm().wear).toEqual({});

		await press(page, button(room(page), 'Cảnh trại'));
		await expect(button(room(page), /^Six Seven/)).toBeDisabled();
		await press(page, button(room(page), 'Nhà có sân'));
		await expect.poll(() => server.farm().era).toBe(4);
		await expect(button(room(page), 'Nhà có sân')).toHaveAttribute('aria-pressed', 'true');
	});

	test('a name being typed survives a purchase, and what runs is not used up twice', async ({ page }) => {
		standard({ items: { fence: 2 }, fenceUntil: START + 5 * HOUR });
		await open(page);
		await enter(page, 'Làm đẹp');
		const field = room(page).getByLabel('Tên riêng');
		await field.fill('Mực');
		await press(page, button(room(page), /^Nón lá/));
		await press(page, button(room(page), /^Lấy Nón lá/));
		await expect.poll(() => server.farm().wear[DOG]).toEqual({ hat: 'non-la' });
		await expect(field).toHaveValue('Mực');

		await enter(page, 'Kho đồ');
		await press(page, room(page).locator('.item-card', { hasText: ITEMS.fence.name }));
		const sheet = room(page).locator('.bag-foot');
		await expect(sheet).toContainText('Đang có tác dụng, còn 5 giờ');
		await expect(button(sheet, 'Dùng 1 cái')).toBeDisabled();
	});

	test('a tap on a short number shows all of it, and a button says it beside itself', async ({ page }) => {
		standard({ level: 40, bones: 2_345_678 });
		await open(page);
		const price = LEVELS[40].price;
		await enter(page, '67 cấp');
		const card = panel(page).locator('.upgrade-action');
		await expect(card).toContainText(`Giá ${price.toLocaleString('vi-VN')} xương`);
		const missing = card.locator('button.bones');
		await expect(missing).not.toContainText((price - 2_345_678).toLocaleString('vi-VN'));
		await press(page, missing);
		await expect(missing).toContainText((price - 2_345_678).toLocaleString('vi-VN'));
		expect(server.sent.filter(({ action }) => action !== 'visit')).toEqual([]);
	});

	test('a lost reply of one pot does not answer for the next', async ({ page }) => {
		expected = /ERR_CONNECTION_RESET/;
		server.settle(AN, { ...owned(C, 11), ...owned(U, 21) }, { level: 20, bones: 1_000_000 });
		await open(page);
		await enter(page, 'Lò');
		await press(page, button(room(page), 'Lẩu chó'));
		const cook = async (rank: string) => {
			await press(page, button(room(page), new RegExp(`^${rank} `)));
			await press(page, button(room(page), /^Châm lửa/));
			await press(page, page.getByRole('dialog').locator('.show-close'));
			await expect(page.getByRole('dialog')).toHaveCount(0);
			expect(server.farm().pot).not.toBeNull();
		};
		const takeAll = button(room(page), /^Vớt hết/);
		await cook('Common');
		server.lose = 'take';
		await press(page, takeAll);
		await expect(takeAll).toHaveCount(0);
		await cook('Uncommon');
		await press(page, takeAll);
		await expect.poll(() => server.farm().pot).toBeNull();
	});

	test('the reward banner offers only what the server pays', async ({ page }) => {
		// Every badge was announced once, but two copies of a card reach only the first level of one.
		server.settle(AN, { [C[0]]: 2 }, { dogs: [C[0]] });
		await open(page);
		await enter(page, 'Thành tựu');
		const banner = room(page).locator('.farm-banner', { hasText: 'Có thưởng thành tựu' });
		await expect(banner).toContainText('hôm nay nhận được 1 cấp');
		await press(page, button(banner, 'Nhận thưởng'));
		await expect(banner).toHaveCount(0);
		expect(server.farm().claims.count).toBe(1);
	});

	test('a lost first visit still tells what happened meanwhile', async ({ page }) => {
		expected = /ERR_CONNECTION_RESET/;
		standard({ seenAt: START - 2 * HOUR });
		server.diary(AN, [
			{ id: 'taken', at: START - HOUR, tab: 'raid', type: 'robbed', who: BINH, key: U[0], chance: 0.4 }
		]);
		server.lose = 'visit';
		await open(page);
		await expect(panel(page).locator('.farm-scene')).toBeVisible();
		await comeBack(page, 5);
		await expect(
			page.getByRole('region', { name: /Trong lúc bạn đi vắng|Ở trại vừa có chuyện/ })
		).toContainText(`Mất ${nameOf(U[0])}`);
	});
});

test.describe('the island', () => {
	test('every button opens its own room, Escape closes it and hands the focus back', async ({ page }) => {
		standard();
		await open(page);
		const doors = panel(page).locator('[data-open]:visible');
		const ids = await doors.evaluateAll((buttons) =>
			buttons.map((button) => (button as HTMLElement).dataset.open!)
		);
		expect(ids.toSorted()).toEqual(
			[
				'album',
				'bag',
				'checkin',
				'diary',
				'dogs',
				'forge',
				'kitchen',
				'market',
				'road',
				'roll',
				'shop',
				'style'
			]
				.concat('trophies', 'village', 'cheat')
				.toSorted()
		);
		for (const id of ids) {
			const opener = panel(page).locator(`[data-open="${id}"]:visible`);
			await opener.click();
			await expect(room(page)).toHaveAttribute('data-room', id);
			await expect(room(page)).toBeFocused();
			await page.keyboard.press('Escape');
			await expect(room(page)).toHaveCount(0);
			await expect(opener).toBeFocused();
		}
		// What the farm covers cannot be reached by keyboard either.
		await expect(page.locator('#main-sidebar')).toBeHidden();
		await expect(page.locator('.topbar')).toBeHidden();
	});

	test('a dog is looked at up close, turned to the next one and managed', async ({ page }) => {
		standard({ dogs: C.slice(0, 2), autoFill: false });
		await open(page);
		await button(panel(page), new RegExp(`^${nameOf(C[0])}`)).click();
		const card = page.getByRole('region', { name: 'Chó đang xem' });
		await expect(card).toContainText(nameOf(C[0]));
		await button(page, 'Con sau').click();
		await expect(card).toContainText(nameOf(C[1]));
		await button(page, 'Con sau').click();
		await expect(card).toContainText(nameOf(C[0]));
		await button(card, 'Quản lý').click();
		await expect(page.getByRole('dialog')).toContainText('Đang làm gì');
		await page.keyboard.press('Escape');
		await expect(room(page)).toHaveAttribute('data-room', 'dogs');
		await page.keyboard.press('Escape');
		await expect(room(page)).toHaveCount(0);
	});

	test('the buttons can be put away, and the way out leads to the overview', async ({ page }) => {
		standard();
		await open(page);
		await button(page, 'Ẩn các nút').click();
		await expect(panel(page).locator('[data-open]')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(door(page, 'Kho đồ')).toBeVisible();
		await page.locator('.farm-daily a').click();
		await expect(page).toHaveURL(/\/overview$/);
		await expect(page.locator('#main-sidebar')).toBeVisible();
	});

	test('checking in, rolling and the album live in the farm', async ({ page }) => {
		standard();
		await open(page);
		await enter(page, 'Điểm danh');
		await button(room(page), /^Điểm danh, nhận/).click();
		await expect(button(room(page), 'Hôm nay đã điểm danh')).toBeVisible();
		await enter(page, 'Quay thẻ');
		await button(room(page), 'Quay 1 thẻ').click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await page.keyboard.press('Escape');
		await enter(page, 'Bộ sưu tập');
		await button(room(page), /^Uncommon/).click();
		await expect(room(page).locator('.collection-grid li').first()).toBeVisible();
	});

	test.describe('on a phone', () => {
		test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
		test('the button at the very edge is not taken for a swipe', async ({ page }) => {
			standard();
			await open(page);
			await page.touchscreen.tap(24, 795);
			await expect(room(page)).toHaveAttribute('data-room', 'dogs');
			// A tap on the wallet of a room, then back out again.
			await enter(page, 'Lò');
			await expect(room(page)).toHaveAttribute('data-kind', 'book');
			await home(page);
			await expect(door(page, 'Làm đẹp')).toBeVisible();
		});
	});
});

test('cheat mode opens everything, bends the luck, skips time and gives the farm back', async ({ page }) => {
	server.settle(AN, owned(C), { level: 3, dogs: C.slice(0, 2), bones: 7 });
	server.settle(BINH, owned(U, 3), { level: 20, dogs: U });
	await open(page);
	const cheat = (name: string | RegExp) => press(page, button(room(page), name));

	await press(page, button(page, 'Cheat mode'));
	await cheat('Mở khóa tất cả');
	await expect(notice(page)).toContainText('cấp 67');
	await expect(panel(page).locator('.farm-title')).toContainText('Cấp 67');
	expect(server.farm().level).toBe(67);

	await cheat('Luôn thua');
	await expect(button(room(page), 'Luôn thua')).toHaveAttribute('aria-pressed', 'true');
	const boxes = server.farm().boxes.great!;
	await enter(page, 'Kho đồ');
	await press(page, button(room(page), /^Mở thùng/).first());
	await expect.poll(() => server.sent.findLast(({ action }) => action === 'box')?.status).toBe(200);
	expect(server.farm().boxes.great).toBe(boxes - 1);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);

	await home(page);
	await press(page, button(page, 'Cheat mode'));
	await cheat('Như thật');
	await cheat('1 ngày');
	await expect(notice(page)).toContainText('Đã qua 1 ngày');
	await cheat('Cho hàng xóm trộm 1 con');
	await expect.poll(() => server.farm().revenge?.on).toBe(BINH);
	server.now += HOUR;
	await cheat('Dỡ trại, làm người mới');
	await cheat('Chắc chắn dỡ trại');
	await expect(panel(page)).toContainText('Tặng bạn một cái chòi rách');
	await press(page, button(page, 'Nhận chòi và mở cheat mode'));
	await cheat('Trả lại trại trước khi cheat');
	await expect(panel(page).locator('.farm-title')).toContainText('Cấp 3');
	expect(server.farm().bones).toBe(7);
});

for (const { day, when, open: running } of [
	{ day: '2026-12-23', when: 'before', open: false },
	{ day: '2026-12-24', when: 'during', open: true },
	{ day: '2026-12-26', when: 'after', open: false }
])
	test(`the Christmas pack ${when} the event`, async ({ page }) => {
		server.gachaDay = day;
		standard();
		await open(page);
		await expect(door(page, 'Quay thẻ').getByText('x2')).toHaveCount(running ? 1 : 0);
		await enter(page, 'Điểm danh');
		await expect(room(page).getByText('Giáng sinh tặng thêm 50 lượt')).toHaveCount(running ? 1 : 0);
		await expect(
			button(room(page), running ? 'Điểm danh, nhận 61 lượt quay' : 'Điểm danh, nhận 11 lượt quay')
		).toBeEnabled();

		await enter(page, 'Quay thẻ');
		const pack = room(page).getByRole('region', { name: 'Pack Giáng sinh' });
		if (when === 'after') {
			await expect(pack).toHaveCount(0);
			return void (await expect(room(page).locator('.rate-matrix')).toBeVisible());
		}
		await expect(pack.getByRole('listitem')).toHaveCount(15);
		await expect(pack).toContainText(running ? 'dễ ra gấp 2 thẻ khác cùng rank' : 'Mở lúc 0 giờ ngày 24/12');
		await expect(room(page).locator('.roll-stage')).toHaveClass(
			running ? /festive/ : /roll-stage(?!.*festive)/
		);
		await press(page, button(room(page), 'Tỉ lệ'));
		await expect(room(page).locator('.rate-matrix')).toBeVisible();
		await expect(pack).toHaveCount(0);
		await press(page, button(room(page), 'Pack Giáng sinh'));
		await expect(pack).toBeVisible();
		// Out of rolls: the stage leads to where more of them are.
		await press(page, button(room(page), 'Điểm danh lấy lượt quay'));
		await expect(room(page)).toHaveAttribute('data-room', 'checkin');
		await enter(page, 'Quay thẻ');
		if (process.env.SHOTS)
			for (const [name, width, height] of [
				['desktop', 1280, 900],
				['phone', 390, 844]
			] as const) {
				await page.setViewportSize({ width, height });
				await page.waitForTimeout(900);
				await page.screenshot({ path: `${process.env.SHOTS}/roll-${when}-${name}.png` });
			}
	});

test('a check-in from before the Christmas rolls were live is made up for', async ({ page }) => {
	server.gachaDay = '2026-12-24';
	standard();
	Object.assign(server.gacha(), { checkIns: ['2026-12-24'], rolls: 11, totalRolls: 0 });
	await open(page);
	await enter(page, 'Quay thẻ');
	await expect(room(page).locator('.roll-stage')).toContainText('Còn 71 lượt');
	await enter(page, 'Điểm danh');
	await expect(button(room(page), 'Hôm nay đã điểm danh')).toBeDisabled();
	await expect(room(page)).toContainText('được bù 50 lượt và đền thêm 10 lượt');
});

test.describe('far from Vietnam', () => {
	test.use({ timezoneId: 'America/Los_Angeles' });
	test('the Christmas pack opens at midnight in Vietnam on a page that is already open', async ({ page }) => {
		// Nine in the morning of the 23rd in Los Angeles, one minute to midnight in Vietnam.
		await page.clock.install({ time: new Date('2026-12-23T23:59:00+07:00') });
		server.gachaDay = '2026-12-23';
		standard();
		await open(page);
		await enter(page, 'Quay thẻ');
		const stage = room(page).locator('.roll-stage');
		await expect(room(page)).toContainText('Mở lúc 0 giờ ngày 24/12');
		await expect(stage).not.toHaveClass(/festive/);
		server.gachaDay = '2026-12-24';
		await page.clock.runFor(3 * 60_000);
		await expect(stage).toHaveClass(/festive/);
		await expect(room(page)).toContainText('dễ ra gấp 2 thẻ khác cùng rank');
	});
});
