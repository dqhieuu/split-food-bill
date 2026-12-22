import { createGachaSynth, type GachaSynth } from './gacha-synth';

const KEY = 'split-food-bill-gacha-sound';
const LEAD_SECONDS = 0.12;
const FADE_MS = 700;

function savedChoice(): boolean {
	try {
		return localStorage.getItem(KEY) !== 'off';
	} catch {
		return true;
	}
}

let on = $state(savedChoice());
let context: AudioContext | undefined;
let synth: GachaSynth | undefined;

/**
 * Sound for the gacha pages, on unless this device turned it off. Browsers only allow audio after a tap, so call
 * `unlock` from the button that starts a pull. Without audio support everything stays silent.
 */
export const gachaSound = {
	get on() {
		return on;
	},
	toggle() {
		on = !on;
		try {
			localStorage.setItem(KEY, on ? 'on' : 'off');
		} catch {
			/* The choice then lasts until the page is closed. */
		}
		if (on) return gachaSound.unlock();
		// Let the engine and the beat end first, or they would still be running when the sound comes back.
		synth?.stop();
		setTimeout(() => !on && void context?.suspend().catch(() => {}), FADE_MS);
	},
	unlock() {
		if (!on || typeof AudioContext === 'undefined') return;
		try {
			context ??= new AudioContext({ latencyHint: 'interactive' });
			synth ??= createGachaSynth(context);
			void context.resume().catch(() => {});
		} catch {
			context = undefined;
		}
	},
	/** Runs only when sound is on and allowed, so callers never have to check. */
	play(action: (synth: GachaSynth) => void) {
		if (on && synth && context?.state !== 'closed') action(synth);
	},
	/** Keeps the beat queued a moment ahead; call it from the animation loop. */
	pump() {
		if (on && synth && context) synth.pump(context.currentTime + LEAD_SECONDS);
	}
};
