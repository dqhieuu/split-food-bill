/** The throttle of the dog chase. It only drives the animation: the cards are drawn before it starts. */
export type Throttle = { power: number; twist: number; held: boolean; launched: boolean };

/** Twists needed for full power; each one lifts the ceiling, so a single long hold is not enough. */
export const TWISTS = 3;
const FILL_MS = 1100;
const COOL_MS = 2800;

export const idleThrottle: Throttle = { power: 0, twist: 0, held: false, launched: false };

export function stepThrottle(state: Throttle, held: boolean, ms: number): Throttle {
	if (state.launched) return state;
	if (held) {
		const twist = state.held ? state.twist : Math.min(TWISTS, state.twist + 1);
		const ceiling = twist >= TWISTS ? 1 : 0.2 + (twist / TWISTS) * 0.8;
		// A new twist never drops the needle, it only stops rising at its own ceiling.
		const power = Math.max(state.power, Math.min(ceiling, state.power + ms / FILL_MS));
		return { power, twist, held, launched: false };
	}
	if (state.held && state.power >= 1) return { ...state, held, launched: true };
	const power = Math.max(0, state.power - ms / COOL_MS);
	return power ? { ...state, power, held } : idleThrottle;
}
