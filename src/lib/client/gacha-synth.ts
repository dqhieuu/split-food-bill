import type { FinishId } from '$lib/domain/check-in';

/**
 * Everything the gacha plays, synthesised on the spot: a 140 BPM dance loop, an Exciter engine, and one ending per
 * kind of catch. It takes any audio context, so tests can render it offline and measure it.
 */
const STEP = 60 / 140 / 4;
const BAR = 16;
/** Bass roots of a four-bar loop: A minor, F, G, E minor. */
const ROOTS = [55, 43.65, 49, 41.2];
/** The hook, one MIDI note per sixteenth; 0 rests. */
const HOOK = [
	[69, 0, 72, 0, 76, 0, 74, 72, 0, 69, 0, 72, 74, 0, 76, 0],
	[72, 0, 69, 0, 72, 0, 77, 76, 0, 72, 0, 69, 72, 0, 69, 0],
	[74, 0, 71, 0, 74, 0, 79, 77, 0, 74, 0, 71, 74, 0, 76, 0],
	[76, 0, 76, 0, 79, 0, 76, 74, 0, 71, 0, 74, 71, 0, 67, 0]
];
const FANFARES: Record<FinishId, number[]> = {
	plain: [69, 73, 76],
	color: [69, 73, 76, 81, 85],
	foil: [76, 81, 85, 88, 93],
	prism: [69, 73, 76, 81, 85, 88, 93]
};
const CHORD = [57, 64, 69, 73, 76];
const LOW_CHORD = [33, 45, 52, 57];
const FLIP_SCALE = [69, 71, 73, 76, 78, 81, 83, 85, 88, 90];
export const FLIP_DELAY = 0.18;
export const FLIP_EVERY = 0.21;

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export type GachaSynth = {
	/** Starts the idling engine and the muffled beat behind it. */
	start: () => void;
	setPower: (power: number) => void;
	launch: () => void;
	drift: () => void;
	capture: () => void;
	burst: (look: { finish: FinishId; legendary: boolean }) => void;
	/** Three knocks, each louder, filling the wait before a card opens. */
	knock: (seconds: number) => void;
	/** One note per card, in time with the flips. */
	flips: (finishes: FinishId[]) => void;
	/** Queues the beat up to this time; call it often with a little lead. */
	pump: (until: number) => void;
	stop: () => void;
};

export function createGachaSynth(context: BaseAudioContext): GachaSynth {
	const limiter = new DynamicsCompressorNode(context, {
		threshold: -14,
		ratio: 12,
		attack: 0.003,
		release: 0.18
	});
	const output = new GainNode(context, { gain: 0.62 });
	limiter.connect(output).connect(context.destination);
	const effects = new GainNode(context, { gain: 1 });
	effects.connect(limiter);
	const musicFilter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 240, Q: 3 });
	const music = new GainNode(context, { gain: 0 });
	musicFilter.connect(music).connect(limiter);

	const noise = new AudioBuffer({ length: context.sampleRate, sampleRate: context.sampleRate });
	const samples = noise.getChannelData(0);
	for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

	/** A gain that jumps to `peak` and falls away by `end`. */
	function envelope(at: number, peak: number, length: number, to: AudioNode, attack = 0.004) {
		const gain = new GainNode(context, { gain: 0 });
		gain.gain.setValueAtTime(0.0001, at);
		gain.gain.exponentialRampToValueAtTime(peak, at + attack);
		gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
		gain.connect(to);
		return gain;
	}
	function tone(
		type: OscillatorType,
		at: number,
		from: number,
		length: number,
		to: AudioNode,
		{ glide = from, over = length, detune = 0 } = {}
	) {
		const oscillator = new OscillatorNode(context, { type, frequency: from, detune });
		oscillator.frequency.setValueAtTime(from, at);
		if (glide !== from) oscillator.frequency.exponentialRampToValueAtTime(glide, at + over);
		oscillator.connect(to);
		oscillator.start(at);
		oscillator.stop(at + length + 0.02);
	}
	function hiss(
		at: number,
		length: number,
		type: BiquadFilterType,
		frequency: number,
		to: AudioNode,
		q = 0.8
	) {
		const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
		const filter = new BiquadFilterNode(context, { type, frequency, Q: q });
		source.connect(filter).connect(to);
		source.start(at, Math.random() * 0.9);
		source.stop(at + length + 0.02);
		return filter;
	}

	// ---- instruments
	const kick = (at: number) =>
		tone('sine', at, 165, 0.3, envelope(at, 0.95, 0.3, musicFilter), { glide: 44, over: 0.12 });
	const clap = (at: number) => hiss(at, 0.17, 'bandpass', 1700, envelope(at, 0.5, 0.17, musicFilter), 0.9);
	const hat = (at: number, open: boolean) =>
		hiss(
			at,
			open ? 0.13 : 0.04,
			'highpass',
			8000,
			envelope(at, open ? 0.16 : 0.09, open ? 0.13 : 0.04, musicFilter)
		);
	function bass(at: number, root: number, loud: number) {
		const body = new BiquadFilterNode(context, { type: 'lowpass', frequency: 520, Q: 6 });
		body.connect(envelope(at, loud, 0.17, musicFilter));
		tone('sawtooth', at, root * 2, 0.17, body);
		tone('square', at, root, 0.17, body);
	}
	function lead(at: number, midi: number, length: number, peak: number, to: AudioNode) {
		const bright = new BiquadFilterNode(context, { type: 'lowpass', frequency: 3400, Q: 1 });
		bright.connect(envelope(at, peak, length, to, 0.008));
		for (const detune of [-9, 9]) tone('sawtooth', at, hertz(midi), length, bright, { detune });
	}
	function chime(at: number, midi: number, peak: number, length = 0.7) {
		tone('triangle', at, hertz(midi), length, envelope(at, peak, length, effects));
		tone('sine', at, hertz(midi + 12), length * 0.6, envelope(at, peak * 0.4, length * 0.6, effects));
	}
	function glitter(at: number, count: number, spread: number) {
		for (let i = 0; i < count; i++) {
			const midi = FLIP_SCALE[Math.floor(Math.random() * FLIP_SCALE.length)] + 24;
			chime(at + Math.random() * spread, midi, 0.05 + Math.random() * 0.05, 0.35);
		}
	}

	// ---- the engine: a rough low tone chopped by its own firing rhythm
	let engine: { stop: (at: number) => void; set: (power: number, at: number) => void } | null = null;
	function startEngine() {
		const at = context.currentTime;
		const level = new GainNode(context, { gain: 0 });
		const chop = new GainNode(context, { gain: 0.6 });
		const colour = new BiquadFilterNode(context, { type: 'lowpass', frequency: 500, Q: 2 });
		const low = new OscillatorNode(context, { type: 'sawtooth', frequency: 46 });
		const high = new OscillatorNode(context, { type: 'square', frequency: 92, detune: 14 });
		const firing = new OscillatorNode(context, { type: 'sawtooth', frequency: 15 });
		const depth = new GainNode(context, { gain: 0.4 });
		low.connect(colour);
		high.connect(new GainNode(context, { gain: 0.35 })).connect(colour);
		firing.connect(depth).connect(chop.gain);
		colour.connect(chop).connect(level).connect(effects);
		for (const node of [low, high, firing]) node.start(at);
		level.gain.setTargetAtTime(0.2, at, 0.12);
		engine = {
			set(power, now) {
				low.frequency.setTargetAtTime(46 + power * 118, now, 0.05);
				high.frequency.setTargetAtTime(92 + power * 236, now, 0.05);
				firing.frequency.setTargetAtTime(15 + power * 52, now, 0.05);
				colour.frequency.setTargetAtTime(500 + power * 2300, now, 0.06);
				level.gain.setTargetAtTime(0.2 + power * 0.22, now, 0.06);
			},
			stop(now) {
				level.gain.cancelScheduledValues(now);
				level.gain.setTargetAtTime(0, now, 0.07);
				for (const node of [low, high, firing]) node.stop(now + 0.6);
			}
		};
	}

	// ---- the beat
	let playing = false;
	let full = false;
	let step = 0;
	let nextStep = 0;
	function playStep(at: number) {
		const beat = step % BAR;
		const bar = Math.floor(step / BAR) % ROOTS.length;
		if (beat % 4 === 0) kick(at);
		else bass(at, ROOTS[bar], beat % 4 === 2 ? 0.5 : 0.26);
		if (beat % 8 === 4) clap(at);
		if (beat % 4 === 2) hat(at, true);
		else if (beat % 2) hat(at, false);
		const note = HOOK[bar][beat];
		if (full && note) lead(at, note, STEP * 1.8, 0.2, musicFilter);
		step++;
	}

	function start() {
		const at = context.currentTime;
		playing = true;
		full = false;
		step = 0;
		nextStep = at + 0.05;
		musicFilter.frequency.cancelScheduledValues(at);
		musicFilter.frequency.setValueAtTime(240, at);
		music.gain.cancelScheduledValues(at);
		music.gain.setTargetAtTime(0.55, at, 0.2);
		startEngine();
	}

	return {
		start,
		setPower(power) {
			// Sound switched on in the middle of a chase joins in from here.
			if (!engine) start();
			const at = context.currentTime;
			engine?.set(power, at);
			if (!full) musicFilter.frequency.setTargetAtTime(240 + power ** 2 * 1700, at, 0.08);
		},
		launch() {
			if (!engine) start();
			const at = context.currentTime;
			full = true;
			// The hook starts from its first note on the next beat, whatever the player's timing.
			step = 0;
			musicFilter.frequency.cancelScheduledValues(at);
			musicFilter.frequency.setTargetAtTime(17000, at, 0.05);
			music.gain.setTargetAtTime(0.8, at, 0.03);
			engine?.set(1.25, at);
			hiss(
				at,
				0.7,
				'bandpass',
				700,
				envelope(at, 0.4, 0.7, effects, 0.05)
			).frequency.exponentialRampToValueAtTime(5200, at + 0.65);
		},
		drift() {
			const at = context.currentTime;
			engine?.set(0.95, at);
			const screech = hiss(at, 1.15, 'bandpass', 2100, envelope(at, 0.42, 1.15, effects, 0.09), 9);
			for (let i = 1; i <= 8; i++)
				screech.frequency.linearRampToValueAtTime(i % 2 ? 2750 : 2050, at + i * 0.14);
		},
		capture() {
			const at = context.currentTime;
			// The beat drops out for the swing of the net, so the explosion lands in silence.
			music.gain.cancelScheduledValues(at);
			music.gain.setTargetAtTime(0, at, 0.03);
			playing = false;
			engine?.stop(at);
			engine = null;
			hiss(
				at,
				0.38,
				'bandpass',
				500,
				envelope(at, 0.55, 0.38, effects, 0.2),
				1.4
			).frequency.exponentialRampToValueAtTime(3800, at + 0.32);
		},
		burst({ finish, legendary }) {
			const at = context.currentTime + 0.01;
			tone('sine', at, 120, 1.1, envelope(at, 1, 1.1, effects), { glide: 28, over: 0.7 });
			hiss(at, 1.5, 'lowpass', 5200, envelope(at, 0.55, 1.5, effects)).frequency.exponentialRampToValueAtTime(
				260,
				at + 1.3
			);
			FANFARES[finish].forEach((midi, i) => lead(at + 0.1 + i * STEP, midi, 0.5, 0.26, effects));
			const held = at + 0.1 + FANFARES[finish].length * STEP;
			if (finish !== 'plain' || legendary)
				for (const midi of CHORD) lead(held, midi, finish === 'prism' || legendary ? 2 : 1.1, 0.11, effects);
			if (finish === 'foil' || finish === 'prism') glitter(at + 0.2, finish === 'prism' ? 26 : 16, 1.5);
			if (legendary) for (const midi of LOW_CHORD) lead(at + 0.05, midi, 2.3, 0.2, effects);
		},
		knock(seconds) {
			[0.16, 0.36, 0.7].forEach((share, i) => {
				const at = context.currentTime + seconds * share;
				tone('sine', at, 130 + i * 25, 0.2, envelope(at, 0.35 + i * 0.2, 0.2, effects), {
					glide: 50,
					over: 0.1
				});
				hiss(at, 0.05, 'bandpass', 900, envelope(at, 0.2, 0.05, effects));
			});
		},
		flips(finishes) {
			finishes.forEach((finish, i) => {
				const at = context.currentTime + FLIP_DELAY + i * FLIP_EVERY;
				hiss(at, 0.07, 'highpass', 3000, envelope(at, 0.16, 0.07, effects));
				chime(at + 0.12, FLIP_SCALE[i % FLIP_SCALE.length], finish === 'plain' ? 0.16 : 0.26);
				if (finish === 'foil' || finish === 'prism') glitter(at + 0.15, 9, 0.5);
			});
		},
		pump(until) {
			if (!playing) return;
			// A tab that slept must not catch up with a burst of missed steps.
			nextStep = Math.max(nextStep, context.currentTime);
			for (; nextStep < until; nextStep += STEP) playStep(nextStep);
		},
		stop() {
			const at = context.currentTime;
			playing = false;
			music.gain.cancelScheduledValues(at);
			music.gain.setTargetAtTime(0, at, 0.08);
			engine?.stop(at);
			engine = null;
		}
	};
}
