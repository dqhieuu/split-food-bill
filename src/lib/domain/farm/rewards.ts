import { TIERS, type Badge, type Tier } from '../achievements';
import { BADGES_PER_DAY, BADGE_BONES } from './config';
import { earn } from './income';
import { walletCap } from './levels';
import type { BoxKind, FarmState } from './types';

const TIER_BOX: Record<Tier['id'], BoxKind> = {
	bronze: 'plain',
	silver: 'plain',
	gold: 'good',
	platinum: 'good',
	diamond: 'great'
};

/**
 * Pays achievement levels not paid before, a few a day. A level that no longer fits in the wallet waits, so its bones
 * are never lost. `today` is the member's local date.
 */
export function claimBadges(
	f: FarmState,
	badges: Badge[],
	today: string
): { farm: FarmState; claimed: { id: string; level: number; bones: number; box: BoxKind }[] } {
	// A date before the last claim means a clock turned back: that day stays used.
	const sameDay = f.claims.date >= today;
	const date = sameDay ? f.claims.date : today;
	let count = sameDay ? f.claims.count : 0;
	let farm = f;
	const claimed: { id: string; level: number; bones: number; box: BoxKind }[] = [];
	for (const { achievement, level: reached } of badges) {
		const { id, levels } = achievement;
		for (let level = (f.claimed[id] ?? 0) + 1; level <= reached; level++) {
			if (count >= BADGES_PER_DAY || walletCap(farm) - farm.bones < BADGE_BONES) break;
			const box = TIER_BOX[TIERS[TIERS.length - levels.length + level - 1].id];
			farm = earn(farm, 'badge', BADGE_BONES).farm;
			farm = {
				...farm,
				boxes: { ...farm.boxes, [box]: (farm.boxes[box] ?? 0) + 1 },
				claimed: { ...farm.claimed, [id]: level },
				claims: { date, count: ++count }
			};
			claimed.push({ id, level, bones: BADGE_BONES, box });
		}
	}
	return { farm, claimed };
}
