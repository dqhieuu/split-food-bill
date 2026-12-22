#!/usr/bin/env node
/**
 * Generates the Japanese narrator clips for each recap scene with chibi-tts
 * (https://github.com/simulacra-inc/chibi-tts) and encodes them to MP3.
 *
 * Requirements:
 *   - a clone of chibi-tts with its uv environment installed (`uv sync`)
 *   - chibi-tts and chibi-yomi checkpoints plus chibi-yomi's words.tsv
 *   - ffmpeg on PATH
 *
 * Example:
 *   node scripts/make-narration.mjs \
 *     --chibi-dir ../../chibi-tts \
 *     --model ../../chibi-models/chibi-tts-small \
 *     --yomi ../../chibi-models/chibi-yomi-base \
 *     --yomi-words ../../chibi-models/words.tsv
 */
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const args = parseArgs(process.argv.slice(2));

const chibiDir = path.resolve(args['chibi-dir'] ?? process.env.CHIBI_TTS_DIR ?? '');
const model = path.resolve(args.model ?? process.env.CHIBI_TTS_MODEL ?? '');
const yomi = path.resolve(args.yomi ?? process.env.CHIBI_TTS_YOMI ?? '');
const yomiWords = path.resolve(args['yomi-words'] ?? process.env.CHIBI_TTS_WORDS ?? '');
if (!args['chibi-dir'] && !process.env.CHIBI_TTS_DIR)
	throw new Error('Pass --chibi-dir <chibi-tts checkout>');
if (!args.model && !process.env.CHIBI_TTS_MODEL) throw new Error('Pass --model <chibi-tts-small checkpoint>');
if (!args.yomi && !process.env.CHIBI_TTS_YOMI) throw new Error('Pass --yomi <chibi-yomi-base checkpoint>');
if (!args['yomi-words'] && !process.env.CHIBI_TTS_WORDS) throw new Error('Pass --yomi-words <words.tsv>');

const config = JSON.parse(await readFile(path.join(__dirname, 'narration.json'), 'utf8'));
const outStatic = path.resolve(projectRoot, '..', 'static', 'recap-2026', 'voice');
const outCli = path.join(projectRoot, 'public', 'voice');
const tmpDir = path.join(projectRoot, 'out', 'narration');
await mkdir(outStatic, { recursive: true });
await mkdir(outCli, { recursive: true });
await mkdir(tmpDir, { recursive: true });

const sceneDurations = {
	opening: 150,
	meals: 165,
	spending: 195,
	monthly: 195,
	dishes: 210,
	companions: 180,
	calendar: 225,
	royal: 195,
	persona: 165,
	end: 165
};
const FPS = 30;
const OFFSET_SECONDS = 0.37;
const TAIL_SECONDS = 0.34;
let failed = false;
let index = 0;
for (const [key, text] of Object.entries(config.lines)) {
	index += 1;
	const prefix = `${String(index).padStart(2, '0')}-${key}`;
	const wav = path.join(tmpDir, `${prefix}.wav`);
	const mp3 = path.join(tmpDir, `${prefix}.mp3`);
	const speak = spawnSync(
		'uv',
		[
			'run',
			'--project',
			chibiDir,
			'chibi-tts',
			'speak',
			'--model',
			model,
			'--yomi',
			yomi,
			'--yomi-words',
			yomiWords,
			'--voice',
			args.voice ?? config.voice,
			'--speed',
			String(args.speed ?? config.speed),
			'--pitch-shift',
			String(args['pitch-shift'] ?? config.pitchShift ?? 0),
			'--text',
			text,
			'--output',
			wav
		],
		{ encoding: 'utf8' }
	);
	if (speak.status !== 0) {
		console.error(speak.stdout);
		console.error(speak.stderr);
		throw new Error(`chibi-tts failed for ${key}`);
	}
	const seconds = Number(speak.stdout.match(/wrote ([\d.]+) s/)?.[1] ?? NaN);
	const maxSeconds = sceneDurations[key] / FPS - OFFSET_SECONDS - TAIL_SECONDS;
	const fit = Number.isFinite(seconds) && seconds <= maxSeconds;
	if (!fit) failed = true;
	const encode = spawnSync(
		'ffmpeg',
		[
			'-v',
			'error',
			'-y',
			'-i',
			wav,
			'-ar',
			'44100',
			'-ac',
			'1',
			'-codec:a',
			'libmp3lame',
			'-b:a',
			'96k',
			mp3
		],
		{ encoding: 'utf8' }
	);
	if (encode.status !== 0) throw new Error(`ffmpeg failed for ${key}: ${encode.stderr}`);
	await copyFile(mp3, path.join(outStatic, `${prefix}.mp3`));
	await copyFile(mp3, path.join(outCli, `${prefix}.mp3`));
	console.log(
		`${fit ? 'ok  ' : 'TOO LONG'} ${prefix}.mp3  ${seconds.toFixed(2)}s / max ${maxSeconds.toFixed(2)}s  ${text}`
	);
}
if (failed) {
	console.error('Some narration lines are too long; shorten them or increase --speed.');
	process.exitCode = 1;
}

function parseArgs(argv) {
	const parsed = {};
	for (let i = 0; i < argv.length; i++) {
		if (!argv[i].startsWith('--')) continue;
		const key = argv[i].slice(2);
		if (argv[i + 1] && !argv[i + 1].startsWith('--')) parsed[key] = argv[++i];
	}
	return parsed;
}
