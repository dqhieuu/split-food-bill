import type { Speaker } from 'chibi-runtime/tts';
import type { RecapData } from '../types';
import { FPS, SCENE_OVERLAP, sceneDurations } from './desktop/timeline';
import { buildNarrationScript, type NarrationScene } from './narration-script';

export type NarrationClip = { scene: NarrationScene; src: string };

const BASE_SPEED = 1.08;
const MAX_SPEED = 1.8;
const TAIL_MARGIN_SECONDS = 0.08;

let speakerPromise: Promise<Speaker> | null = null;
const clipCache = new Map<string, Promise<NarrationClip[]>>();

async function getSpeaker(): Promise<Speaker> {
	if (!speakerPromise) {
		speakerPromise = (async () => {
			const { load } = await import('chibi-runtime/tts');
			const base = import.meta.env.VITE_CHIBI_MODELS_BASE as string | undefined;
			return load('chibi-tts', base ? { base } : undefined);
		})();
		speakerPromise.catch(() => {
			speakerPromise = null;
		});
	}
	return speakerPromise;
}

function cacheKey(data: RecapData) {
	return JSON.stringify({
		user: data.user.id,
		year: data.meta.year,
		cutoff: data.meta.cutoffDate,
		summary: data.summary,
		peak: data.peakMonth,
		dishes: data.topDishes.map((dish) => [dish.name, dish.count]),
		places: data.topPlaces.map((place) => [place.name, place.count]),
		companions: [data.totalCompanions, data.topCompanions.map((c) => [c.id, c.sharedBills])],
		calendar: [data.calendar.activeDays, data.calendar.longestStreak],
		royal: [data.payments.rank, data.payments.title, data.payments.rankTotal],
		persona: data.persona.id
	});
}

function encodeWav(audio: Float32Array, sampleRate: number): Blob {
	const bytes = new ArrayBuffer(44 + audio.length * 2);
	const view = new DataView(bytes);
	const writeString = (offset: number, text: string) => {
		for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
	};
	writeString(0, 'RIFF');
	view.setUint32(4, 36 + audio.length * 2, true);
	writeString(8, 'WAVE');
	writeString(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	writeString(36, 'data');
	view.setUint32(40, audio.length * 2, true);
	for (let i = 0; i < audio.length; i++) {
		const sample = Math.max(-1, Math.min(1, audio[i]));
		view.setInt16(44 + i * 2, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true);
	}
	return new Blob([bytes], { type: 'audio/wav' });
}

function fitAudio(audio: Float32Array, sampleRate: number, maxSeconds: number) {
	const maxSamples = Math.floor(maxSeconds * sampleRate);
	if (audio.length <= maxSamples) return audio;
	const trimmed = audio.slice(0, maxSamples);
	const fadeSamples = Math.min(Math.floor(sampleRate * 0.025), trimmed.length);
	for (let i = 0; i < fadeSamples; i++) {
		trimmed[trimmed.length - 1 - i] *= i / fadeSamples;
	}
	return trimmed;
}

/**
 * Synthesises all Japanese narration clips on the device with chibi-runtime
 * (WASM chibi-tts + chibi-yomi). Returns blob URLs for the Remotion Player.
 * Models come from chibi-runtime's pinned Hugging Face revision, or from
 * VITE_CHIBI_MODELS_BASE when configured, and are cached by the runtime.
 */
export function generateNarrationClips(data: RecapData): Promise<NarrationClip[]> {
	const key = cacheKey(data);
	const cached = clipCache.get(key);
	if (cached) return cached;

	const job = (async () => {
		const speaker = await getSpeaker();
		const lines = buildNarrationScript(data);
		const clips: NarrationClip[] = [];
		for (const { scene, text } of lines) {
			try {
				const maxSeconds = (sceneDurations[scene] - SCENE_OVERLAP) / FPS - TAIL_MARGIN_SECONDS;
				let speed = BASE_SPEED;
				let result = speaker.speak(text, { voice: 'mio', speed });
				let duration = result.audio.length / result.sampleRate;
				if (duration > maxSeconds) {
					speed = Math.min(MAX_SPEED, speed * (duration / maxSeconds) * 1.03);
					result = speaker.speak(text, { voice: 'mio', speed });
					duration = result.audio.length / result.sampleRate;
				}
				const audio =
					duration > maxSeconds ? fitAudio(result.audio, result.sampleRate, maxSeconds) : result.audio;
				const url = URL.createObjectURL(encodeWav(audio, result.sampleRate));
				clips.push({ scene, src: url });
			} catch (error) {
				console.warn(`Recap narration skipped for "${scene}"`, error);
			}
		}
		return clips;
	})();

	clipCache.set(key, job);
	job.catch(() => {
		if (clipCache.get(key) === job) clipCache.delete(key);
	});
	return job;
}
