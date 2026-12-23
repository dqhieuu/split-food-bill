/** Things that turn up in several badges, so each drawing only adds what makes it different. */
import { C, INK, burst, c, dot, e, flat, g, l, p, polar, r, s, star } from './pen.mjs';

const {
	white: W,
	red: R,
	orange: O,
	yellow: Y,
	green: G,
	blue: B,
	pink: K,
	brown: M,
	tan: A,
	grey: S,
	dark: D
} = C;
export const SHINE = '#ffffff99';
export const repeat = (count, draw) => Array.from({ length: count }, (_, index) => draw(index)).join('');

const DIGITS = {
	0: 'M5 0Q0 0 0 8t5 8 5-8T5 0Z',
	1: 'M1 4 6 0V16',
	2: 'M0 4Q1 0 5 0t5 4Q10 8 0 16H10',
	3: 'M0 2Q4-1 8 2 10 6 4 7.500 10 8 9.500 12 8 17 0 15',
	4: 'M7 16V0L0 11H10',
	5: 'M9 0H1L0 7Q9 5 10 10 9 17 0 15',
	6: 'M8 0Q0 4 0 11q1 5 5 5t5-5Q9 7 5 7T0 11',
	7: 'M0 0H10L3 16',
	8: 'M5 7.500Q0 6 1 3 2 0 5 0t4 3Q10 6 5 7.500 0 9 0 12q1 4 5 4t5-4Q10 9 5 7.500Z',
	9: 'M2 16Q10 12 10 5 9 0 5 0T0 5q1 4 5 4t5-4'
};
/** Number centred on x, its top at y; each digit is 10 by 16 units before scaling. */
export const number = (text, x, y, scale, color, width = 3.4) =>
	g(
		`translate(${x - ((text.length * 14 - 4) * scale) / 2} ${y}) scale(${scale})`,
		...[...text].map((digit, index) => g(`translate(${index * 14} 0)`, l(DIGITS[digit], width, color)))
	);

export const bowl = (fill, broth, ...toppings) =>
	p('M6 32h52q-1 20-16 26H22Q7 52 6 32Z', fill) +
	e(32, 32, 26, 9, broth) +
	toppings.join('') +
	l('M12 40q3 9 9 13', 3, SHINE);
export const noodles = (color = W) =>
	l('M13 32q5-5 9.500 0t9.500 0 9.500 0 9.500 0M17 36q5-4 9 0t9 0 9-1', 2.6, color);
export const plate = (...food) => e(32, 45, 29, 12, W) + e(32, 44, 21, 7, '#e9e2d2') + food.join('');
export const glass = (fill, ...inside) =>
	p('M15 16h34l-5 43H20Z', fill) + inside.join('') + l('M20 23l3 27', 3, SHINE);
export const pole = (x = 13) => s(`M${x} 6v54`, 2, A);
export const flag = (fill = R, extra = '') =>
	pole() + p('M15 9q11-6 22 0t22 0v26q-11 6-22 0t-22 0Z', fill) + extra;
export const waves = (y, color = B) =>
	p(`M2 ${y}q5-5 10 0t10 0 10 0 10 0 10 0 10 0V62H2Z`, color) +
	l(`M10 ${y + 8}q5-4 10 0M34 ${y + 8}q5-4 10 0`, 2.4, W);
export const hill = (fill, d = 'M2 60Q14 30 30 38 46 22 62 60Z') => p(d, fill);
/** Petals around a middle. */
export const flower = (x, y, size, petal, middle = Y, petals = 5, turn = 0) =>
	repeat(petals, (index) => {
		const [px, py] = polar(x, y, size * 0.62, turn + (index * 360) / petals).split(' ');
		return e(
			+px,
			+py,
			+(size * (petals > 6 ? 0.22 : 0.36)).toFixed(1),
			+(size * 0.46).toFixed(1),
			petal,
			turn + (index * 360) / petals
		);
	}) + c(x, y, size * 0.26, middle);
export const leaf = (x, y, size, turn, fill = G) =>
	g(
		`translate(${x} ${y}) rotate(${turn}) scale(${size})`,
		`<path d="M0 0Q8-9 20 0 8 9 0 0Z" fill="${fill}" stroke-width="${(2.6 / size).toFixed(1)}"/>`
	);
export const lotus = (fill = K) =>
	p(
		'M32 50Q8 52 3 34q10-3 17 3-6-11-1-19 8 4 11 12 0-12 2-20 2 8 2 20 3-8 11-12 5 8-1 19 7-6 17-3-5 18-29 16Z',
		fill
	) +
	p('M32 50q-11-12 0-32 11 20 0 32Z', '#ffc4d5') +
	l('M20 37q3 9 12 13 9-4 12-13', 2.2);
export const lantern = (fill = R) =>
	s('M32 2v8', 0.8, A) +
	s('M27 52v8M32 52v10M37 52v8', 0.8, Y) +
	e(32, 31, 23, 18, fill) +
	l('M32 13v36M22 15q-9 16 0 32M42 15q9 16 0 32', 1.8, Y) +
	r(23, 9, 18, 6, 2, Y) +
	r(23, 47, 18, 6, 2, Y);
export const flame = (x, y, size) =>
	g(
		`translate(${x} ${y}) scale(${size})`,
		`<path d="M0-22Q2-10 9-4 16 4 11 14 6 20 0 20T-11 14Q-16 4-7-5-5 0-3 0-6-12 0-22Z" fill="${O}" stroke-width="${(2.6 / size).toFixed(1)}"/>`,
		flat('M0 0q7 7 5 13-2 5-5 5t-5-5Q-7 7 0 0Z', Y)
	);
export const book = (x, y, w, h, fill) => r(x, y, w, h, 2, fill) + l(`M${x + 5} ${y}v${h}`, 2, W);
export const bamboo = (x, top, bottom, color = G) =>
	s(`M${x} ${top}V${bottom}`, 4, color) +
	repeat(Math.floor((bottom - top) / 13), (i) => l(`M${x - 4} ${top + 9 + i * 13}h8`, 2));
export const conical = (x, y, size = 1) =>
	g(
		`translate(${x} ${y}) scale(${size})`,
		p('M0-13 24 8Q0 16-24 8Z', '#f3dca0'),
		l('M-13 1Q0 6 13 1M0-13V11', 1.6, M)
	);
export const ball = (x, y, radius) =>
	c(x, y, radius, W) +
	p(burst(x, y, radius * 0.4, radius * 0.33, 5), INK) +
	repeat(5, (i) => l(`M${polar(x, y, radius * 0.4, i * 72)}L${polar(x, y, radius * 0.95, i * 72)}`, 2));
/** Animal heads face the viewer and are centred on 32 34. */
export const buffalo = (fill = '#6f7a86') =>
	p('M18 22Q2 22 3 6q6 10 18 9Z', S) +
	p('M46 22q16 0 15-16-6 10-18 9Z', S) +
	e(10, 30, 8, 4.5, fill, 14) +
	e(54, 30, 8, 4.5, fill, -14) +
	p('M16 26q0-12 16-12t16 12q1 10-4 19-3 13-12 13t-12-13q-5-9-4-19Z', fill) +
	dot(24, 31, 2.4, W) +
	dot(40, 31, 2.4, W) +
	dot(24, 31.5, 1.5) +
	dot(40, 31.5, 1.5) +
	e(32, 49, 11, 7, '#a9b2bc') +
	dot(28, 48, 1.7) +
	dot(36, 48, 1.7);
export const horse = (fill = M, mane = D) =>
	p('M20 60Q16 38 24 24L22 8l11 7q13 5 19 24 4 7-2 11-6 3-11-2-7-3-8 12Z', fill) +
	p('M22 8Q8 20 9 60h11Q16 38 24 24Z', mane) +
	dot(36, 26, 2.4) +
	dot(48, 44, 1.8) +
	l('M41 50q4 0 7-2', 2);
export const elephant = (fill = S) =>
	p('M14 14Q0 14 2 32q2 12 13 12Z', fill) +
	p('M50 14q14 0 12 18-2 12-13 12Z', fill) +
	p('M14 26q0-18 18-18t18 18q0 12-8 16-2 4-2 12 4 2 8-2l4 4q-8 9-16 4-4-4-4-12t0-10-10-2q-8-2-8-10Z', fill) +
	dot(23, 25, 2.4) +
	dot(41, 25, 2.4) +
	s('M20 42v7', 1.6, W);
export const fish = (fill, tail = fill, scales = W) =>
	p('M43 33 61 18v30Z', tail) +
	p('M3 33Q12 15 30 16q14 2 20 17-6 15-20 17Q12 51 3 33Z', fill) +
	l('M30 25q4 3 0 6M38 27q4 3 0 6M31 36q4 3 0 6', 2.2, scales) +
	c(15, 29, 4.2, W) +
	dot(15, 29.5, 2) +
	l('M5 37q4 2 7 0', 2.2);
export const cat = (fill) =>
	p('M11 30 9 7l15 9h16L55 7l-2 23q4 27-21 27T11 30Z', fill) +
	dot(22, 33, 3) +
	dot(42, 33, 3) +
	p('M29 40h6l-3 4Z', K) +
	l('M26 47q3 3 6-1 3 4 6 1', 2.2) +
	l('M4 38l10 2M4 46l10-1M60 38l-10 2M60 46l-10-1', 2);
export const boat = (y, fill = M) => p(`M4 ${y}q28 10 56 0l-8 13H13Z`, fill);
export const pagoda = (roof = R) =>
	r(18, 44, 28, 14, 1, W) +
	p('M8 45q24-3 48 0l-9-11H17Z', roof) +
	r(22, 24, 20, 11, 1, W) +
	p('M13 26q19-3 38 0l-8-10H21Z', roof) +
	p('M22 17l10-12 10 12Z', roof) +
	r(28, 48, 8, 10, 1, M);
export const face = (skin, ...parts) => c(32, 34, 23, skin) + parts.join('');
export const spark = (x, y, color = Y) => l(`M${x} ${y - 6}v12M${x - 6} ${y}h12`, 2.6, color);
export { star };
