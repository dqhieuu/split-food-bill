import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardKey } from '../../src/lib/domain/farm/types';
import { MAX_LEVEL } from '../../src/lib/domain/farm/config';
import { ERAS, slotsAt } from '../../src/lib/domain/farm/levels';
import { eraAt } from '../../src/lib/components/farm/art';
import {
	ISLAND,
	ISLAND_GUARDS,
	ISLAND_PROPS,
	groundFile,
	islandDogs,
	islandFile,
	islandProps,
	lookAt,
	propPicture
} from '../../src/lib/components/farm/island';

const keys = (count: number) => Array.from({ length: count }, (_, i) => `dog-${i}:plain` as CardKey);
const levels = Array.from({ length: MAX_LEVEL }, (_, index) => index + 1);

describe('the island', () => {
	it('shows what every level adds, from that level on and not before', () => {
		for (const level of levels) {
			const era = eraAt(level);
			expect(islandProps(level, era), `level ${level}`).toContain(level);
			expect(islandProps(level - 1, era), `before level ${level}`).not.toContain(level);
		}
	});

	it('has a drawing for the ground of every era and for each thing on it', () => {
		for (const { id } of ERAS) {
			expect(existsSync(`static${groundFile(id)}`)).toBe(true);
			const drawing = readFileSync(`static${islandFile(id)}`, 'utf8');
			const drawn = [...drawing.matchAll(/<g id="p(\d+)"/g)].map(([, level]) => Number(level));
			expect(drawn).toEqual(ISLAND_PROPS[id]);
			expect(drawing).toContain('<g id="front"');
		}
	});

	it('gives every dog a place of its own on the land, however many there are', () => {
		for (const level of levels) {
			const places = islandDogs(keys(slotsAt(level)));
			expect(new Set(places.map(({ x, y }) => `${x},${y}`)).size).toBe(slotsAt(level));
			for (const { x, y } of [...places, ...ISLAND_GUARDS]) {
				expect(x).toBeGreaterThan(25);
				expect(x).toBeLessThan(90);
				expect(y).toBeGreaterThan(35);
				expect(y).toBeLessThan(80);
			}
		}
	});

	it('keeps a dog where it is when others come or go behind it', () => {
		const few = islandDogs(keys(3));
		expect(
			islandDogs(keys(9))
				.slice(0, 3)
				.map(({ x, y }) => [x, y])
		).toEqual(few.map(({ x, y }) => [x, y]));
	});

	it('looks at a dog where it stands and knows a picture for every level', () => {
		const [place] = islandDogs(keys(1));
		const view = lookAt(place);
		expect(view.x).toBeCloseTo((place.x / 100) * ISLAND.width);
		for (const level of levels) {
			const picture = propPicture(level);
			expect(picture?.href).toBe(`/farm/era-${eraAt(level)}.svg#p${level}`);
			expect(picture?.box.split(' ').map(Number).every(Number.isFinite)).toBe(true);
		}
		expect(propPicture(MAX_LEVEL + 1)).toBeNull();
	});
});
