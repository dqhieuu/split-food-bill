import { INK, burst, c, g, glint, p, polar } from './pen.mjs';

/** Frames sit on a 120 by 120 sheet around 60 60. Their colours are CSS variables, set by tier in badges.css. */
const METAL = 'var(--metal)';
const LIGHT = 'var(--metal-light)';
const SHADE = 'var(--metal-shade)';
const FIELD = 'var(--field)';

const ring = (sides, radius, turn = 0) =>
	`M${Array.from({ length: sides }, (_, i) => polar(0, 0, radius, turn + (i * 360) / sides)).join('L')}Z`;
const scallop = (lobes, radius, depth) => {
	const points = Array.from({ length: lobes }, (_, i) => [
		polar(0, 0, radius + depth, ((i + 0.5) * 360) / lobes),
		polar(0, 0, radius, ((i + 1) * 360) / lobes)
	]);
	return `M${polar(0, 0, radius, 0)}${points.map(([bend, end]) => `Q${bend} ${end}`).join('')}Z`;
};

/** One outline per group, centred on 0 0, about 40 units from the middle. */
const SHAPES = {
	table: 'M0-40A40 40 0 1 1 0 40 40 40 0 1 1 0-40Z',
	calendar: ring(6, 43),
	food: scallop(10, 38, 9),
	outing: ring(4, 48),
	host: 'M0-42Q19-33 38-33 42 14 0 44-42 14-38-33-19-33 0-42Z',
	spending: burst(0, 0, 43, 37, 20),
	paying: ring(8, 43, 22.5),
	kennel: 'M0-44 40-12V34Q40 38 36 38H-36Q-40 38-40 34V-12Z',
	festival: scallop(8, 36, 15),
	national: burst(0, 0, 46, 39, 14),
	world: 'M-28-38H28Q38-38 38-28V28Q38 38 28 38H-28Q-38 38-38 28V-28Q-38-38-28-38Z',
	season: ring(12, 43, 15),
	specialty: scallop(14, 39, 5),
	places: 'M0 47Q-41 16-41-8A41 34 0 0 1 41-8Q41 16 0 47Z',
	// Cat ears.
	wibu: 'M-34-44-15-35Q0-39 15-35L34-44 40-4Q40 40 0 40T-40-4Z',
	numbers: 'M-42-33H42V-9A9 9 0 0 0 42 9V33H-42V9A9 9 0 0 0-42-9Z'
};
export const frameOf = (group) => {
	const d = SHAPES[group];
	// Straight edges get round corners from the wide joins of their own outline.
	const layer = (size, fill, width, stroke) =>
		`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" transform="scale(${size})"/>`;
	return g(
		'translate(60 60)',
		layer(1, INK, 9, INK),
		layer(1, METAL, 3, METAL),
		layer(0.96, 'none', 2.4, LIGHT).replace('/>', ' stroke-dasharray="46 22 9 400"/>'),
		layer(0.8, INK, 5, INK),
		layer(0.8, FIELD, 1, FIELD),
		layer(0.7, 'none', 1.6, '#ffffff40')
	);
};

const mirrored = (...parts) => parts.join('') + g('matrix(-1 0 0 1 120 0)', ...parts);
const ribbon = mirrored(p('M36 88 22 114l12-3 6 9 13-26Z', SHADE));
const leaf = (x, y, turn) =>
	`<path d="M0 0Q8-7 17-2 11 7 0 0Z" fill="${LIGHT}" transform="translate(${x} ${y}) rotate(${turn})"/>`;
const laurel = mirrored(
	`<path d="M46 112Q8 98 6 52" fill="none"/>`,
	leaf(37, 108, 200),
	leaf(25, 100, 215),
	leaf(16, 88, 230),
	leaf(9, 74, 245),
	leaf(6, 59, 258),
	leaf(31, 105, 120),
	leaf(20, 94, 135)
);
const wings = mirrored(
	p('M34 82Q14 86 3 74q8 1 12-1Q3 68 0 55q8 4 13 3Q2 48 2 33q14 18 34 20Z', LIGHT),
	`<path d="M32 74q-10 1-17-1M32 65q-12-1-19-7" fill="none"/>`
);
const crown =
	p('M42 22 37 1l12 8L60-4l11 13 12-8-5 21Z', METAL) +
	c(60, 13, 3.6, '#ff6b81') +
	c(48, 15, 2.4, '#fff') +
	c(72, 15, 2.4, '#fff');
const rays = `<path d="${burst(60, 60, 60, 47, 16)}" fill="${LIGHT}" stroke-width="2.6"/>`;

/** What each tier adds behind the frame, and in front of it. */
export const BEHIND = {
	bronze: '',
	silver: ribbon,
	gold: ribbon + laurel,
	platinum: ribbon + wings,
	diamond: rays + wings
};
export const FRONT = {
	platinum: glint(94, 24, 9, '#fff'),
	diamond: crown + glint(99, 30, 10, '#fff') + glint(20, 98, 8, '#fff')
};
