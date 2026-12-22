import { canCheckIn, checkIn, emptyGachaState, parseGachaState, type GachaState } from '$lib/domain/check-in';
import { localDate } from '$lib/domain/ledger';

export type GachaStore = {
	readonly state: GachaState;
	readonly today: string;
	/** True while today's check-in is still open. */
	readonly due: boolean;
	readonly storageFailed: boolean;
	refresh: () => void;
	/** Returns the rolls earned, or 0 when today was already checked in. */
	checkIn: () => number;
	update: <T>(change: (state: GachaState, today: string) => { state: GachaState; results: T }) => T;
};

/**
 * Check-ins and cards live only in this browser, one record per group and member.
 * Every change starts from what is stored right now, so two open tabs cannot check in or spend a roll twice.
 */
export function createGachaStore(groupId: string, memberId: string): GachaStore {
	const key = `split-food-bill-gacha:${groupId}:${memberId}`;
	let raw: string | null = null;
	let state = $state.raw<GachaState>(emptyGachaState());
	let today = $state(localDate(new Date()));
	let storageFailed = $state(false);

	function refresh() {
		today = localDate(new Date());
		// After a failed write memory is ahead of storage; reading it back would drop the unsaved cards.
		if (storageFailed) return;
		try {
			const stored = localStorage.getItem(key);
			if (stored === raw) return;
			raw = stored;
			state = parseGachaState(stored) ?? emptyGachaState();
		} catch {
			storageFailed = true;
		}
	}

	function commit(next: GachaState) {
		const json = JSON.stringify(next);
		state = next;
		try {
			localStorage.setItem(key, json);
			raw = json;
			storageFailed = false;
		} catch {
			// Private mode or a full disk: keep playing in memory and let the page say so.
			storageFailed = true;
		}
	}

	refresh();
	return {
		get state() {
			return state;
		},
		get today() {
			return today;
		},
		get due() {
			return canCheckIn(state, today);
		},
		get storageFailed() {
			return storageFailed;
		},
		refresh,
		checkIn() {
			refresh();
			const result = checkIn(state, today);
			if (result) commit(result.state);
			return result?.reward ?? 0;
		},
		update(change) {
			refresh();
			const { state: next, results } = change(state, today);
			commit(next);
			return results;
		}
	};
}
