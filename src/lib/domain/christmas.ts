/** The Christmas pack of 2026. Dates are local ones, as the server counts days, so the event turns at midnight. */
export const CHRISTMAS = {
	/** First day of the event. */
	from: '2026-12-24',
	/** First day after it. */
	until: '2026-12-26',
	/** During the event a card of the pack is this many times as likely as another card of its rank. */
	boost: 2,
	/** On top of what the check-in of a day brings anyway. */
	rolls: 50
} as const;

export const CHRISTMAS_CARDS: string[] = [
	'cheems-cuoi-cheems-loc',
	'cheems-strong-santa',
	'satan-gia-santa',
	'cheemsdoru',
	'cheems-ket-ong-khoi',
	'santa-cuoi-cheems',
	'cho-claus',
	'cheems-loc',
	'christmausage',
	'pug-hop-qua',
	'chocobomb',
	'keo-gay-xuong',
	'cun-tuyet',
	'banh-gung-cun',
	'banh-khuc-cay-cun'
];
const pack = new Set(CHRISTMAS_CARDS);

export const isChristmas = (today: string): boolean => today >= CHRISTMAS.from && today < CHRISTMAS.until;

/** How often a card lies in the pool of its rank: not before the event, more often during it, then like any other. */
export function shareOf(cardId: string, today: string): number {
	if (!pack.has(cardId)) return 1;
	if (today < CHRISTMAS.from) return 0;
	return isChristmas(today) ? CHRISTMAS.boost : 1;
}
/** Extra rolls for checking in on this day. */
export const christmasRolls = (today: string): number => (isChristmas(today) ? CHRISTMAS.rolls : 0);
