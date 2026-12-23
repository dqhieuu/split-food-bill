/** Brushes for the achievement badges: one heavy ink line and flat colour, the same hand as the gacha cards. */
export const INK = '#17120f';
export const C = {
	white: '#fffaf0',
	red: '#e5484d',
	orange: '#f5853f',
	yellow: '#ffc83d',
	green: '#56b368',
	teal: '#43bdb3',
	blue: '#5aa2e6',
	navy: '#33467f',
	purple: '#9a6bdc',
	pink: '#f794b4',
	brown: '#a3633a',
	tan: '#edbb80',
	grey: '#bcc4ce',
	dark: '#453c36'
};
const n = (value) => +value.toFixed(1);

/** Closed shape. The line comes from the group around every drawing, so shapes only carry their colour. */
export const p = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
export const c = (x, y, r, fill) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"/>`;
export const e = (x, y, rx, ry, fill, turn = 0) =>
	`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${rx}" ry="${ry}" fill="${fill}"${turn ? ` transform="rotate(${turn} ${n(x)} ${n(y)})"` : ''}/>`;
export const r = (x, y, w, h, radius, fill, turn = 0) =>
	`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"${turn ? ` transform="rotate(${turn} ${x + w / 2} ${y + h / 2})"` : ''}/>`;
/** Bare line, ink unless told otherwise. */
export const l = (d, width = 2.6, color = INK) =>
	`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
/** Coloured stick with an ink edge. */
export const s = (d, width, color) => l(d, width + 4.4) + l(d, width, color);
/** Solid ink or colour without an edge. */
export const dot = (x, y, radius = 2, color = INK) =>
	`<circle cx="${n(x)}" cy="${n(y)}" r="${radius}" fill="${color}" stroke="none"/>`;
export const flat = (d, fill) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
export const g = (transform, ...parts) => `<g transform="${transform}">${parts.join('')}</g>`;
const at = (x, y, radius, degrees) => {
	const t = (degrees * Math.PI) / 180;
	return `${n(x + radius * Math.sin(t))} ${n(y - radius * Math.cos(t))}`;
};
/** Points alternate between two radii: stars, bursts, cogs. */
export const burst = (x, y, outer, inner, points, turn = 0) =>
	`M${Array.from({ length: points * 2 }, (_, i) => at(x, y, i % 2 ? inner : outer, turn + (i * 180) / points)).join('L')}Z`;
export const star = (x, y, radius, fill, turn = 0) => p(burst(x, y, radius, radius * 0.48, 5, turn), fill);
/** Four-pointed glint. */
export const glint = (x, y, radius, fill = C.white) => p(burst(x, y, radius, radius * 0.34, 4), fill);
export const heart = (x, y, size, fill) =>
	g(
		`translate(${n(x)} ${n(y)}) scale(${size})`,
		`<path d="M0 22Q-26 4-24-10-20-22-10-20-3-19 0-12 3-19 10-20 20-22 24-10 26 4 0 22Z" fill="${fill}" stroke-width="${n(2.6 / size)}"/>`
	);
export const wedge = (x, y, radius, from, to, fill) =>
	p(`M${x} ${y}L${at(x, y, radius, from)}A${radius} ${radius} 0 0 1 ${at(x, y, radius, to)}Z`, fill);
export const polar = at;
/** A dog's head about 40 units wide, centred on 0 0. */
export const dog = (fill = C.white) =>
	p('M-17-6-21-23-6-16Z', fill) +
	p('M17-6 21-23 6-16Z', fill) +
	e(0, 2, 20, 17, fill) +
	dot(-8, -1, 2.4) +
	dot(8, -1, 2.4) +
	`<ellipse cx="0" cy="6" rx="3.6" ry="2.6" fill="${INK}" stroke="none"/>` +
	l('M0 8v3M-6 11q3 4 6 0 3 4 6 0', 2.2);
export const smile = (x, y, radius, fill) =>
	c(x, y, radius, fill) +
	dot(x - radius * 0.36, y - radius * 0.15, 1.9) +
	dot(x + radius * 0.36, y - radius * 0.15, 1.9) +
	l(
		`M${n(x - radius * 0.42)} ${n(y + radius * 0.28)}q${n(radius * 0.42)} ${n(radius * 0.42)} ${n(radius * 0.84)} 0`,
		2.3
	);
export const steam = (x, y) => l(`M${x} ${y}q-4-4 0-7t0-7`, 2.4, C.white);
