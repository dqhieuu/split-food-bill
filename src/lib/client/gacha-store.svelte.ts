import { ApiError } from './api-error';
import { requestJson } from './api';
import { canCheckIn, emptyGachaState, type GachaState, type HungCard } from '$lib/domain/check-in';
import type { PulledCard } from '$lib/domain/gacha';
import { localDate } from '$lib/domain/ledger';
import type { GachaProfile } from '$lib/domain/showcase';

type Reply = { state: GachaState; today: string };

export type GachaStore = {
	readonly state: GachaState;
	/** The server's date, not this device's. */
	readonly today: string;
	readonly ready: boolean;
	readonly error: string;
	/** True while today's check-in is still open. */
	readonly due: boolean;
	load: () => Promise<void>;
	/** Cheap enough for every poll: asks the server again only after midnight or a failed load. */
	refresh: () => void;
	/** Resolves to the rolls earned, 0 when today was already checked in. */
	checkIn: () => Promise<number>;
	pull: (count: number) => Promise<PulledCard[]>;
	/** Replaces the cards on the member's own profile. */
	hang: (cards: HungCard[]) => Promise<void>;
	/** Another member's board. */
	profileOf: (memberId: string) => Promise<GachaProfile>;
};

/** A thin view of the member's record on the server, which decides the date, the rolls and the cards. */
export function createGachaStore(groupId: string): GachaStore {
	const path = `/api/groups/${groupId}/gacha`;
	let state = $state.raw<GachaState>(emptyGachaState());
	let today = $state('');
	let error = $state('');
	let loading = false;
	/** Kept until its reply arrives, so trying again after a lost connection cannot spend rolls twice. */
	let pending: { id: string; count: number } | null = null;

	function accept<T extends Reply>(reply: T): T {
		state = reply.state;
		today = reply.today;
		error = '';
		return reply;
	}
	const post = (action: string, body: object = {}) =>
		requestJson(`${path}/${action}`, { method: 'POST', body: JSON.stringify(body) });

	async function load() {
		if (loading) return;
		loading = true;
		try {
			accept((await requestJson(path)) as Reply);
		} catch (cause) {
			if (!today) error = cause instanceof Error ? cause.message : 'Không tải được Trại chó.';
		} finally {
			loading = false;
		}
	}

	void load();
	return {
		get state() {
			return state;
		},
		get today() {
			return today;
		},
		get ready() {
			return !!today;
		},
		get error() {
			return error;
		},
		get due() {
			return !!today && canCheckIn(state, today);
		},
		load,
		refresh() {
			if (today !== localDate(new Date())) void load();
		},
		async checkIn() {
			return accept((await post('check-in')) as Reply & { reward: number }).reward;
		},
		async hang(cards) {
			accept((await post('showcase', { cards })) as Reply);
		},
		async profileOf(memberId) {
			const reply = await requestJson(`${path}/${encodeURIComponent(memberId)}`);
			// A Worker from before the pull history leaves it out.
			return { history: [], ...reply } as GachaProfile;
		},
		async pull(count) {
			pending = pending?.count === count ? pending : { id: crypto.randomUUID(), count };
			try {
				const reply = accept(
					(await post('pull', { count, requestId: pending.id })) as Reply & { pulled: PulledCard[] }
				);
				pending = null;
				return reply.pulled;
			} catch (cause) {
				// The server answered, so nothing was spent; only a lost reply keeps the request id.
				if (cause instanceof ApiError && cause.status < 500) {
					pending = null;
					void load();
				}
				throw cause;
			}
		}
	};
}
