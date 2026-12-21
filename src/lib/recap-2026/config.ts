/** Event configuration for the 2026 recap. Delete this folder after the season. */
export const RECAP_YEAR = 2026;
export const RECAP_START_DATE = `${RECAP_YEAR}-01-01`;
export const RECAP_SOUNDTRACK_URL = '/recap-2026/soundtrack.mp3';

/** Calendar day (`YYYY-MM-DD`) in Asia/Ho_Chi_Minh. */
export function localDateInVietnam(date = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Asia/Ho_Chi_Minh',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(date);
}

/**
 * Last included day: min(today in Vietnam, 31 December of the recap year).
 * While the year is still running the recap updates daily; afterwards it is
 * frozen at the end of the year.
 */
export function getRecapCutoffDate(now = new Date(), year = RECAP_YEAR): string {
	const today = localDateInVietnam(now);
	const endOfYear = `${year}-12-31`;
	return today < endOfYear ? today : endOfYear;
}

/** Formats a `YYYY-MM-DD` key as `dd/mm/yyyy`. */
export function formatRecapDateKey(key: string): string {
	const [y, m, d] = key.split('-');
	return `${d}/${m}/${y}`;
}
