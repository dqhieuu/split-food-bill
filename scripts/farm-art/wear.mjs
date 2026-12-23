/** Clothes for the dogs by style id. Hats are 64 by 48 and sit with their lower third on the head; collars are 64 by 32. */
import { C, at, bone, box, c, dot, e, flat, g, l, p, r, repeat, s } from './kit.mjs';
import { flower } from '../badge-art/props.mjs';
import { star } from '../badge-art/pen.mjs';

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
export const HATS = {
	'non-la': p('M32 6 62 38Q32 50 2 38Z', '#f3dca0') + l('M18 21q14 7 28 0M10 30q22 9 44 0M32 6V44', 1.8, M),
	'mu-tai-beo':
		p('M2 38Q14 26 14 28 16 8 32 8T50 28Q50 26 62 38 50 46 32 46T2 38Z', '#7f8f4e') +
		l('M14 29q18 8 36 0', 2.6, '#4c582c') +
		star(32, 20, 6, Y),
	'mu-len':
		c(32, 7, 7, W) +
		p('M10 38Q8 12 32 12T54 38Z', T) +
		l('M20 17q-3 9-3 18M32 13v22M44 17q3 9 3 18', 2, '#26807a') +
		r(6, 33, 52, 11, 5, W) +
		l('M16 34v9M26 34v9M36 34v9M46 34v9', 1.8, S),
	'mu-luoi-trai':
		p('M12 36Q12 12 34 12T54 36Z', R) +
		p('M12 36Q-6 38 2 44 24 46 40 36Z', '#a32a30') +
		l('M34 13q-6 10-4 22', 2) +
		c(34, 12, 3, W) +
		bone(42, 26, 0.45, 0),
	'non-bao-hiem':
		p('M8 36Q6 8 32 8T56 36Z', Y) +
		r(4, 33, 56, 8, 4, Y) +
		p('M27 8h10v26H27Z', '#ffe08a') +
		l('M15 22q3-8 9-10', 3, '#ffffffaa') +
		l('M12 41l4 7M52 41l-4 7', 2.4),
	'mu-dau-bep':
		p('M14 26Q0 24 4 12 10 2 20 6 32-4 44 6 56 2 60 12 62 24 50 26V42H14Z', W) +
		l('M14 34H50M24 14v12M34 12v14M43 14v12', 2, S),
	'khan-dong':
		p('M6 38Q4 16 32 16T58 38Q50 44 32 34 14 44 6 38Z', '#2f5fa8') +
		l('M8 32Q14 20 32 22T56 32M10 37q8-9 22-8t22 8', 2.2, Y) +
		p('M32 34 26 26 32 18 38 26Z', Y),
	'mu-phu-thuy':
		p('M14 36 28 6Q38-4 48 4L40 10 50 36Z', P) +
		e(32, 38, 30, 7, P) +
		p('M16 32q16 6 33 0l1 5q-18 6-36 0Z', O) +
		r(28, 31, 9, 8, 1, Y) +
		star(34, 20, 5, Y),
	'vuong-mien':
		p('M8 42 4 14 18 26 32 6 46 26 60 14 56 42Q32 48 8 42Z', Y) +
		c(4, 12, 3.4, R) +
		c(32, 6, 4, B) +
		c(60, 12, 3.4, R) +
		dot(20, 36, 2.8, R) +
		dot(32, 38, 3.2, T) +
		dot(44, 36, 2.8, R)
};
const band = (color, width = 6) => s('M4 8Q32 26 60 8', width, color);
export const COLLARS = {
	'vong-da': band(M) + r(27, 13, 10, 9, 2, S) + dot(14, 13, 1.4, Y) + dot(50, 13, 1.4, Y),
	'vong-chuong': band(R) + c(32, 23, 7, Y) + l('M26 23h12M32 24v5', 2),
	'khan-ran':
		p('M2 6Q32 22 62 6L58 14 34 32H28L6 14Z', W) +
		l('M10 10l24 20M22 13l14 15M36 13 24 28M50 11 32 30M8 13q24 13 48 0M16 20q16 8 32 0', 1.8, D),
	'no-buom': band(D, 3) + p('M32 18 14 8V30ZM32 18 50 8V30Z', R) + r(27, 13, 10, 10, 3, '#a32a30'),
	'vong-hoa':
		l('M4 8Q32 28 60 8', 5) +
		l('M4 8Q32 28 60 8', 2.4, G) +
		[
			[6, 9, K],
			[18, 15, Y],
			[32, 18, R],
			[46, 15, W],
			[58, 9, P]
		]
			.map(([x, y, f]) => flower(x, y, 7, f, f === Y ? O : Y))
			.join(''),
	'vong-dinh':
		[
			[8, 11],
			[20, 16],
			[32, 18],
			[44, 16],
			[56, 11]
		]
			.map(([x, y]) => p(`M${x - 4} ${y}l4 13 4-13Z`, S))
			.join('') + band(D),
	'day-chuyen-vang':
		l('M4 6Q32 28 60 6', 8.4) +
		`<path d="M4 6Q32 28 60 6" fill="none" stroke="${Y}" stroke-width="4.500" stroke-dasharray="5 3"/>` +
		c(32, 24, 7.5, Y) +
		bone(32, 24, 0.36)
};
