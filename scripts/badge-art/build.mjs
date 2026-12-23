/**
 * Draws every achievement badge into one SVG file of symbols: node --import tsx scripts/badge-art/build.mjs
 * The app shows them with <use>, so the drawings stay out of the JavaScript and are only fetched where badges appear.
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ACHIEVEMENTS } from '../../src/lib/domain/achievement-list.ts';
import { BEHIND, FRONT, GROUPS, frameOf } from './frames.mjs';
import { ICONS } from './icons.mjs';
import { INK } from './pen.mjs';

const missing = ACHIEVEMENTS.filter(({ id }) => !ICONS[id]).map(({ id }) => id);
const unused = Object.keys(ICONS).filter((id) => !ACHIEVEMENTS.some((item) => item.id === id));
if (missing.length || unused.length) throw new Error(`missing: ${missing} unused: ${unused}`);

const line = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
const symbol = (id, size, body) =>
	`<symbol id="${id}" viewBox="0 0 ${size} ${size}" overflow="visible"><g ${line}>${body}</g></symbol>`;
const parts = [
	...Object.entries(BEHIND).flatMap(([tier, body]) => (body ? symbol(`behind-${tier}`, 120, body) : [])),
	...Object.entries(FRONT).map(([tier, body]) => symbol(`front-${tier}`, 120, body)),
	...GROUPS.map((group) => symbol(`frame-${group}`, 120, frameOf(group))),
	...ACHIEVEMENTS.map(({ id }) => symbol(id, 64, ICONS[id]))
];
const file = fileURLToPath(new URL('../../static/badges/badges.svg', import.meta.url));
const svg = `<svg xmlns="http://www.w3.org/2000/svg">${parts.join('\n')}</svg>\n`;
await writeFile(file, svg);
console.log(`${ACHIEVEMENTS.length} badges, ${(svg.length / 1024).toFixed(1)} KB`);
