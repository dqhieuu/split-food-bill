/**
 * Draws the farm into SVG files: node --import tsx scripts/farm-art/build.mjs
 * One file per era with a sky, the ground, each prop and its night lights as separate groups. The scene picks them with
 * <use>, so only the era on screen is fetched and no drawing sits in the JavaScript.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { COMMON_ITEMS, EPIC_ITEMS, ODD_ITEMS, RARE_ITEMS } from '../../src/lib/domain/farm/types.ts';
import {
	COLLARS as COLLAR_LIST,
	HATS as HAT_LIST,
	WALLS as WALL_LIST
} from '../../src/lib/domain/farm/style.ts';
import { MAX_LEVEL } from '../../src/lib/domain/farm/config.ts';
import { LIT, propsAt } from '../../src/lib/components/farm/art.ts';
import { ISLAND } from '../../src/lib/components/farm/island.ts';
import { INK } from '../badge-art/pen.mjs';
import { island } from './island.mjs';
import { ITEMS } from './items.mjs';
import { WALLS, WALL_LIGHTS } from './walls.mjs';
import { COLLARS, HATS } from './wear.mjs';

const folder = new URL('../../static/farm/', import.meta.url);
await mkdir(folder, { recursive: true });
const line = `stroke="${INK}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"`;
/** One decimal is plenty on this sheet, except for scales. */
const tidy = (svg) =>
	svg
		.replace(/scale\([^)]*\)|\d*\.\d+/g, (part) =>
			part.startsWith('scale') ? part : String(+(+part).toFixed(1))
		)
		.replace(/ stroke="none"\/>/g, ' stroke="none"/>');
const group = (id, body) => `<g id="${id}" ${line}>${body}</g>`;
async function save(name, parts, picture) {
	const svg = tidy(
		picture ?? `<svg xmlns="http://www.w3.org/2000/svg"><defs>${parts.join('\n')}</defs></svg>\n`
	);
	await writeFile(fileURLToPath(new URL(`${name}.svg`, folder)), svg);
	console.log(name, (svg.length / 1024).toFixed(1), 'KB');
	return svg.length;
}
const symbols = (drawings, width, height) =>
	Object.entries(drawings).map(
		([id, body]) =>
			`<symbol id="${id}" viewBox="0 0 ${width} ${height}" overflow="visible"><g ${line}>${body}</g></symbol>`
	);
const items = [...COMMON_ITEMS, ...ODD_ITEMS, ...RARE_ITEMS, ...EPIC_ITEMS].map((id) => ({ id }));
for (const [drawings, list] of [
	[ITEMS, items],
	[HATS, HAT_LIST],
	[COLLARS, COLLAR_LIST],
	[WALLS, WALL_LIST]
])
	for (const { id } of list) if (!drawings[id]) throw new Error(`no drawing for ${id}`);

/** A little air on every side, so no ink line is cut off by the edge of its sheet. */
const roomy = (drawings) =>
	Object.fromEntries(
		Object.entries(drawings).map(([id, body]) => [
			id,
			`<g transform="translate(3.2 3.2) scale(0.9)">${body}</g>`
		])
	);

let total = 0;
for (let era = 1; era <= 8; era++) {
	const art = await import(`./era-${era}.mjs`);
	const levels = propsAt(MAX_LEVEL, era);
	const lit = levels.filter((level) => LIT.has(level));
	if (String(Object.keys(art.PROPS)) !== String(levels.toSorted((a, b) => a - b)))
		throw new Error(`era ${era}: wrong props`);
	if (String(Object.keys(art.LIGHTS)) !== String(lit.toSorted((a, b) => a - b)))
		throw new Error(`era ${era}: LIT in art.ts does not match its lights`);
	total += await save(`era-${era}`, [
		group('sky', art.SKY),
		group('land', art.LAND),
		group('back', art.BACK),
		...Object.entries(art.PROPS).map(([level, body]) => group(`p${level}`, body)),
		group('night', art.NIGHT),
		...Object.entries(art.LIGHTS).map(([level, body]) => group(`n${level}`, body))
	]);
}
for (let era = 1; era <= 8; era++) {
	const { ground, parts } = island(era);
	total += await save(
		`ground-${era}`,
		[],
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ISLAND.width} ${ISLAND.height}">${group('ground', ground)}</svg>\n`
	);
	total += await save(
		`island-${era}`,
		parts.map(([id, body]) => group(id, body))
	);
}
total += await save('items', symbols(roomy(ITEMS), 64, 64));
total += await save('wear', [...symbols(HATS, 64, 48), ...symbols(COLLARS, 64, 32)]);
total += await save(
	'walls',
	Object.entries({ ...WALLS, ...WALL_LIGHTS }).map(([id, body]) => group(id, body))
);
console.log((total / 1024).toFixed(1), 'KB in all');
