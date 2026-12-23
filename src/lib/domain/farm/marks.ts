import type { CardKey } from './types';

/** How the last copy of a dog that still hangs on a profile was lost. */
export type Loss = 'stolen' | 'broken' | 'gone';
/** By member, only for dogs on their board that they no longer hold. */
export type Marks = Record<string, { key: CardKey; how: Loss }[]>;
