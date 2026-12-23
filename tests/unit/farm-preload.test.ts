import { existsSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ART_PATIENCE_MS, farmArt, loadArt } from '../../src/lib/components/farm/preload';
import type { CardKey } from '../../src/lib/domain/farm/types';

const PLAIN = 'cun-khoc-nhe:plain' as CardKey;
const GUARD = 'doge-sut-sui:plain' as CardKey;
const farm = { level: 1, era: null, wall: null, dogs: [], guards: [], wear: {} };

describe('the pictures a farm opens with', () => {
	test('are those of the first island for a member without a farm', () => {
		expect(farmArt(null)).toEqual(['/farm/ground-1.svg', '/farm/island-1.svg', '/farm/items.svg']);
	});

	test('include every dog and guard once, and the wall and the clothes only when they are worn', () => {
		expect(farmArt(farm)).toEqual(farmArt(null));
		const files = farmArt({
			...farm,
			wall: 'dem-hoa-dang',
			dogs: [PLAIN, PLAIN],
			guards: [GUARD],
			wear: { [PLAIN]: { hat: 'any' } }
		});
		expect(files.slice(3)).toEqual([
			'/farm/walls.svg',
			'/farm/wear.svg',
			'/gacha/cun-khoc-nhe.webp',
			'/gacha/doge-sut-sui.webp'
		]);
	});

	test('follow the island the member chose and all exist', () => {
		const files = farmArt({
			...farm,
			level: 67,
			era: 2,
			wall: 'dem-hoa-dang',
			dogs: [PLAIN],
			guards: [GUARD]
		});
		expect(files).toContain('/farm/island-2.svg');
		for (const file of files) expect(existsSync(`static${file}`), file).toBe(true);
	});
});

describe('waiting for the pictures', () => {
	afterEach(() => vi.useRealTimers());

	test('counts each one as it arrives', async () => {
		const steps: number[] = [];
		await loadArt(
			['a', 'b', 'c'],
			(done) => steps.push(done),
			async () => {}
		);
		expect(steps).toEqual([1, 2, 3]);
	});

	test('gives up on a picture that never comes', async () => {
		vi.useFakeTimers();
		let open = false;
		void loadArt(
			['slow'],
			() => {},
			() => new Promise(() => {})
		).then(() => (open = true));
		await vi.advanceTimersByTimeAsync(ART_PATIENCE_MS - 1);
		expect(open).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		expect(open).toBe(true);
	});
});
