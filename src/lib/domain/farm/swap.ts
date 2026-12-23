import { FINISH_IDS } from '../check-in';
import { cardPoints, printingOf } from './smash';
import type { CardCount, CardKey } from './types';

/** Chance to get `target` for this many fodder points. More always helps, 100% is never reached. */
export function swapChance(points: number, target: CardKey): number {
	const x = points / cardPoints(target);
	return x / (x + 1.2);
}

/** Why this fodder cannot be swapped for `target`, in Vietnamese; null when it can. */
export function swapProblem(fodder: CardCount[], target: CardKey): string | null {
	const wanted = printingOf(target);
	if (wanted.card.kind !== 'dog') return 'Bạc chỉ chơi để lấy chó.';
	if (!fodder.length) return 'Vui lòng bỏ phôi vào.';
	const printings = fodder.map(({ key }) => printingOf(key));
	if (printings.some(({ card }) => card.kind !== 'dog')) return 'Phôi phải là thẻ chó.';
	const least = FINISH_IDS.indexOf(wanted.finish);
	return printings.some(({ finish }) => FINISH_IDS.indexOf(finish) < least)
		? 'Phôi phải có kiểu in bằng hoặc xịn hơn con muốn lấy.'
		: null;
}
