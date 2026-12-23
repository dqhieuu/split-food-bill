/** What the farm scenes share. Everything sits on one 640 by 440 sheet; the ground starts near y 200 and dogs play below y 280. */
import { C, INK, c, dot, e, flat, g, l, p, r, s } from '../badge-art/pen.mjs';
import { repeat } from '../badge-art/props.mjs';

export const SHEET = { width: 640, height: 440 };
/** Light that only shows at night, on top of the dark. */
export const GLOW = '#ffd978';
export const at = (x, y, size, ...parts) =>
	g(`translate(${x} ${y})${size === 1 ? '' : ` scale(${size})`}`, ...parts);
/** Mirrored left to right. */
export const flip = (x, y, size, ...parts) => g(`translate(${x} ${y}) scale(${-size} ${size})`, ...parts);
export const spot = (x, y, rx, ry, fill, turn = 0) =>
	`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="none"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}/>`;
export const box = (x, y, w, h, fill) => flat(`M${x} ${y}h${w}v${h}h${-w}Z`, fill);
export const shade = (x, y, rx, ry = rx * 0.22) => spot(x, y, rx, +ry.toFixed(1), '#2a180c33');
export const glow = (x, y, radius, color = GLOW) =>
	spot(x, y, radius, radius, `${color}2c`) +
	spot(x, y, +(radius * 0.55).toFixed(1), +(radius * 0.55).toFixed(1), `${color}4c`);
export const sky = (color) => box(0, 0, 640, 260, color);
export const cloud = (x, y, size, fill = '#fffaf0') =>
	at(x, y, size, flat('M-38 10Q-48-4-30-8-28-24-10-18 2-32 16-17 34-22 34-7 50-4 40 10Z', fill));
export const moon = (x, y, radius = 24) =>
	glow(x, y, radius * 1.8, '#fff3c4') +
	spot(x, y, radius, radius, '#fff3c4') +
	spot(x - 7, y - 5, 5, 5, '#e6d293') +
	spot(x + 8, y + 6, 4, 4, '#e6d293') +
	spot(x + 5, y - 10, 2.5, 2.5, '#e6d293');
export const stars = (...places) =>
	flat(
		places
			.map(
				([x, y, k = 3]) =>
					`M${x} ${y - k}l1 ${k - 1} ${k - 1} 1-${k - 1} 1-1 ${k - 1}-1-${k - 1}-${k - 1}-1 ${k - 1}-1Z`
			)
			.join(''),
		'#fff3c4'
	);
export const tuft = (x, y, color = '#6f9a45', size = 1) =>
	at(x, y, size, flat('M-9 0Q-9-8-13-11-5-9-4-2-4-12 0-17 3-10 3-2 6-9 13-11 8-6 9 0Z', color));
export const pebbles = (color, ...places) =>
	places.map(([x, y, k = 5]) => spot(x, y, k, +(k * 0.5).toFixed(1), color)).join('');
/** Areca palm, the thin one in front of every old house. Its foot is on 0 0. */
export const cau = (x, y, height, size = 1) =>
	at(
		x,
		y,
		size,
		s(`M0 0Q4 ${-height / 2} 0 ${-height}`, 4, '#c9bfa6'),
		repeat(Math.floor(height / 18), (i) => l(`M-3 ${-10 - i * 18}h6`, 1.6)),
		g(
			`translate(0 ${-height})`,
			p('M0 0Q-28-26-42-2-22-12 0 0Q-34-2-36 20-22 2 0 0Q28-26 42-2 22-12 0 0Q34-2 36 20 22 2 0 0Z', C.green),
			p('M0 0Q-14-30-4-40 6-26 0 0Z', '#7cc66f'),
			c(-4, 5, 4, C.orange),
			c(4, 6, 4, C.orange)
		)
	);
/** Broad banana leaves without the trunk. */
const frond = (turn, long, fill) =>
	g(
		`rotate(${turn})`,
		p(`M0 0Q-15 ${-long * 0.5} 0 ${-long}Q15 ${-long * 0.5} 0 0Z`, fill),
		l(`M0-4V${-long + 6}`, 1.8)
	);
export const banana = (x, y, size, fruit = true) =>
	at(
		x,
		y,
		size,
		p('M-9 0Q-5-40-6-70H6Q5-40 9 0Z', '#a9cf79'),
		l('M-2-6Q0-36-1-62', 1.8),
		g(
			'translate(0-68)',
			frond(-98, 58, '#4aa05a'),
			frond(96, 60, '#4aa05a'),
			frond(-52, 66, C.green),
			frond(56, 62, C.green),
			frond(4, 64, '#7cc66f')
		),
		fruit
			? g(
					'translate(14-60)',
					s('M-10-8Q2-12 4 4', 2, C.green),
					repeat(3, (i) => p(`M${-6 + i * 1.5} ${2 + i * 9}q10 8 20-2-1-4-4-4-8 4-14 1Z`, C.yellow)),
					p('M4 30q7 6 1 15-8-7-1-15Z', '#8e3b56')
				)
			: ''
	);
export const bush = (x, y, size, fill = C.green) =>
	at(
		x,
		y,
		size,
		p('M-26 0Q-38-14-22-20-18-36-2-30 14-38 20-22 36-18 26 0Z', fill),
		l('M-12-12q4-6 9-3M6-15q5-4 9 1', 2)
	);
/** The hen that turns up in every scene and gets richer with the farm. Foot on 0 0, looks left. */
export const hen = (x, y, size, ...dress) =>
	at(
		x,
		y,
		size,
		l('M-3-5v5h-4M4-5v5H0', 2.4, C.orange),
		p('M-14-24Q-10-16 0-16 8-16 14-26 19-10 8-4-4 0-10-6-14-12-14-24Z', C.white),
		p('M-20-22l-6 3 6 2Z', C.orange),
		p('M-20-20Q-22-32-13-32-6-31-7-20Z', C.white),
		p('M-18-31q-1-6 3-4 1-4 4-1 4-1 2 5Z', C.red),
		dot(-15, -25, 1.7),
		l('M-1-12q5 2 8-3', 2),
		...dress
	);
/** Small capital letters drawn as lines, 8 by 12 before scaling. */
const O = 'M4 0Q0 0 0 6T4 12 8 6 4 0Z';
const U = 'M0 0V8Q0 12 4 12T8 8V0';
const LETTERS = {
	A: 'M0 12 4 0 8 12M1.500 8h5',
	B: 'M0 6H5Q8 6 8 9T5 12H0V0H4Q7 0 7 3T4 6',
	C: 'M8 2Q6 0 4 0 0 0 0 6T4 12Q6 12 8 10',
	D: 'M0 0V12H3Q8 12 8 6T3 0Z',
	E: 'M7 0H0V12H7M0 6H5',
	G: 'M8 2Q6 0 4 0 0 0 0 6T4 12Q8 12 8 7H5',
	H: 'M0 0V12M8 0V12M0 6H8',
	I: 'M4 0V12',
	K: 'M0 0V12M7 0 0 7M3 5 8 12',
	L: 'M0 0V12H7',
	M: 'M0 12V0L4 6 8 0V12',
	N: 'M0 12V0L8 12V0',
	O,
	P: 'M0 12V0H4Q8 0 8 3.500T4 7H0',
	R: 'M0 12V0H4Q8 0 8 3.500T4 7H0M4 7 8 12',
	S: 'M7 2Q6 0 4 0 0 0 0 3T4 6 8 9 4 12Q1 12 0 10',
	T: 'M0 0H8M4 0V12',
	U,
	V: 'M0 0 4 12 8 0',
	X: 'M0 0 8 12M8 0 0 12',
	Y: 'M0 0 4 6 8 0M4 6V12',
	Ờ: `${O}M7 1Q11 0 9-4M4-3 2-6`,
	Đ: 'M0 0V12H3Q8 12 8 6T3 0ZM-3 6H4',
	Á: 'M0 12 4 0 8 12M1.500 8h5M4-3 6-6',
	Ú: `${U}M4-3 6-6`,
	Ó: `${O}M4-3 6-6`,
	Ữ: `${U}M8 0Q12 0 10-4M1-3Q2-6 4-4T7-5`
};
/** One line of text centred on x with its top at y. */
export const words = (text, x, y, size, color = INK, width = 2.6) =>
	at(
		+(x - ((text.length * 11 - 3) * size) / 2).toFixed(1),
		y,
		size,
		...[...text].map((letter, i) =>
			LETTERS[letter] ? g(`translate(${i * 11} 0)`, l(LETTERS[letter], width, color)) : ''
		)
	);
/** Rows of bricks or tiles as bare lines inside a rectangle. */
export const bricks = (x, y, w, h, brick = 14, row = 8, color = '#00000033', width = 1.6) => {
	let d = '';
	for (let i = 1; i * row < h; i++) d += `M${x} ${y + i * row}h${w}`;
	for (let i = 0; i * row < h; i++)
		for (let bx = x + (i % 2 ? brick / 2 : brick); bx < x + w - 1; bx += brick)
			d += `M${bx} ${y + i * row}v${Math.min(row, h - i * row)}`;
	return l(d, width, color);
};
export const bone = (x, y, size, turn = 0, fill = C.white) =>
	g(
		`translate(${x} ${y}) rotate(${turn}) scale(${size})`,
		p('M-9-4H9Q9-11 15-10 20-8 18-2 22 3 17 8 10 10 9 4H-9Q-10 10-17 8-22 3-18-2-20-8-15-10-9-11-9-4Z', fill)
	);
export { C, INK, c, dot, e, flat, g, l, p, r, s, repeat };
