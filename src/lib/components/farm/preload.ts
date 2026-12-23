import type { FarmState } from '$lib/domain/farm/types';
import { ITEMS_FILE, WALLS_FILE, WEAR_FILE, dogPicture, shownEra } from './art';
import { groundFile, islandFile } from './island';

/** A slow picture may still arrive after the farm has opened; nobody waits longer than this for it. */
export const ART_PATIENCE_MS = 6000;

/** Every picture the island shows when the farm opens; without a farm, the island its hut stands on. */
export function farmArt(
	farm: Pick<FarmState, 'level' | 'era' | 'wall' | 'dogs' | 'guards' | 'wear'> | null
): string[] {
	const era = shownEra(farm?.level ?? 1, farm?.era ?? null);
	const files = [groundFile(era), islandFile(era), ITEMS_FILE];
	if (!farm) return files;
	const out = [...farm.dogs, ...farm.guards];
	return [
		...new Set([
			...files,
			...(farm.wall ? [WALLS_FILE] : []),
			...(farm.dogs.some((key) => farm.wear[key]) ? [WEAR_FILE] : []),
			...out.map(dogPicture).filter(Boolean)
		])
	];
}

/** Resolves when the picture is here or cannot be had: a missing one must not keep the gate shut. */
const fetchPicture = (file: string) =>
	new Promise<void>((resolve) => {
		const image = new Image();
		image.onload = image.onerror = () => resolve();
		image.src = file;
	});

/** Fetches the pictures and tells how many are here after each one. */
export async function loadArt(
	files: string[],
	onstep: (done: number) => void,
	fetchOne: (file: string) => Promise<void> = fetchPicture
): Promise<void> {
	let done = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const patience = new Promise<void>((resolve) => (timer = setTimeout(resolve, ART_PATIENCE_MS)));
	const all = Promise.all(files.map((file) => fetchOne(file).then(() => onstep(++done))));
	await Promise.race([all, patience]);
	clearTimeout(timer);
}
