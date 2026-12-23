import type { Luck } from '$lib/domain/farm/cheat';

/** Which way the draws of the farm fall while testing. Forgotten with the page, and only a local Worker listens. */
export const farmCheat = $state({ luck: '' as Luck });
