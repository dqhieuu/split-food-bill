// Dev helper: bundle once and render a handful of still frames for review.
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'out', 'stills');
await mkdir(outDir, { recursive: true });

const frames = process.argv
	.slice(2)
	.filter((arg) => /^\d+$/.test(arg))
	.map(Number);
const targets = frames.length ? frames : [110, 268, 441, 634, 827, 1000, 1208, 1396, 1549, 1707];

const bundled = await bundle({
	entryPoint: path.join(root, 'src/index.ts'),
	publicDir: path.join(root, 'public')
});
const composition = await selectComposition({ serveUrl: bundled, id: 'Recap2026' });

for (const frame of targets) {
	const output = path.join(outDir, `frame-${String(frame).padStart(4, '0')}.png`);
	await renderStill({
		composition,
		serveUrl: bundled,
		output,
		frame,
		imageFormat: 'png'
	});
	console.log(`still ${frame} -> ${path.relative(root, output)}`);
}
