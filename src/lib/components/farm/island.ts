import type { CardKey } from '$lib/domain/farm/types';
import { eraAt, pace, sceneFile, type Place } from './art';

/** The sheet every island is drawn on by scripts/farm-art/island.mjs. */
export const ISLAND = { width: 1120, height: 720 };
export const groundFile = (era: number): string => `/farm/ground-${era}.svg`;
export const islandFile = (era: number): string => `/farm/island-${era}.svg`;

/**
 * Props that can stand on the island of each era, back to front. Each is there from the level of its number on, so a
 * farm keeps some things of earlier eras next to the new ones.
 */
export const ISLAND_PROPS: Record<number, number[]> = {
	1: [1, 4, 7, 9, 6, 3, 8, 2, 5],
	2: [10, 7, 12, 11, 13, 18, 16, 14, 17, 3, 8, 2, 5, 15, 19],
	3: [20, 21, 22, 23, 24, 25, 26, 29, 7, 12, 9, 13, 18, 28, 14, 16, 3, 17, 8, 2, 5, 19, 27],
	4: [38, 36, 32, 39, 35, 34, 28, 30, 31, 33, 37, 19, 27],
	5: [48, 47, 40, 43, 45, 42, 13, 28, 44, 46, 41, 5, 19, 49],
	6: [50, 57, 54, 59, 53, 52, 56, 58, 51, 37, 55],
	7: [48, 60, 64, 62, 61, 65, 56, 63, 66, 52],
	8: [48, 64, 67, 61, 65, 63, 66, 52]
};
export const islandProps = (level: number, era: number): number[] =>
	(ISLAND_PROPS[era] ?? []).filter((prop) => prop <= level);

/** Feet of the dogs in units of the sheet, clear of every prop. The first ones are the furthest apart. */
const SPOTS = [
	[436, 306],
	[676, 354],
	[826, 368],
	[440, 404],
	[548, 478],
	[452, 544],
	[620, 548],
	[640, 424],
	[760, 366],
	[512, 300],
	[688, 500],
	[500, 410],
	[380, 520],
	[610, 486],
	[372, 336],
	[750, 316],
	[812, 458],
	[410, 470],
	[566, 420],
	[600, 300]
];
const GATE = [
	[800, 552],
	[966, 452]
];
const percentX = (x: number) => (x / ISLAND.width) * 100;
const percentY = (y: number) => (y / ISLAND.height) * 100;

/** Every dog keeps to its own patch and only shuffles a little, so nobody walks into the river. */
export function islandDogs(keys: CardKey[]): Place[] {
	const size = Math.max(5.6, 8.6 - Math.max(0, keys.length - 8) * 0.25);
	return keys.map((key, index) => {
		const [x, y] = SPOTS[index % SPOTS.length];
		const time = 9 + pace(key) * 7;
		return {
			x: percentX(x),
			y: percentY(y),
			size,
			go: pace(`${key}b`) < 0.5 ? -22 : 22,
			time,
			late: pace(`${key}c`) * time,
			// What stands lower on the sheet stands in front.
			row: Math.round(y)
		};
	});
}
export const ISLAND_GUARDS: Place[] = GATE.map(([x, y]) => ({
	x: percentX(x),
	y: percentY(y),
	size: 7,
	go: 0,
	time: 0,
	late: 0,
	row: y
}));
/** Boxes that wait to be opened, and the bubble over the roof while there are bones to collect. */
export const BOXES = { x: percentX(572), y: percentY(252) };
export const BUBBLE = { x: percentX(868), y: percentY(100) };

/** What the camera looks at, in units of the sheet, and how close it goes. */
export type View = { x: number; y: number; zoom: number };
export const LOOK: Record<'dogs' | 'bag' | 'kitchen' | 'shop' | 'diary', View> = {
	dogs: { x: 520, y: 390, zoom: 1.25 },
	bag: { x: 572, y: 240, zoom: 2.2 },
	kitchen: { x: 716, y: 225, zoom: 2.2 },
	shop: { x: 868, y: 215, zoom: 1.9 },
	diary: { x: 884, y: 440, zoom: 2 }
};
/** A dog is looked at a little above its feet. */
export const lookAt = ({ x, y }: Place): View => ({
	x: (x / 100) * ISLAND.width,
	y: (y / 100) * ISLAND.height - 40,
	zoom: 2.2
});

/** Left, top, width and height of every prop on the sheet of its side view, from level 1 on. */
const PROP_BOXES =
	'153 87 183 194;328 266 65 45;42 280 109 47;306 128 156 71;530 176 104 123;381 210 58 72;24 168 132 102;428 282 48 45;474 181 52 104;150 89 200 88;314 154 130 114;310 224 66 65;32 278 80 89;83 196 84 72;424 198 196 98;378 224 63 87;224 261 96 68;431 246 93 66;-18 140 113 132;134 160 246 108;104 83 306 88;182 178 100 90;286 210 40 87;132 229 56 68;324 219 56 82;298 168 94 60;400 182 138 119;4 121 116 156;304 33 60 65;90 266 443 106;16 276 132 64;422 214 96 88;8 191 146 82;350 218 78 89;220 234 64 93;248 148 113 120;538 206 88 92;392 84 248 75;156 244 80 62;192 62 136 214;112 190 112 106;250 210 108 103;17 117 126 150;8 270 116 76;322 163 92 106;434 263 102 56;340 121 310 82;362 10 88 122;127 330 351 72;136 41 252 238;-4 224 170 115;220 238 84 93;380 180 92 94;14 166 174 126;390 270 118 164;316 273 124 56;176 67 174 54;42 344 98 75;452 85 90 147;138 64 272 229;404 210 64 102;296 209 69 119;9 292 189 125;82 211 77 83;-10 165 109 123;509 92 149 207;96 90 350 221'
		.split(';')
		.map((row) => row.split(' ').map(Number));
/** One prop by itself: where it is drawn and the part of the sheet it takes, with room for its ink. */
export function propPicture(level: number): { href: string; box: string } | null {
	const box = PROP_BOXES[level - 1];
	if (!box) return null;
	const [x, y, width, height] = box;
	return {
		href: `${sceneFile(eraAt(level))}#p${level}`,
		box: `${x - 3} ${y - 3} ${width + 6} ${height + 6}`
	};
}
