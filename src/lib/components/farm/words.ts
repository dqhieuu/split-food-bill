import { FINISHES, rankOf } from '$lib/domain/gacha';
import { parseKey } from '$lib/domain/farm/cards';
import { DAY_MS, HOUR_MS } from '$lib/domain/farm/config';
import type { BoxKind, CardKey, FarmState, LogEntry, Time } from '$lib/domain/farm/types';

/** Runs an action, says how it went and never throws: null means it failed and the member was told. */
export type Attempt = <T>(
	work: Promise<T>,
	done?: string | ((result: T) => string)
) => Promise<{ result: T } | null>;

/** Leaves out cards this build does not know: the server keeps them, but refuses to be told about them. */
export const knownCards = <T extends object>(change: T): T =>
	Object.fromEntries(
		Object.entries(change).map(([name, value]) => [
			name,
			Array.isArray(value) ? value.filter((key) => parseKey(key)) : value
		])
	) as T;
export const cardName = (key: string): string => parseKey(key)?.card.name ?? 'Thẻ lạ';
/** The name the member gave this dog, or the one on its card. */
export const dogName = (farm: Pick<FarmState, 'names'>, key: CardKey): string =>
	farm.names[key] || cardName(key);
/** "Có màu", "Lấp lánh"… and nothing for a plain printing. */
export function finishName(key: string): string {
	const finish = parseKey(key)?.finish;
	return !finish || finish === 'plain' ? '' : (FINISHES.find(({ id }) => id === finish)?.name ?? '');
}
export const rankName = (key: string): string => {
	const card = parseKey(key)?.card;
	return card ? rankOf(card.rank).name : '';
};

export const BOX_NAMES: Record<BoxKind, string> = {
	plain: 'thùng thường',
	good: 'thùng tốt',
	great: 'thùng xịn'
};

/** Numbers from here on are cut to three digits on the page. */
export const isShort = (n: number): boolean => Math.abs(n) >= 1_000_000;

const vi = (value: number, digits = 0) => value.toLocaleString('vi-VN', { maximumFractionDigits: digits });
export const percent = (share: number, digits = 0): string => `${vi(share * 100, digits)}%`;
export const times = (value: number): string => `x${vi(value, 2)}`;

/** 2 ngày 3 giờ · 5 giờ 20 phút · 8 phút. Rounded up, so it never says 0. */
export function timeLeft(ms: number): string {
	const minutes = Math.max(1, Math.ceil(ms / 60_000));
	const hours = Math.floor(minutes / 60);
	const days = Math.floor(hours / 24);
	if (days) return `${days} ngày${hours % 24 ? ` ${hours % 24} giờ` : ''}`;
	if (hours) return `${hours} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`;
	return `${minutes} phút`;
}
export const clockTime = (at: Time): string =>
	new Date(at).toLocaleTimeString('vi-VN', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
		timeZone: 'Asia/Ho_Chi_Minh'
	});

/** What others did, or what simply happened: worth a report and a red dot. What the member did is not. */
const HAPPENED = new Set([
	'event',
	'letter',
	'feast-prize',
	'trade-asked',
	'trade-done',
	'trade-declined',
	'robbed',
	'guarded',
	'bite',
	'review',
	'unmasked',
	'flyer',
	'gps'
]);
export const happened = ({ type, who }: LogEntry, actor: string): boolean =>
	HAPPENED.has(type) || (type.startsWith('feed-') && who !== actor);
