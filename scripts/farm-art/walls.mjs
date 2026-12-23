/** Views the whole group unlocks at the village temple. They stand between the hills and the farm, their ground near y 226. */
import { C, at, bush, c, dot, e, flat, g, glow, l, p, r, repeat, s, shade, spot } from './kit.mjs';
import { bamboo } from '../badge-art/props.mjs';

const {
	white: W,
	red: R,
	orange: O,
	yellow: Y,
	green: G,
	teal: T,
	blue: B,
	pink: K,
	brown: M,
	tan: A,
	grey: S,
	dark: D,
	purple: P
} = C;
/** One leaning cane with a few leaves. */
const cane = (x, height, lean, color = '#7fb554') =>
	g(
		`translate(${x} 228)`,
		s(`M0 0Q${lean * 0.3} ${-height * 0.6} ${lean} ${-height}`, 4, color),
		l(
			repeat(Math.floor(height / 26), (i) => {
				const y = (14 + i * 26) / height;
				// where the bent cane is at this height
				const t = y < 1 ? (Math.sqrt(1.44 - 0.8 * y) - 1.2) / -0.4 : 1;
				return `M${(0.6 * t * (1 - t) * lean + t * t * lean - 3).toFixed(1)} ${-14 - i * 26}h6`;
			}),
			1.6
		),
		g(
			`translate(${lean} ${-height})`,
			p('M0 6Q-26-8-34 8-16 14 0 6 26-10 36 6 18 14 0 6Z', G),
			p('M0 6Q-14-20-6-28 6-16 0 6Z', '#8fcf74')
		),
		g(`translate(${lean * 0.5} ${-height * 0.62})`, p('M0 0Q16-16 28-8 18 4 0 0Z', G))
	);
const roof = (x1, x2, top, bottom, inset, fill = '#c9553a') =>
	p(
		`M${x1 - 16} ${bottom - 14}Q${x1 + 4} ${bottom - 6} ${x1 + inset} ${top}H${x2 - inset}Q${x2 - 4} ${bottom - 6} ${x2 + 16} ${bottom - 14}L${x2} ${bottom + 4}H${x1}Z`,
		fill
	);
const lamp = (x, y, k, color) =>
	at(
		x,
		y,
		k,
		spot(0, 4, 26, 26, `${color}44`),
		p('M-11-14Q0-19 11-14L14 12Q0 18-14 12Z', color),
		flat('M-5 12Q-6 2 0-4 6 2 5 12Z', '#fff3b0')
	);
const float = (x, y, k, color) =>
	at(
		x,
		y,
		k,
		spot(0, 0, 24, 9, `${color}55`),
		p('M-16 0Q-14-12-6-6 0-18 6-6 14-12 16 0 8 8 0 8T-16 0Z', color),
		flat('M-3-2Q-4-10 0-14 4-10 3-2Z', '#fff3b0')
	);
const flags = (x1, x2, y, sag) => {
	const mid = (x1 + x2) / 2;
	const count = Math.round((x2 - x1) / 24);
	return (
		l(`M${x1} ${y}Q${mid} ${y + sag * 2} ${x2} ${y}`, 1.8) +
		repeat(count, (i) => {
			const t = (i + 0.5) / count;
			const x = x1 + (x2 - x1) * t;
			const fy = y + sag * 4 * t * (1 - t);
			return p(`M${(x - 7).toFixed(1)} ${fy.toFixed(1)}h14l-7 15Z`, [R, Y, B, G, K][i % 5]);
		})
	);
};
/** Five-coloured festival flag on a pole. */
const festive = (x, y, size) =>
	at(
		x,
		y,
		size,
		s('M0 0V-100', 2.6, A),
		p(
			'M2-98 9-94 16-98 23-94 30-98 37-94 41-98 38-90 42-82 38-74 42-66 38-59 41-54 34-57 27-53 20-57 13-53 2-55Z',
			G
		),
		flat('M4-92H35V-60H4Z', B) +
			flat('M4-88H31V-64H4Z', W) +
			flat('M4-84H27V-68H4Z', Y) +
			flat('M4-80H22V-72H4Z', R)
	);
const LAMPS = [
	[40, 44, 1, O],
	[110, 92, 0.8, Y],
	[166, 36, 0.7, O],
	[412, 60, 0.9, Y],
	[520, 34, 0.8, O],
	[576, 90, 1, Y],
	[618, 40, 0.6, O]
];

export const WALLS = {
	'luy-tre':
		flat('M0 226Q160 214 320 222T640 220V236H0Z', '#7fb554') +
		cane(12, 150, 26) +
		cane(34, 176, -14) +
		cane(58, 138, 20, '#96c766') +
		cane(82, 164, 10) +
		cane(106, 120, -18, '#96c766') +
		cane(130, 108, 16) +
		cane(420, 116, -14) +
		cane(444, 146, 14, '#96c766') +
		cane(470, 168, -20) +
		cane(498, 136, 12) +
		cane(524, 172, 22, '#96c766') +
		cane(552, 148, -16) +
		cane(580, 178, 14) +
		cane(606, 140, -18, '#96c766') +
		cane(630, 166, 8) +
		bush(24, 232, 0.8) +
		bush(92, 232, 0.7) +
		bush(456, 230, 0.8) +
		bush(532, 230, 0.7) +
		bush(610, 230, 0.9),
	'cay-da-gieng-nuoc':
		p('M34 228q12-34 4-82h44q-4 48 14 82l-18-6-10 6-12-7-10 7Z', '#8d6b4c') +
		l('M50 160q3 30-2 56M66 156q-2 34 4 58', 2.4, '#5d4530') +
		p(
			'M-20 150Q-34 116-4 104-6 66 34 66 60 36 92 60 134 52 138 92 166 108 146 138 130 158 104 146 84 166 58 152 28 170 12 152-8 160-20 150Z',
			'#4f9a56'
		) +
		l('M10 154v44M28 160v30M104 148v52M122 146v34M88 154v26', 2.2, '#8d6b4c') +
		l('M20 100q10-10 22-4M74 84q12-8 22 0M44 126q12-8 22 0M104 116q10-8 20 0', 2.6, '#357a42') +
		shade(476, 232, 40, 6) +
		p('M440 206h72l-4 24h-64Z', '#b8b2a4') +
		e(476, 206, 36, 9, '#cfc9ba') +
		e(476, 206, 26, 6, '#4b6f80') +
		l('M446 216h20M474 220h24M456 224h16', 2, '#8a8476') +
		s('M446 202V160M506 202V160M440 162H512', 3.4, M) +
		l('M476 164v26', 2) +
		p('M468 188h16l-2 13h-12Z', M) +
		at(
			580,
			228,
			1,
			p('M-26 0V-46H26V0Z', '#f0dfb8'),
			p('M-38-44Q-22-48-18-66H18Q22-48 38-44Z', '#c9553a'),
			r(-8, -28, 16, 28, 1, '#5d2f22'),
			l('M0-28V0', 2, Y)
		),
	'hoi-lang':
		flags(-10, 206, 56, 14) +
		flags(206, 420, 56, 12) +
		flags(420, 650, 56, 14) +
		festive(24, 232, 1.25) +
		festive(92, 232, 1) +
		festive(430, 230, 1) +
		festive(610, 230, 1.2) +
		at(
			500,
			228,
			1,
			p('M-34 0V-34H34V0Z', '#e9c98c'),
			p('M-42-32H42L34-54H-34Z', R),
			l('M-20-54l-3 22M-7-54v22M7-54v22M20-54l3 22', 5, W),
			c(-16, -16, 7, O),
			c(2, -16, 7, G),
			c(20, -16, 7, K)
		) +
		at(
			128,
			226,
			0.7,
			s('M-16 0-10-14M16 0 10-14', 3, M),
			p('M-20-40q-4 16 0 28 20 10 40 0 4-12 0-28Z', R),
			e(0, -40, 20, 7, '#fbe3c0')
		),
	'dem-hoa-dang':
		flat('M0 0H640V236H0Z', '#3b2f7890') +
		flat('M0 196Q200 186 640 194V236H0Z', '#4a6fb0') +
		l('M30 206h60M160 214h70M420 208h60M540 216h70', 2, '#a9c4f0') +
		LAMPS.map((one) => lamp(...one)).join('') +
		float(50, 212, 0.9, K) +
		float(104, 204, 0.7, W) +
		float(144, 220, 0.8, Y) +
		float(410, 214, 0.8, K) +
		float(456, 222, 0.9, W) +
		float(510, 206, 0.7, Y) +
		float(560, 220, 0.9, K) +
		float(618, 210, 0.8, W),
	'dinh-vang':
		p('M-20 230V180H146V230Z', '#a8323a') +
		roof(-20, 146, 118, 176, 34, Y) +
		l('M20 122l-14 50M42 122l-6 50M64 122v50M86 122l6 50M108 122l14 50', 2, '#b57812') +
		r(12, 108, 104, 12, 5, '#d99316') +
		[-4, 28, 60, 92, 124]
			.map((x) => r(x, 180, 10, 50, 1, R) + l(`M${x + 2} 190q6 5 0 12t0 12`, 1.6, Y))
			.join('') +
		p('M424 230V184H660V230Z', '#a8323a') +
		roof(424, 660, 126, 180, 38, Y) +
		l('M476 130l-14 46M502 130l-8 46M528 130l-3 46M554 130l3 46M580 130l8 46M606 130l14 46', 2, '#b57812') +
		r(458, 116, 170, 12, 5, '#d99316') +
		c(543, 106, 9, R) +
		l('M543 92v-6M531 97l-4-5M555 97l4-5', 2.6, O) +
		[430, 468, 506, 570, 608]
			.map((x) => r(x, 184, 10, 46, 1, R) + l(`M${x + 2} 193q6 5 0 12t0 12`, 1.6, Y))
			.join('')
};
/** Lights of a view that stay bright over the dark. */
export const WALL_LIGHTS = { 'dem-hoa-dang-light': LAMPS.map((one) => lamp(...one)).join('') };
