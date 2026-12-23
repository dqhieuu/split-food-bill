/** Level 67: nobody knows where this is. */
import {
	C,
	GLOW,
	at,
	bone,
	c,
	dot,
	e,
	flat,
	flip,
	g,
	glow,
	hen,
	l,
	p,
	r,
	repeat,
	s,
	shade,
	sky,
	spot,
	stars
} from './kit.mjs';
import { burst } from '../badge-art/pen.mjs';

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
const cyan = '#7ff2e6';

export const SKY =
	sky('#3a2470') +
	flat('M0 0H640V96Q480 150 330 104T0 128Z', '#2a1a58') +
	flat('M0 176Q160 130 320 172T640 150V260H0Z', '#5a3192') +
	stars(
		[24, 40, 5],
		[70, 100],
		[120, 26, 4],
		[168, 84, 5],
		[214, 34],
		[262, 66, 4],
		[404, 30, 5],
		[440, 96],
		[486, 40, 4],
		[534, 100, 5],
		[600, 30],
		[622, 84, 4],
		[340, 24],
		[30, 150, 4],
		[470, 148, 4],
		[590, 138]
	);
/** Where it all began, kept on an island in the sky. */
const island = (x, y, k, ...parts) =>
	at(
		x,
		y,
		k,
		p('M-46 0Q-40 20-18 24-12 42 0 48 10 38 14 26 40 22 48 0Z', '#8a5a38'),
		p('M-52 0Q-46-10 0-10T54 0Q48 9 24 6 10 14-4 7-30 12-52 0Z', G),
		...parts
	);
export const LAND = '';
export const BACK =
	// a planet with a ring
	c(548, 66, 30, O) +
	l('M522 54q24 10 50-4M520 74q30 10 56-2', 3, '#ffb27a') +
	`<path d="M512 78Q498 92 520 90 556 86 588 62 604 46 584 48" fill="none" stroke="#17120f" stroke-width="8.400"/><path d="M512 78Q498 92 520 90 556 86 588 62 604 46 584 48" fill="none" stroke="${K}" stroke-width="4"/>` +
	island(
		92,
		108,
		0.9,
		r(-20, -36, 40, 28, 1, '#a87443'),
		l('M-10-36v28M8-36v28', 1.6, '#5b4030'),
		r(-7, -26, 13, 18, 1, '#33241b'),
		p('M-30-34Q-20-60 0-62 22-60 32-34l-8 4-8-6-8 6-8-6-8 6-8-6-8 6Z', '#e3b95f'),
		hen(36, -3, 0.62, l('M-21-25h12', 5))
	) +
	at(206, 60, 1, l('M-54 14-24 5M-48 24-20 11', 3, cyan), bone(0, 0, 0.9, -18)) +
	at(452, 58, 1, l('M44-16 20-7', 3, K), bone(0, 0, 0.6, 24)) +
	// a floor of light
	flat('M0 214H640V440H0Z', '#7a3fb8') +
	flat('M0 214H640V222H0Z', '#c58bff') +
	flat(
		'M320 222H384L424 268H324ZM192 222H256L240 268H150ZM448 222H512L574 268H474ZM64 222H128L70 268H-20ZM240 268H324L330 330H214ZM424 268H524L586 330H458ZM70 268H150L98 330H-10ZM98 330H214L186 440H0V430ZM330 330H458L510 440H340ZM586 330H640V440H670Z',
		'#8f52d0'
	) +
	l(
		'M0 268H640M0 330H640M256 222 186 440M320 222 340 440M384 222 510 440M448 222 660 440M192 222 20 440M128 222-60 400M512 222 660 340',
		1.8,
		'#c58bff'
	) +
	// the way in is a ring of light
	shade(582, 294, 46, 7) +
	c(582, 244, 46, cyan) +
	c(582, 244, 37, '#2a1a58') +
	l('M582 222a22 22 0 1 1-20 14M582 234a10 10 0 1 0 9 8', 3, cyan) +
	r(548, 284, 68, 10, 3, P);

const DIGIT = {
	6: 'M46 0Q0 14 0 58 0 92 34 92 66 92 66 62 66 34 36 34 32 34 28 36 32 24 52 20ZM34 52q12 0 12 11T34 74 22 63 34 52Z',
	7: 'M0 0H68V18L36 92H10L42 24H0Z'
};
const big = (d, x, y, fill, side) =>
	g(
		`translate(${x} ${y})`,
		g('translate(7 6)', `<path d="${d}" fill="${side}" fill-rule="evenodd"/>`),
		`<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`
	);
/** A paw held out flat, as if weighing something. */
const paw = (x, y, fill) =>
	at(
		x,
		y,
		1,
		p('M-12 58Q-20 24-30 12-42 0-30-8-18-12-8 0-4-10 6-9 16-9 17 0 28-6 34 4 38 14 26 26 18 34 16 58Z', fill),
		e(2, 16, 12, 7, K),
		c(-26, -1, 5, K),
		c(4, -1, 4.5, K),
		c(25, 5, 4.5, K)
	);

export const PROPS = {
	67:
		shade(268, 300, 168, 11) +
		p('M112 298l12-22H412l12 22Z', '#5b2d82') +
		p('M140 276l10-20H386l10 20Z', P) +
		p('M172 256l8-18H356l8 18Z', '#c58bff') +
		l('M126 288H410M150 266H386', 3, cyan) +
		repeat(7, (i) => dot(196 + i * 24, 247, 3, Y)) +
		// light beams
		flat('M196 238 96 0H190ZM340 238 446 0H346Z', '#ffffff1f') +
		big(DIGIT[6], 192, 132, Y, O) +
		big(DIGIT[7], 276, 132, cyan, '#2b9a94') +
		r(133, 246, 28, 40, 2, R) +
		l('M133 268h28', 5, W) +
		r(379, 200, 28, 86, 2, R) +
		l('M379 222h28M379 242h28M379 262h28', 5, W) +
		paw(146, 196, A) +
		paw(392, 150, A) +
		l('M176 176l-6-12M146 168v-14M118 178l-8-10M392 122v-14M420 132l8-10M364 132l-8-10', 3.4, W) +
		p(burst(268, 104, 18, 8, 5), Y) +
		dot(262, 103, 1.8) +
		dot(274, 103, 1.8) +
		l('M264 108q4 4 8 0', 2)
};
export const NIGHT = '';
export const LIGHTS = {
	67:
		glow(268, 178, 96, '#ffd3f5') +
		big(DIGIT[6], 192, 132, '#ffe27a', '#ff9b4a') +
		big(DIGIT[7], 276, 132, '#a8fff5', '#2b9a94')
};
