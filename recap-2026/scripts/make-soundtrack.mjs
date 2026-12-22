#!/usr/bin/env node
/**
 * Synthesises an original, upbeat 58-second soundtrack for the 2026 recap:
 * 124 BPM, bright D major chords, four-on-the-floor drums, claps, bouncy bass
 * and a plucky hook. No samples or third-party audio; rendered to a stereo
 * 16-bit 44.1 kHz WAV.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, '../public/soundtrack.wav');

const SAMPLE_RATE = 44100;
// Matches 1737 frames at 30 fps (see src/timeline.ts).
const DURATION = 57.9;
const TOTAL_SAMPLES = Math.floor(SAMPLE_RATE * DURATION);
const BPM = 124;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const EIGHTH = BEAT / 2;
const SIXTEENTH = BEAT / 4;

// Bright D major I–V–vi–IV: D | A | Bm | G
const PROGRESSION = [
	{
		root: 73.42,
		chord: [293.66, 369.99, 440.0, 587.33],
		lead: [587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 440.0]
	},
	{
		root: 55.0,
		chord: [220.0, 277.18, 329.63, 440.0],
		lead: [440.0, 554.37, 659.25, 880.0, 659.25, 554.37, 440.0, 329.63]
	},
	{
		root: 61.74,
		chord: [246.94, 293.66, 369.99, 493.88],
		lead: [493.88, 587.33, 739.99, 987.77, 739.99, 587.33, 493.88, 369.99]
	},
	{
		root: 49.0,
		chord: [196.0, 246.94, 293.66, 392.0],
		lead: [392.0, 493.88, 587.33, 783.99, 587.33, 493.88, 392.0, 293.66]
	}
];
const BASS_STEPS = [0, 0, 12, 0, 7, 0, 12, 7];
const ARP_PATTERN = [0, 1, 2, 3, 2, 1, 2, 3];

const buses = {
	drumsL: new Float32Array(TOTAL_SAMPLES),
	drumsR: new Float32Array(TOTAL_SAMPLES),
	musicL: new Float32Array(TOTAL_SAMPLES),
	musicR: new Float32Array(TOTAL_SAMPLES)
};

function add(bus, index, value) {
	if (index >= 0 && index < TOTAL_SAMPLES) bus[index] += value;
}
function addStereo(busL, busR, index, value, pan = 0) {
	add(busL, index, value * (pan <= 0 ? 1 : 1 - pan));
	add(busR, index, value * (pan >= 0 ? 1 : 1 + pan));
}

function addKick(startSec, gain) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 0.26);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.exp(-t * 15) * Math.min(1, t * 900);
		const frequency = 46 + 92 * Math.exp(-t * 30);
		const body = Math.sin(2 * Math.PI * frequency * t);
		const click = Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 180) * 0.12;
		add(buses.drumsL, start + i, (body + click) * env * gain);
		add(buses.drumsR, start + i, (body + click) * env * gain);
	}
}

function addClap(startSec, gain) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 0.22);
	let seed = (Math.floor(startSec * 1000) * 9301 + 49297) % 233280;
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		seed = (seed * 9301 + 49297) % 233280;
		const white = seed / 233280 - 0.5;
		const burst = (t < 0.012 ? 1 : 0) + (t >= 0.014 && t < 0.03 ? 0.72 : 0) + (t >= 0.032 ? 0.5 : 0);
		const env = Math.exp(-t * 20) * burst * Math.min(1, t * 1600);
		const tone = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 32) * 0.35;
		const sample = (white * 1.8 + tone) * env * gain;
		add(buses.drumsL, start + i, sample);
		add(buses.drumsR, start + i, sample * 0.96);
	}
}

function addHat(startSec, gain, decay = 75, pan = 0.15) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * Math.min(0.3, 6 / decay));
	let seed = (Math.floor(startSec * 7919) * 9301 + 12345) % 233280;
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		seed = (seed * 9301 + 49297) % 233280;
		const white = seed / 233280 - 0.5;
		// A tiny high-passed noise dance for hats.
		const high = white - Math.sin(2 * Math.PI * 80 * t) * 0.45;
		const env = Math.exp(-t * decay) * Math.min(1, t * 2500);
		addStereo(buses.drumsL, buses.drumsR, start + i, high * env * gain, pan);
	}
}

function addBass(startSec, frequency, gain, duration = 0.24) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * duration);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.min(1, t * 420) * Math.exp(-t * 6.5) * Math.min(1, (count - i) / (SAMPLE_RATE * 0.018));
		const phase = 2 * Math.PI * frequency * t;
		const osc =
			Math.sin(phase) * 0.62 +
			Math.sin(phase * 2) * 0.24 +
			Math.sin(phase * 3) * 0.11 +
			Math.sin(phase * 4) * 0.05;
		add(buses.musicL, start + i, osc * env * gain);
		add(buses.musicR, start + i, osc * env * gain);
	}
}

function addPluck(startSec, frequency, gain, pan = 0, decay = 8, duration = 0.42) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * duration);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.min(1, t * 720) * Math.exp(-t * decay) * Math.min(1, (count - i) / (SAMPLE_RATE * 0.02));
		const phase = 2 * Math.PI * frequency * t;
		const osc =
			Math.sin(phase) * 0.6 +
			Math.sin(phase * 2) * 0.24 * Math.exp(-t * 5) +
			Math.sin(phase * 3) * 0.12 * Math.exp(-t * 9) +
			Math.sin(phase * 4) * 0.05 * Math.exp(-t * 14);
		addStereo(buses.musicL, buses.musicR, start + i, osc * env * gain, pan);
	}
}

function addPad(startSec, durationSec, frequency, gain, pan) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(durationSec * SAMPLE_RATE);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const attack = Math.min(1, t / 0.08);
		const release = Math.min(1, (count - i) / (SAMPLE_RATE * 0.18));
		const env = attack * release;
		const osc =
			Math.sin(2 * Math.PI * frequency * t) * 0.6 +
			Math.sin(2 * Math.PI * frequency * 1.006 * t) * 0.22 +
			Math.sin(2 * Math.PI * frequency * 0.5 * t) * 0.18;
		addStereo(buses.musicL, buses.musicR, start + i, osc * env * gain, pan);
	}
}

function addShaker(startSec, gain, pan) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 0.085);
	let seed = (Math.floor(startSec * 3571) * 9301 + 17) % 233280;
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		seed = (seed * 9301 + 49297) % 233280;
		const white = seed / 233280 - 0.5;
		const env = Math.exp(-t * 55) * Math.min(1, t * 3000);
		addStereo(buses.drumsL, buses.drumsR, start + i, white * env * gain, pan);
	}
}

function addBell(startSec, frequency, gain, pan) {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 0.7);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.min(1, t * 900) * Math.exp(-t * 5.2);
		const phase = 2 * Math.PI * frequency * t;
		const osc = Math.sin(phase) * 0.7 + Math.sin(phase * 2.01) * 0.16 * Math.exp(-t * 8);
		addStereo(buses.musicL, buses.musicR, start + i, osc * env * gain, pan);
	}
}

const totalBars = Math.ceil(DURATION / BAR);

for (let bar = 0; bar < totalBars; bar++) {
	const barStart = bar * BAR;
	const chord = PROGRESSION[bar % PROGRESSION.length];
	const phrase = bar % 4;

	// Warm-but-bright pads under the groove (two slightly detuned sides).
	chord.chord.forEach((note, index) => {
		addPad(barStart, BAR + 0.04, note, 0.036, -0.35 + index * 0.2);
	});

	// Four-on-the-floor kick + syncopated pickup every other bar.
	for (let step = 0; step < 16; step += 4) addKick(barStart + step * SIXTEENTH, step === 0 ? 0.2 : 0.17);
	if (bar % 2 === 1) addKick(barStart + 14 * SIXTEENTH, 0.1);
	if (bar % 4 === 3) addKick(barStart + 10 * SIXTEENTH, 0.085);

	// Claps on beats 2 and 4.
	addClap(barStart + 4 * SIXTEENTH, 0.15);
	addClap(barStart + 12 * SIXTEENTH, 0.16);

	// Hats + shaker motion.
	for (let step = 0; step < 16; step++) {
		if (step % 2 === 0) addHat(barStart + step * SIXTEENTH, step % 4 === 0 ? 0.028 : 0.036, 90, 0.2);
		else addHat(barStart + step * SIXTEENTH, step % 4 === 1 ? 0.044 : 0.052, 24, -0.25);
		addShaker(barStart + step * SIXTEENTH, step % 4 === 2 ? 0.014 : 0.009, step % 2 === 0 ? -0.35 : 0.35);
	}

	// Crash-ish wash at phrase starts.
	if (bar % 8 === 0) addHat(barStart, 0.07, 4.2, -0.1);

	// Bouncy bassline in eighths.
	BASS_STEPS.forEach((semitones, step) => {
		addBass(barStart + step * EIGHTH, chord.root * 2 ** (semitones / 12), step % 4 === 0 ? 0.14 : 0.11);
	});

	// Offbeat chord stabs (happy ska-like upstrokes).
	for (const step of [2, 6, 10, 14]) {
		chord.chord.forEach((note, index) => {
			addPluck(
				barStart + step * SIXTEENTH + index * 0.006,
				note * 1.0,
				0.048,
				index % 2 === 0 ? -0.28 : 0.28,
				12,
				0.24
			);
		});
	}

	// Sparkly 16th-note arpeggio.
	for (let step = 0; step < 16; step++) {
		const note = chord.chord[ARP_PATTERN[step % ARP_PATTERN.length]];
		addPluck(
			barStart + step * SIXTEENTH,
			note * (step % 8 >= 4 ? 2 : 1),
			step % 4 === 0 ? 0.04 : 0.028,
			step % 2 === 0 ? -0.35 : 0.35,
			14,
			0.28
		);
	}

	// Catchy lead hook in eighths (with small rests for breathing room).
	chord.lead.forEach((frequency, step) => {
		if (phrase === 1 && (step === 3 || step === 7)) return;
		addPluck(barStart + step * EIGHTH, frequency, step % 2 === 0 ? 0.062 : 0.05, 0, 7.5, 0.36);
	});

	// Twinkles on top at the turn of each 4-bar phrase.
	if (bar % 4 === 0) {
		addBell(barStart + 0.5 * BEAT, chord.chord[3] * 2, 0.035, -0.3);
		addBell(barStart + 1.5 * BEAT, chord.chord[1] * 4, 0.028, 0.3);
	}
	if (bar % 4 === 2) addBell(barStart + 2.5 * BEAT, chord.chord[2] * 4, 0.03, 0.25);
}

// Mix with a gentle sidechain pump on the music bus, fade edges and normalize.
const fadeIn = SAMPLE_RATE * 0.12;
const fadeOut = SAMPLE_RATE * 2.8;
const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);
let peak = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
	const t = i / SAMPLE_RATE;
	const beatPhase = (t % BEAT) / BEAT;
	const pump = 1 - 0.16 * Math.exp(-beatPhase * 9);
	let gain = 1;
	if (i < fadeIn) gain = i / fadeIn;
	if (i > TOTAL_SAMPLES - fadeOut) gain = Math.max(0, (TOTAL_SAMPLES - i) / fadeOut);
	const l = (buses.drumsL[i] * 0.95 + buses.musicL[i] * pump) * gain;
	const r = (buses.drumsR[i] * 0.95 + buses.musicR[i] * pump) * gain;
	left[i] = l;
	right[i] = r;
	peak = Math.max(peak, Math.abs(l), Math.abs(r));
}
const normalize = peak > 0 ? 0.86 / peak : 1;
const clip = (value) => Math.max(-1, Math.min(1, value * normalize));

// Stereo 16-bit PCM WAV.
const dataBytes = TOTAL_SAMPLES * 4;
const buffer = Buffer.alloc(44 + dataBytes);
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + dataBytes, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(2, 22);
buffer.writeUInt32LE(SAMPLE_RATE, 24);
buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
buffer.writeUInt16LE(4, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(dataBytes, 40);
let sumSquares = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
	const l = clip(left[i]);
	const r = clip(right[i]);
	sumSquares += (l * l + r * r) / 2;
	buffer.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
	buffer.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
}

await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, buffer);
console.log(
	`Upbeat soundtrack written: ${path.relative(process.cwd(), outPath)} (${DURATION}s, ${BPM} BPM, stereo, peak ${normalize > 0 ? (0.86).toFixed(2) : '0'}, rms ${Math.sqrt(sumSquares / TOTAL_SAMPLES).toFixed(3)})`
);
