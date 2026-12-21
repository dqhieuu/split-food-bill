#!/usr/bin/env node
/**
 * Synthesises a gentle, original 58-second soundtrack for the 2026 recap.
 * No samples, no third-party audio: just warm pads, a plucked arpeggio and a
 * soft heartbeat kick, rendered to a mono 16-bit 44.1 kHz WAV.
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
const BPM = 92;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const EIGHTH = BEAT / 2;

// D major daydream: Dmaj9 | Bm9 | Gmaj9 | A6sus
const CHORDS = [
	{ root: 146.83, notes: [293.66, 369.99, 440.0, 554.37] }, // D4 F#4 A4 C#5
	{ root: 123.47, notes: [246.94, 293.66, 369.99, 440.0] }, // B3 D4 F#4 A4
	{ root: 98.0, notes: [246.94, 369.99, 392.0, 493.88] }, // G3 B3 D4 F#4? (Gmaj7)
	{ root: 110.0, notes: [220.0, 277.18, 329.63, 493.88] } // A3 C#4 E4 B4
];

const melodyPattern = [0, 2, 1, 3, 2, 1, 3, 0];
const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);

const addSample = (index, value, pan = 0) => {
	if (index < 0 || index >= TOTAL_SAMPLES) return;
	left[index] += value * (pan <= 0 ? 1 : 1 - pan);
	right[index] += value * (pan >= 0 ? 1 : 1 + pan);
};

const addPadNote = (startSec, durationSec, freq, gain, pan) => {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(durationSec * SAMPLE_RATE);
	const attack = Math.min(count * 0.25, SAMPLE_RATE * 0.9);
	const release = Math.min(count * 0.35, SAMPLE_RATE * 1.4);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		let env = 1;
		if (i < attack) env = i / attack;
		else if (i > count - release) env = (count - i) / release;
		const osc =
			Math.sin(2 * Math.PI * freq * t) * 0.62 +
			Math.sin(2 * Math.PI * freq * 1.004 * t) * 0.22 +
			Math.sin(2 * Math.PI * freq * 0.5 * t + 0.4) * 0.16;
		const swell = 0.82 + 0.18 * Math.sin(2 * Math.PI * 0.11 * t);
		addSample(start + i, osc * env * swell * gain, pan);
	}
};

const addPluck = (startSec, freq, gain, pan, decay = 2.8) => {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 0.9);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.exp(-t * decay) * Math.min(1, t * 420);
		const osc =
			Math.sin(2 * Math.PI * freq * t) * 0.72 +
			Math.sin(2 * Math.PI * freq * 2 * t) * 0.18 * Math.exp(-t * 6) +
			Math.sin(2 * Math.PI * freq * 3 * t) * 0.08 * Math.exp(-t * 10);
		addSample(start + i, osc * env * gain, pan);
	}
};

const addBass = (startSec, freq, gain) => {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * BEAT * 1.7);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.min(1, t * 18) * Math.exp(-t * 2.2) * Math.min(1, (count - i) / (SAMPLE_RATE * 0.08));
		const osc = Math.sin(2 * Math.PI * freq * t) * 0.8 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.12;
		addSample(start + i, osc * env * gain, 0);
	}
};

const addKick = (startSec, gain) => {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 0.34);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.exp(-t * 13) * Math.min(1, t * 260);
		const freq = 52 + 38 * Math.exp(-t * 26);
		const osc = Math.sin(2 * Math.PI * freq * t);
		addSample(start + i, osc * env * gain, 0);
	}
};

const addShaker = (startSec, gain, pan) => {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 0.11);
	let noiseState = (start * 9301 + 49297) % 233280;
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		noiseState = (noiseState * 9301 + 49297) % 233280;
		const noise = noiseState / 233280 - 0.5;
		const env = Math.exp(-t * 46) * Math.min(1, t * 900);
		const high = noise - noise * 0.55;
		addSample(start + i, high * env * gain, pan);
	}
};

const addSparkle = (startSec, freq, gain, pan) => {
	const start = Math.floor(startSec * SAMPLE_RATE);
	const count = Math.floor(SAMPLE_RATE * 1.2);
	for (let i = 0; i < count; i++) {
		const t = i / SAMPLE_RATE;
		const env = Math.exp(-t * 3.4) * Math.min(1, t * 700);
		const osc = Math.sin(2 * Math.PI * freq * t) * 0.6 + Math.sin(2 * Math.PI * freq * 2.01 * t) * 0.16;
		addSample(start + i, osc * env * gain, pan);
	}
};

const totalBars = Math.ceil(DURATION / BAR);

for (let bar = 0; bar < totalBars; bar++) {
	const barStart = bar * BAR;
	const chord = CHORDS[bar % CHORDS.length];
	const section = Math.floor(bar / 4) % 4;
	const padGain = section === 2 ? 0.068 : 0.078;

	// Warm pad (slightly overlapping into the next bar)
	chord.notes.forEach((note, index) => {
		addPadNote(barStart, BAR + 0.6, note, padGain, (index - 1.5) * 0.32);
	});
	addPadNote(barStart, BAR + 0.6, chord.root * 2, padGain * 0.45, 0);

	// Bass on beat 1 and beat 3
	addBass(barStart, chord.root, 0.11);
	addBass(barStart + BEAT * 2, chord.root * 1.5, 0.075);

	// Soft heartbeat kick on beats 1 and 3 (lighter in the intro/outro)
	const kickGain = bar === 0 || bar >= totalBars - 1 ? 0.06 : 0.1;
	addKick(barStart, kickGain);
	addKick(barStart + BEAT * 2, kickGain * 0.8);

	// Shaker on the off-beats
	for (let step = 0; step < 8; step++) {
		if (step % 2 === 1) addShaker(barStart + step * EIGHTH, 0.012, step % 4 === 1 ? -0.35 : 0.35);
	}

	// Plucked arpeggio
	for (let step = 0; step < 8; step++) {
		if (bar === 0 && step < 2) continue;
		const noteIndex = melodyPattern[(step + bar) % melodyPattern.length];
		const note = chord.notes[noteIndex % chord.notes.length] * (step % 4 === 3 ? 2 : 1);
		const pan = step % 2 === 0 ? -0.28 : 0.28;
		addPluck(barStart + step * EIGHTH, note, 0.058, pan);
	}

	// A little high sparkle at phrase starts
	if (bar % 4 === 0) {
		addSparkle(barStart, chord.notes[3] * 2, 0.045, -0.2);
		addSparkle(barStart + BEAT * 1.5, chord.notes[1] * 4, 0.03, 0.25);
	}
	if (bar % 4 === 2) addSparkle(barStart + BEAT * 2.5, chord.notes[2] * 4, 0.028, 0.3);
}

// Gentle master: fade in, fade out and soft clip.
const fadeIn = SAMPLE_RATE * 1.2;
const fadeOut = SAMPLE_RATE * 3.2;
const samples = Buffer.alloc(44 + TOTAL_SAMPLES * 2);
for (let i = 0; i < TOTAL_SAMPLES; i++) {
	let gain = 1;
	if (i < fadeIn) gain = i / fadeIn;
	if (i > TOTAL_SAMPLES - fadeOut) gain = Math.max(0, (TOTAL_SAMPLES - i) / fadeOut);
	const l = Math.tanh(left[i] * 3.0) * 0.95 * gain;
	const r = Math.tanh(right[i] * 3.0) * 0.95 * gain;
	const mono = (l + r) / 2;
	samples.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mono * 32767))), 44 + i * 2);
}

samples.write('RIFF', 0);
samples.writeUInt32LE(36 + TOTAL_SAMPLES * 2, 4);
samples.write('WAVE', 8);
samples.write('fmt ', 12);
samples.writeUInt32LE(16, 16);
samples.writeUInt16LE(1, 20);
samples.writeUInt16LE(1, 22);
samples.writeUInt32LE(SAMPLE_RATE, 24);
samples.writeUInt32LE(SAMPLE_RATE * 2, 28);
samples.writeUInt16LE(2, 32);
samples.writeUInt16LE(16, 34);
samples.write('data', 36);
samples.writeUInt32LE(TOTAL_SAMPLES * 2, 40);

await mkdir(path.dirname(outPath), { recursive: true });
await writeFile(outPath, samples);
console.log(
	`Soundtrack written: ${path.relative(process.cwd(), outPath)} (${DURATION}s, ${(samples.length / 1024 / 1024).toFixed(2)} MB)`
);
