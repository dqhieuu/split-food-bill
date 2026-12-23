/**
 * Draws the achievement badges into SVG files of symbols: node --import tsx scripts/badge-art/build.mjs
 * There is one file for the frames and one per group. The app shows them with <use>, so the drawings stay out of the
 * JavaScript and a page only fetches the groups it shows.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ACHIEVEMENTS, GROUPS } from '../../src/lib/domain/achievement-list.ts';
import { BEHIND, FRONT, frameOf } from './frames.mjs';
import { DAYS } from './icons-days.mjs';
import { LAND } from './icons-land.mjs';
import { TASTE } from './icons-taste.mjs';
import { ICONS as FIRST } from './icons.mjs';
import { INK } from './pen.mjs';

const ICONS = { ...FIRST, ...DAYS, ...LAND, ...TASTE };
const missing = ACHIEVEMENTS.filter(({ id }) => !ICONS[id]).map(({ id }) => id);
const unused = Object.keys(ICONS).filter((id) => !ACHIEVEMENTS.some((item) => item.id === id));
if (missing.length || unused.length) {
	const problem = `${missing.length} missing: ${missing.join(' ')}\nunused: ${unused.join(' ')}`;
	if (!process.argv.includes('--partial')) throw new Error(problem);
	console.warn(problem);
}

const line = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
const symbol = (id, size, body) =>
	`<symbol id="${id}" viewBox="0 0 ${size} ${size}" overflow="visible"><g ${line}>${body}</g></symbol>`;
/** Decimals beyond the first are invisible at any size the app uses. */
const tidy = (svg) => svg.replace(/(\.\d)\d+/g, '$1').replace(/\.0(?=\D)/g, '');

const folder = new URL('../../static/badges/', import.meta.url);
await mkdir(folder, { recursive: true });
async function save(name, symbols) {
	const svg = tidy(`<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('\n')}</svg>\n`);
	await writeFile(fileURLToPath(new URL(`${name}.svg`, folder)), svg);
	return svg.length;
}
let total = await save('frames', [
	...Object.entries(BEHIND).flatMap(([tier, body]) => (body ? symbol(`behind-${tier}`, 120, body) : [])),
	...Object.entries(FRONT).map(([tier, body]) => symbol(`front-${tier}`, 120, body)),
	...GROUPS.map(({ id }) => symbol(`frame-${id}`, 120, frameOf(id)))
]);
for (const { id: group } of GROUPS)
	total += await save(
		group,
		ACHIEVEMENTS.filter((item) => item.group === group && ICONS[item.id]).map(({ id }) =>
			symbol(id, 64, ICONS[id])
		)
	);
console.log(`${ACHIEVEMENTS.length} badges in ${GROUPS.length + 1} files, ${(total / 1024).toFixed(1)} KB`);
