/**
 * The farm seen from above: one floating island per era, 1120 by 720, put together from the props of the side views.
 * The ground with the bare house is a picture of its own. Each prop is a group that is already in place, and `front` is
 * what grows on the near shore.
 */
import { C, INK, flat, g, l, p, r } from '../badge-art/pen.mjs';
import { shade } from './kit.mjs';
import { ISLAND_PROPS } from '../../src/lib/components/farm/island.ts';

const { white: W, brown: M } = C;
const art = Object.fromEntries(
	await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(async (era) => [era, await import(`./era-${era}.mjs`)]))
);
const drawing = Object.assign({}, ...Object.values(art).map(({ PROPS }) => PROPS));

/** Middle and foot of each prop on the sheet of its side view. */
// prettier-ignore
const FOOT = {
	2: [360, 311], 4: [384, 199], 3: [97, 327], 5: [582, 299], 6: [410, 282], 7: [90, 270], 8: [452, 327], 9: [500, 285],
	11: [379, 268], 12: [343, 289], 13: [72, 367], 14: [125, 268], 15: [522, 296], 16: [409, 311], 17: [272, 329], 18: [478, 312], 19: [38, 272],
	27: [469, 301], 28: [62, 277], 30: [311, 372], 31: [82, 340], 32: [470, 302], 33: [81, 273], 34: [389, 307], 35: [252, 327], 37: [582, 298], 38: [516, 159], 39: [196, 306],
	41: [168, 296], 42: [304, 313], 43: [80, 267], 44: [66, 346], 45: [368, 269], 46: [485, 319], 47: [495, 203], 48: [406, 132], 49: [302, 402],
	51: [81, 339], 52: [262, 331], 53: [426, 274], 54: [101, 292], 55: [449, 434], 56: [378, 329], 58: [91, 419], 59: [497, 232],
	61: [436, 312], 62: [330, 328], 63: [103, 417], 64: [120, 294], 65: [44, 288], 66: [583, 299]
};
/** Where they stand on the island, and how big. */
// prettier-ignore
const PLACES = {
	1: { 2: [386, 470, 0.9], 3: [330, 450, 1], 4: [985, 236, 0.72], 5: [884, 494, 1.05], 6: [560, 352, 1], 7: [500, 236, 0.75], 8: [668, 462, 0.8], 9: [716, 268, 0.9] },
	2: { 2: [386, 470, 0.9], 3: [330, 450, 1], 5: [884, 494, 1.05], 7: [500, 236, 0.75], 8: [668, 462, 0.8], 11: [728, 270, 0.8], 12: [642, 254, 0.8], 13: [560, 350, 0.95], 14: [206, 412, 0.85], 15: [776, 508, 0.5], 16: [800, 418, 0.8], 17: [742, 440, 0.9], 18: [936, 372, 0.85], 19: [712, 580, 0.95] },
	3: { 2: [386, 470, 0.9], 3: [330, 450, 1], 5: [884, 494, 1.05], 7: [500, 236, 0.75], 8: [668, 462, 0.8], 9: [716, 268, 0.9], 12: [642, 254, 0.8], 13: [560, 350, 0.95], 14: [206, 412, 0.85], 16: [800, 418, 0.8], 17: [742, 446, 0.9], 18: [936, 372, 0.85], 19: [712, 580, 0.95], 27: [534, 590, 0.78], 28: [318, 374, 0.7] },
	4: { 19: [712, 580, 0.95], 27: [534, 590, 0.78], 28: [318, 374, 0.7], 30: [800, 392, 0.62], 31: [208, 420, 0.95], 32: [500, 238, 0.85], 33: [330, 472, 0.85], 34: [560, 362, 1], 35: [720, 266, 0.85], 37: [884, 494, 1], 38: [720, 170, 0.62], 39: [640, 256, 0.85] },
	5: { 5: [884, 494, 1.05], 13: [560, 350, 0.95], 19: [712, 580, 0.95], 28: [318, 374, 0.7], 41: [330, 468, 0.85], 42: [722, 268, 0.8], 43: [500, 246, 0.8], 44: [206, 420, 0.95], 45: [636, 252, 0.8], 46: [748, 450, 0.9], 47: [870, 148, 0.9], 48: [560, 70, 0.8], 49: [540, 598, 0.8] },
	6: { 37: [884, 494, 1], 51: [292, 480, 0.8], 52: [560, 366, 1.05], 53: [724, 266, 0.8], 54: [492, 240, 0.68], 55: [712, 590, 0.75], 56: [936, 376, 0.8], 58: [750, 450, 0.8], 59: [640, 256, 0.72] },
	7: { 48: [560, 70, 0.8], 52: [712, 584, 0.95], 56: [750, 450, 0.8], 61: [560, 362, 1.1], 62: [722, 268, 0.75], 63: [312, 476, 0.85], 64: [640, 256, 0.85], 65: [208, 412, 0.95], 66: [890, 500, 0.75] },
	8: { 48: [560, 70, 0.8], 52: [712, 584, 0.95], 61: [560, 362, 1.1], 63: [312, 476, 0.85], 64: [500, 240, 0.9], 65: [208, 412, 0.95], 66: [890, 500, 0.68] }
};
/** The house of the era: middle and foot on its sheet, size, and the props that belong to it. */
const HOUSES = {
	1: { foot: [244, 272], size: 0.98, props: [1] },
	2: { foot: [250, 266], size: 0.98, props: [10], walls: art[2].BACK.split('<path d="M330 440')[0] },
	3: {
		foot: [257, 270],
		size: 0.72,
		props: [20, 21, 22, 23, 24, 25, 26, 29],
		walls: art[3].BACK.split('<rect x="538" y="214"')[0]
	},
	4: { foot: [306, 268], size: 0.84, props: [36], walls: art[4].BACK.split('<rect x="530" y="208"')[0] },
	5: { foot: [260, 268], size: 0.98, props: [40] },
	6: { foot: [262, 276], size: 0.86, props: [50, 57] },
	7: { foot: [274, 292], size: 0.8, props: [60] },
	8: { foot: [271, 310], size: 0.86, props: [67] }
};
// The meadow and the fence of the side view stay there; only the house on stilts comes along.
drawing[40] = drawing[40].slice(drawing[40].indexOf('<ellipse cx="260" cy="266"'));
const HOME = { 8: [830, 342] };

const placed = (body, [x, y], size, [footX, footY]) =>
	g(`translate(${x} ${y}) scale(${size}) translate(${-footX} ${-footY})`, body);

// prettier-ignore
const COAST = [[62, 352], [88, 286], [165, 236], [232, 176], [330, 138], [430, 128], [520, 92], [640, 84], [742, 98], [850, 82], [950, 118], [1022, 176], [1048, 250], [1088, 318], [1070, 392], [1000, 446], [940, 512], [850, 548], [772, 604], [660, 612], [560, 640], [452, 612], [352, 598], [268, 540], [176, 508], [120, 442], [74, 408]];
function smooth(points) {
	const at = (index) => points[(index + points.length) % points.length];
	const curve = points.map((from, index) => {
		const [before, to, after] = [at(index - 1), at(index + 1), at(index + 2)];
		const control = [0, 1].map((axis) => from[axis] + (to[axis] - before[axis]) * 0.17);
		const other = [0, 1].map((axis) => to[axis] - (after[axis] - from[axis]) * 0.17);
		return `C${[...control, ...other, ...to].map((value) => value.toFixed(1)).join(' ')}`;
	});
	return `M${points[0].join(' ')}${curve.join('')}Z`;
}
/** The cliff gets deeper towards the south. */
const below = (depth, slope, inset, wave = 0) =>
	COAST.map(([x, y], index) => {
		const south = Math.max(0, (y - 300) / 340);
		const drop = y > 300 ? depth + slope * south + (index % 2 ? wave : -wave / 2) * south : 0;
		return [560 + (x - 560) * (1 - inset * south), y + drop];
	});
const land = smooth(COAST);
const RIVERS = [
	['M412 112Q380 214 286 262 206 300 160 348 116 380 60 384', 56, '46 30'],
	['M1100 356Q1010 410 962 462 900 520 770 624', 72, '52 34']
];
// prettier-ignore
const TREES = {
	back: [[128, 300, 0.8], [186, 262, 0.95], [250, 214, 0.85], [330, 190, 1], [395, 168, 0.8], [468, 158, 0.95], [590, 132, 0.9], [650, 126, 1.05], [720, 138, 0.85], [1012, 214, 1], [1000, 262, 0.8], [1046, 292, 0.95], [1052, 352, 0.8], [110, 372, 0.8]],
	front: [[158, 452, 0.9], [212, 500, 0.75], [330, 566, 0.9], [384, 586, 1.05], [664, 590, 0.9], [640, 606, 0.75], [610, 634, 0.6]]
};
// prettier-ignore
const BUSHES = {
	back: [[222, 254, 0.7], [370, 206, 0.7], [540, 146, 0.7], [770, 140, 0.6], [1024, 322, 0.7], [88, 400, 0.6], [996, 376, 0.6]],
	front: [[190, 486, 0.6], [290, 560, 0.6], [440, 612, 0.6], [748, 588, 0.6]]
};
const ROCKS = [
	[424, 196, 0.6],
	[118, 424, 0.6],
	[262, 528, 0.7],
	[806, 560, 0.7],
	[838, 534, 0.5],
	[1040, 398, 0.6]
];
/** Ground, its light patches, its rim, tufts, paths, water, the light on the water, and the greens of the trees. */
// prettier-ignore
const LOOKS = {
	1: { grass: '#c4c873', patch: '#d3d58b', rim: '#8f9a48', tuft: '#93994d', path: '#dfc58c', leaves: ['#a3a850', '#8f9a48', '#b6b85e'], shine: '#cdd07d' },
	2: { grass: '#b4cc72', patch: '#c5da88', rim: '#769a45', tuft: '#7f9f4b', path: '#e2cb93', leaves: ['#85ab50', '#719c49', '#99b957'], shine: '#b3cd74' },
	3: { grass: '#a3d36f', patch: '#b4dd80', rim: '#5c9440', tuft: '#6fa94a', path: '#e9d39a', leaves: ['#6fb04e', '#5ea449', '#86bd55'], shine: '#a3d36f' },
	4: { grass: '#9bd26e', patch: '#afdd84', rim: '#569243', tuft: '#66a64a', path: '#ead9ad', leaves: ['#64ad50', '#529f4b', '#7dbb58'], shine: '#9ed372' },
	5: { grass: '#96d267', patch: '#acde7e', rim: '#4f923f', tuft: '#5fa646', path: '#ecd694', leaves: ['#5cab4c', '#4b9c47', '#78b954'], shine: '#98d26d' },
	6: { grass: '#8dcf83', patch: '#a5dc98', rim: '#478d58', tuft: '#559f63', path: '#efe6d2', leaves: ['#4fa564', '#3f955c', '#6cb56d'], shine: '#92d18a' },
	7: { grass: '#a8d275', patch: '#bcde8d', rim: '#5c9343', tuft: '#6fa650', path: '#f0d59c', leaves: ['#e88fb0', '#6cae52', '#f2a9c4'], shine: '#ffd3e1' },
	8: { grass: '#8f52d0', patch: '#a268e0', rim: '#5a2f96', tuft: '#c58bff', path: '#c58bff', water: '#2ec4c9', foam: '#8ff0ee', leaves: ['#46d3d0', '#ff7ab6', '#ffc83d'], shine: '#ffffff' }
};

/** Repeatable numbers in [0, 1). */
function seeded(seed) {
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
const tree = ([x, y, size], index, { leaves, shine }) =>
	g(
		`translate(${x} ${y}) scale(${(size * 0.92).toFixed(2)})`,
		shade(0, 2, 34, 9),
		p('M-7 0L-5-26H5L8 0Q0 5-7 0Z', M),
		p(
			'M-30-22Q-46-34-32-48-38-66-18-70-10-92 8-84 28-86 28-66 46-58 34-42 42-24 24-20 10-10-2-18-18-10-30-22Z',
			leaves[index % 3]
		),
		l('M-22-50Q-24-62-10-64-4-78 8-74M6-50Q16-58 24-50', 5, shine)
	);
const bush = ([x, y, size], index, { leaves, shine }) =>
	g(
		`translate(${x} ${y}) scale(${size})`,
		p('M-26 0Q-36-14-20-20-14-36 2-28 20-34 22-18 36-10 26 0Z', leaves[index % 2 ? 2 : 0]),
		l('M-14-16Q-6-24 2-18', 4, shine)
	);
const rock = ([x, y, size]) =>
	g(
		`translate(${x} ${y}) scale(${size})`,
		p('M-22 0L-18-16-4-24 14-18 24-2 10 5Z', '#c9c4b8'),
		l('M-12-13L-3-18 6-15', 3, '#fffaf0')
	);
const bridge = (x, y, turn, size) =>
	g(
		`translate(${x} ${y}) rotate(${turn}) scale(${size})`,
		p('M-58-19Q0-40 58-19L58 19Q0-2-58 19Z', '#d79a5b'),
		l('M-40-26v36M-22-29v36M-4-30v36M14-30v36M32-27v36M46-23v36', 2)
	);
/** Pillars with a wall, where a bamboo gate would no longer do. */
const pillars = g(
	'translate(884 494)',
	r(-54, -84, 20, 84, 2, W),
	r(34, -84, 20, 84, 2, W),
	r(-58, -92, 28, 9, 2, '#d9694a'),
	r(30, -92, 28, 9, 2, '#d9694a')
);

function ground(era) {
	const look = LOOKS[era];
	const { grass, patch, rim, tuft, path, water = '#4f97d6', foam = '#7fbcea' } = look;
	const random = seeded(7);
	const spots = (count, draw) =>
		Array.from({ length: count }, (_, index) => draw(150 + random() * 820, 185 + random() * 385, index)).join(
			''
		);
	const bands = `<g fill="none" stroke="none">${RIVERS.map(
		([d, width, dash]) =>
			`<path d="${d}" stroke="${INK}" stroke-width="${width}"/><path d="${d}" stroke="${water}" stroke-width="${width - 7}"/><path d="${d}" stroke="${foam}" stroke-width="${Math.round(width * 0.33)}" stroke-dasharray="${dash}"/>`
	).join('')}</g>`;
	const roads = `<g fill="none" stroke="${path}"><path d="M560 358L880 300M560 358L268 262M560 358L880 500M560 358L262 474" stroke-width="30"/><path d="M268 262Q400 190 560 176 720 186 860 290" stroke-width="16" stroke-dasharray="60 26"/><path d="M262 474Q400 560 560 566 720 560 880 500" stroke-width="16" stroke-dasharray="54 30"/></g>`;
	return (
		p(smooth(below(36, 26, 0.13, 14)), '#5b4436') +
		p(smooth(below(24, 20, 0.05)), '#8a6547') +
		flat(smooth(COAST.map(([x, y]) => [x, y + 8])), rim) +
		p(land, grass) +
		`<clipPath id="land"><path d="${land}"/></clipPath><g clip-path="url(#land)">` +
		spots(26, (x, y) =>
			flat(
				`M${Math.round(x - 40)} ${Math.round(y)}q40-${10 + (Math.round(x) % 7)} 80 0-40 ${10 + (Math.round(y) % 7)}-80 0Z`,
				patch
			)
		) +
		roads +
		flat('M468 356a92 46 0 1 0 184 0 92 46 0 1 0-184 0Z', path) +
		bands +
		l(
			spots(60, (x, y) => `M${Math.round(x)} ${Math.round(y)}l3-7 3 7 4-5 1 5`),
			2.2,
			tuft
		) +
		'</g>' +
		`<path d="${land}" fill="none"/>` +
		bridge(262, 268, 16, 0.76) +
		bridge(918, 506, 28, 0.8) +
		TREES.back.map((one, index) => tree(one, index, look)).join('') +
		BUSHES.back.map((one, index) => bush(one, index, look)).join('') +
		ROCKS.map(rock).join('') +
		([4, 6].includes(era) ? pillars : '')
	);
}
const thicket = (era) =>
	TREES.front.map((one, index) => tree(one, index, LOOKS[era])).join('') +
	BUSHES.front.map((one, index) => bush(one, index, LOOKS[era])).join('');

/** The picture of the ground and the groups on top of it: a `p` for every prop, then `front`. */
export function island(era) {
	const { foot, size, props, walls = '' } = HOUSES[era];
	const home = HOME[era] ?? [868, 292];
	const parts = [];
	for (const level of ISLAND_PROPS[era]) {
		const spot = PLACES[era][level];
		if (!props.includes(level) && !(spot && FOOT[level]))
			throw new Error(`era ${era}: no place for prop ${level}`);
		parts.push([
			`p${level}`,
			props.includes(level)
				? placed(drawing[level], home, size, foot)
				: placed(drawing[level], spot, spot[2], FOOT[level])
		]);
	}
	const spare = [...props, ...Object.keys(PLACES[era]).map(Number)].filter(
		(level) => !ISLAND_PROPS[era].includes(level)
	);
	if (spare.length) throw new Error(`era ${era}: ${spare} missing from ISLAND_PROPS`);
	parts.push(['front', thicket(era)]);
	return { ground: ground(era) + (walls && placed(walls, home, size, foot)), parts };
}
