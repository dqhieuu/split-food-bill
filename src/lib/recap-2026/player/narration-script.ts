import type { RecapData } from '../types';
import type { sceneDurations } from './desktop/timeline';

export type NarrationScene = keyof typeof sceneDurations;

export type NarrationLine = {
	scene: NarrationScene;
	text: string;
};

const ONES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];

/** Hiragana reading of a non-negative integer so the Japanese reader never guesses digits. */
export function japaneseNumber(value: number): string {
	const n = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
	if (n === 0) return 'ゼロ';
	if (n >= 10_000)
		return String(n)
			.split('')
			.map((digit) => (digit === '0' ? 'ゼロ' : ONES[Number(digit)]))
			.join('');

	const thousands = Math.floor(n / 1000);
	const hundreds = Math.floor((n % 1000) / 100);
	const tens = Math.floor((n % 100) / 10);
	const ones = n % 10;
	let out = '';
	if (thousands) out += thousands === 1 ? 'せん' : thousands === 8 ? 'はっせん' : `${ONES[thousands]}せん`;
	if (hundreds)
		out +=
			hundreds === 3
				? 'さんびゃく'
				: hundreds === 6
					? 'ろっぴゃく'
					: hundreds === 8
						? 'はっぴゃく'
						: hundreds === 1
							? 'ひゃく'
							: `${ONES[hundreds]}ひゃく`;
	if (tens) out += tens === 1 ? 'じゅう' : `${ONES[tens]}じゅう`;
	if (ones) out += ONES[ones];
	return out;
}

const TITLE_JA: Record<string, string> = {
	'Quân vương': 'おうさま',
	'Công tước': 'デューク',
	'Hầu tước': 'マルキス',
	'Quý tộc': 'きぞく',
	'Thường dân': 'ふつうの ひと',
	'Nô bộc': 'げぼく',
	'Thành viên': 'メンバー'
};

const PERSONA_JA: Record<string, string> = {
	'feast-king': 'たべもの おうさま',
	'table-legend': 'たべもの たつじん',
	'big-spender': 'おおもの しんし',
	'social-soul': 'たべとも の たましい',
	'steady-member': 'なかま の たべとも'
};

/** Builds scene-by-scene Japanese narration from the live recap data. */
export function buildNarrationScript(data: RecapData): NarrationLine[] {
	const {
		meta,
		summary,
		peakMonth,
		topDishes,
		topPlaces,
		topCompanions,
		totalCompanions,
		calendar,
		payments
	} = data;
	const year = japaneseNumber(meta.year);
	const topCompanion = topCompanions[0];
	const topPlace = topPlaces[0];

	const mealsText =
		summary.mealsJoined === 0
			? 'こんねんは まだ いっしょに たべていないみたい。'
			: summary.mealsRank === 1
				? `いっしょに たべたのは、${japaneseNumber(summary.mealsJoined)}かい！みんなの なかで いちばんだよ！`
				: `いっしょに たべたのは、${japaneseNumber(summary.mealsJoined)}かい！みんなの なかで ${japaneseNumber(summary.mealsRank)}ばんめ だよ！`;

	const spendingText =
		summary.organizedBills === 0
			? 'こんねんは おごってもらう ばんが おおかったね！'
			: `おごってくれたのは、${japaneseNumber(summary.organizedBills)}かい！ありがとう！`;

	const monthlyText =
		peakMonth.meals === 0
			? 'まだ たべた きろくが ないみたい。'
			: `いちばん たべたのは、${japaneseNumber(peakMonth.month)}がつ！${japaneseNumber(peakMonth.meals)}かい たべたんだよ！`;

	const dishesText = topPlace
		? `おいしい おみせに、${japaneseNumber(topPlace.count)}かいも いったんだね！だいすきな メニューも みつけたよ！`
		: topDishes.length > 0
			? `だいすきな メニューを、${japaneseNumber(topDishes[0].count)}かい たべたんだね！`
			: 'おいしい おみせを たくさん みつけたね！';

	const companionsText =
		totalCompanions === 0
			? 'こんねんは ひとりで たべたのかな？'
			: topCompanion
				? `いっしょに たべた ともだちは、${japaneseNumber(totalCompanions)}にん！だいなかよしとは、${japaneseNumber(topCompanion.sharedBills)}かい！`
				: `いっしょに たべた ともだちは、${japaneseNumber(totalCompanions)}にん！`;

	const calendarText =
		`たべた ひは、${japaneseNumber(calendar.activeDays)}にち！` +
		(calendar.longestStreak > 0
			? `れんぞく ${japaneseNumber(calendar.longestStreak)}にちも たべたんだね！`
			: 'たくさん たべた いちねんだったね！');

	const royalText = `としの おわりは、${TITLE_JA[payments.title] ?? 'メンバー'}！ランキングは ${japaneseNumber(payments.rank)}い だよ！`;

	const personaText = `あなたの たべものキャラクターは、${PERSONA_JA[data.persona.id] ?? 'たべとも'}！にあってるかな？`;

	return [
		{ scene: 'opening', text: `みんな、こんにちは！${year}ねんを、ふりかえろう！` },
		{ scene: 'meals', text: mealsText },
		{ scene: 'spending', text: spendingText },
		{ scene: 'monthly', text: monthlyText },
		{ scene: 'dishes', text: dishesText },
		{ scene: 'companions', text: companionsText },
		{ scene: 'calendar', text: calendarText },
		{ scene: 'royal', text: royalText },
		{ scene: 'persona', text: personaText },
		{ scene: 'end', text: 'ありがとう！また らいねんも、いっしょに たべようね！' }
	];
}
