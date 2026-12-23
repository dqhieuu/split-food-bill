import { FINISHES, RANKS } from '../gacha';
import { localDate } from '../ledger';
import { parseKey } from './cards';
import { DAY_MS } from './config';
import { farmEvent, LETTERS, raidEvent, type RaidEvent } from './events';
import { RECIPES } from './food';
import { ITEMS } from './items';
import { rarityFactor } from './raid';
import type { CardKey, LogEntry, RecipeId, Time } from './types';

type Names = (uid: string) => string;
type Write = (entry: LogEntry, words: ReturnType<typeof wordsFor>) => string;

const number = (value: number) => value.toLocaleString('vi-VN');
/** Two decimals only where one would hide too much. Never 0% for what can happen or 100% for what can fail. */
function percent(chance: number): string {
	if (chance > 0 && chance < 0.0001) return 'dưới 0,01%';
	const shown = chance < 1 ? Math.min(99.9, 100 * chance) : 100;
	return `${shown.toLocaleString('vi-VN', { maximumFractionDigits: chance < 0.1 ? 2 : 1 })}%`;
}
/** Closes a sentence that does not end in a mark of its own. */
const stop = (text: string) => (/[.!?]"?$/.test(text) ? text : `${text}.`);
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const BADGE_LEVELS = ['Đồng', 'Bạc', 'Vàng', 'Bạch kim', 'Kim cương'];
const BOX_NAMES: Record<string, string> = { good: 'thùng tốt', great: 'thùng xịn' };

/** The parts of a sentence. Whatever an entry lacks, or this build does not know, gets a vague word instead. */
function wordsFor(entry: LogEntry, name: Names) {
	const { who, other, event, item, value, chance } = entry;
	const cardName = (key: string | undefined) => parseKey(key ?? '')?.card.name;
	const level = value === undefined ? '' : ` lên +${number(value)}`;
	const met = raidEvent(event);
	const [rank, finish] = (event ?? '').split(':');
	const bin = [RANKS.find(({ id }) => id === rank), FINISHES.find(({ id }) => id === finish)];
	const change = !met?.points ? '' : met.points > 0 ? 'lên ' : 'còn ';
	return {
		/** A masked thief has no `who`. */
		who: who ? name(who) : 'Kẻ lạ mặt',
		whom: who ? name(who) : 'kẻ lạ mặt',
		other: other ? name(other) : 'hàng xóm',
		dog: cardName(entry.key) ?? 'một con chó lạ',
		/** With its plus level, when it has one. */
		dogPlus: `${cardName(entry.key) ?? 'một con chó lạ'}${value ? ` +${number(value)}` : ''}`,
		/** The second card of a trade travels in `event`. */
		given: cardName(event) ?? 'một thẻ khác',
		dish: cardName(entry.key) ?? 'một món lạ',
		/** Different cards cooked together have no `key`; their rank and printing travel in `event`. */
		batch:
			cardName(entry.key) ??
			(bin[0] && bin[1] ? `một mẻ ${bin[0].name} ${bin[1].name.toLowerCase()}` : 'một mẻ thẻ trộn'),
		item: (item && ITEMS[item]?.name) || 'một món lạ',
		count: number(value ?? 0),
		level,
		odds: chance === undefined ? '' : `, tỉ lệ ${percent(chance)}`,
		each: chance === undefined ? '' : `, mỗi thẻ có tỉ lệ ${percent(chance)}`,
		more: chance === undefined ? '' : `, tỉ lệ thêm một thẻ là ${percent(chance)}`,
		left: chance === undefined ? '' : ` Tỉ lệ ${change}${percent(chance)}.`,
		/** The owner reads the title only: the story speaks to the thief. */
		met: met ? ` ${metTitle(met)}.` : '',
		story: met ? ` ${metTitle(met)}. ${stop(met.text)}` : ''
	};
}
const metTitle = ({ title, points }: RaidEvent) =>
	points ? `${title} (${points > 0 ? '+' : ''}${points}%)` : title;

const feedEvent: Write = (entry, { who, whom, other }) => {
	if (entry.event === 'mine') return `${who} dẫm phải mìn lúc đi trộm. Cả xóm biết vì mùi.`;
	if (entry.event === 'dashcam') return `Camera hành trình quay được cảnh ${whom} đi trộm, góc rất xấu.`;
	if (entry.event === 'warden')
		return `Tổ trưởng dân phố hỏi chó nhà ai sủa to thế. Cả đàn nhà ${whom} chỉ sang nhà ${other}.`;
	const raid = raidEvent(entry.event);
	if (raid) return `${who} đi trộm và gặp chuyện: ${raid.title}.`;
	const farm = farmEvent(entry.event);
	return farm ? `Nhà ${whom}: ${farm.title}. ${stop(farm.text)}` : `Nhà ${whom} vừa có chuyện lạ.`;
};

const SENTENCES = {
	// Tab "Trại của tôi".
	open: () => 'Dựng xong cái chòi rách đầu tiên. Đàn chó nhìn quanh và quyết định tạm chấp nhận.',
	event: ({ event, item, other }, words) => {
		const farm = farmEvent(event);
		if (!farm) return 'Ở trại vừa có chuyện, nhưng không con nào chịu kể.';
		const found = item ? ` Được thêm ${words.item}.` : '';
		const blamed = other ? ` Loa phường ghi tên ${words.other}.` : '';
		return `${farm.title}. ${stop(farm.text)}${found}${blamed}`;
	},
	collect: () => 'Bạn thu xương. Cả đàn nhìn theo tiếc nuối.',
	upgrade: ({ value }) => (value ? `Trại lên cấp ${number(value)}.` : 'Trại lên cấp mới.'),
	'auto-in': (_, { dog }) => `Tự xếp: ${dog} ra trại kiếm xương.`,
	'auto-out': (_, { dog }) => `Tự xếp: ${dog} vào nhà nghỉ, nhường chỗ cho con khác.`,
	layout: () => 'Bạn xếp lại đàn chó.',
	sell: ({ value }, { dog, count }) => `Bán ${value ? `${count} bản` : 'bản'} trùng của ${dog}.`,
	badge: ({ value }) => {
		const level = BADGE_LEVELS[(value ?? 0) - 1];
		return `Nhận thưởng thành tựu${level ? ` bậc ${level}` : ''}. Cả đàn vỗ tay bằng đuôi.`;
	},
	box: ({ event }, { item }) => `Mở ${BOX_NAMES[event ?? ''] ?? 'thùng đồ'}, được ${item}.`,
	'box-lost': (_, { item }) => `Mở thùng ra ${item}, nhưng túi đầy rồi. Đàn chó tha đi chơi mất.`,
	use: ({ key }, { item, dog }) => (key ? `Dùng ${item} cho ${dog}.` : `Dùng ${item}.`),
	merge: (_, { item }) => `Ghép 3 món đồ thừa, ra ${item}.`,
	buy: (_, { item }) => `Mua ${item} ở tiệm tạp hóa.`,
	eat: (_, { dish }) => `Dọn món ${dish}. Sạch bát trong 6 giây.`,
	cook: ({ event }) => {
		const recipe = RECIPES[event as RecipeId];
		return recipe ? `Nấu thực đơn ${recipe.name}: ${stop(recipe.text)}` : 'Nấu một thực đơn bí ẩn.';
	},
	feast: ({ value }, { count }) => `Góp món vào bàn tiệc chung${value ? `, thêm ${count} điểm` : ''}.`,
	'feast-prize': ({ event }) => `Bàn tiệc chung đủ mốc, nhận ${BOX_NAMES[event ?? ''] ?? 'thùng thường'}.`,
	name: (_, { dog }) => `Đặt tên mới cho ${dog}. Gọi ba lần nó mới quay lại.`,
	dress: (_, { dog }) => `Mặc đồ mới cho ${dog}. Nó đi hai vòng cho cả đàn ngắm.`,
	dye: (_, { dog }) => `Nhuộm lông cho ${dog}. Nó soi gương 40 phút.`,
	era: () => 'Bạn đổi cảnh trại. Đàn chó đi lạc mất một lúc.',
	temple: () => 'Góp xương xây Đình làng cún.',
	trophy: ({ value }, { count }) =>
		value ? `Gắn thêm một Sao, tổng cộng ${count} Sao.` : 'Gắn thêm một Sao.',
	letter: ({ value }, { dog }) => `Thư của ${dog}: "${LETTERS[value ?? 0] ?? LETTERS[0]}"`,

	// Trading, also in "Trại của tôi".
	'trade-offer': (_, { other, dog, given }) => `Mời ${other} đổi: đưa ${given}, lấy ${dog}.`,
	'trade-asked': (_, { who, dog, given }) => `${who} muốn đổi ${dog} lấy ${given} của bạn.`,
	'trade-done': (_, { other, dog, given }) => `Đổi thẻ với ${other}: đưa ${given}, nhận ${dog}.`,
	'trade-declined': (_, { other }) => `Lời mời đổi thẻ với ${other} bị từ chối.`,
	'trade-cancelled': (_, { other }) => `Lời mời đổi thẻ với ${other} đã hủy.`,

	// Tab "Trộm cắp", as the thief reads it.
	'raid-won': (_, { other, dogPlus, story, left }) =>
		`Bạn trèo vào nhà ${other}, nhắm ${dogPlus}.${story}${left} Ôm được về!`,
	'raid-revenge': (_, { other, dogPlus, story, left }) =>
		`Bạn sang nhà ${other} đòi lại ${dogPlus}.${story}${left} Đòi được rồi!`,
	'raid-lost': (_, { other, dogPlus, story, left }) =>
		`Bạn trèo vào nhà ${other}, nhắm ${dogPlus}.${story}${left} Trượt, còn bị chó cắn.`,
	'raid-escaped': (_, { other, dogPlus, story, left }) =>
		`Bạn trèo vào nhà ${other}, nhắm ${dogPlus}.${story}${left} Trượt, nhưng chạy thoát không mất gì.`,
	'raid-cancelled': (_, { other, story }) =>
		`Bạn định sang nhà ${other}.${story} Hủy chuyến, vẫn còn lượt trộm.`,
	'raid-gift': (_, { item }) => `Trộm chó thì chưa biết, nhưng nhặt được ${item}.`,

	// Tab "Trộm cắp", as the owner reads it.
	robbed: (_, { who, met, left, dogPlus }) => `${who} trèo vào nhà.${met}${left} Mất ${dogPlus}.`,
	guarded: (_, { who, dogPlus, met, left }) => `${who} trèo vào nhà, nhắm ${dogPlus}.${met}${left} Trượt.`,
	bite: ({ key }, { whom, dog }) => `${key ? capital(dog) : 'Cả đàn'} cắn ${whom} rồi đi ngủ tiếp.`,
	review: (_, { who }) => `${who} để lại nhận xét: "Trại đẹp quá, 5 sao."`,
	unmasked: (_, { whom }) => `Khẩu trang cũng vô ích. Kẻ trộm là ${whom}.`,
	flyer: (_, { whom }) => `Tờ rơi dán khắp xóm. Có người chỉ mặt: kẻ trộm là ${whom}.`,
	gps: (_, { whom, dog }) => `Vòng GPS kêu bíp bíp. Đang ở nhà ${whom}: ${dog}.`,

	// Tab "Lò".
	'smash-up': (_, { dog, level, odds }) => `Đập ${dog}${level}${odds}. Lên!`,
	'smash-keep': (_, { dog, level, odds }) => `Đập ${dog}${level}${odds}. Trượt, vẫn giữ cấp.`,
	'smash-drop': (_, { dog, level, odds }) => `Đập ${dog}${level}${odds}. Tụt một cấp.`,
	'smash-break': (_, { dog, level, odds }) => `Đập ${dog}${level}${odds}. Vỡ.`,
	'pot-start': ({ value }, { count }) =>
		`Ném ${value ? `${count} thẻ` : 'một đống thẻ'} vào nồi và châm lửa.`,
	'pot-boil': ({ value }, { count, each }) =>
		`Đun một lượt${each}: ${value ? count : 'không'} thẻ${value ? '' : ' nào'} lên đời.`,
	'pot-burn': (_, { count }) => `Có mùi khét. ${count} thẻ cháy trong nồi.`,
	'pot-take': ({ value }, { count }) => `Vớt ${value ? `${count} thẻ` : 'thẻ'} ra khỏi nồi.`,
	low: ({ value }, { batch, more, count }) =>
		`Nấu lửa nhỏ ${batch}${more}. ${value ? `Ra ${count} thẻ xịn hơn` : 'Chưa ra thẻ nào'}.`,
	'swap-won': (_, { dog, odds }) => `Đánh bạc lấy ${dog}${odds}. Trúng!`,
	'swap-lost': (_, { dog, odds }) => `Đánh bạc lấy ${dog}${odds}. Trượt, phôi bay theo khói.`,

	// Tab "Sổ xương", one for each source and sink.
	'earn-farm': () => 'Đàn chó kiếm được xương.',
	'earn-sell': () => 'Bán thẻ trùng lấy xương.',
	'earn-badge': () => 'Thưởng thành tựu.',
	'earn-event': () => 'Chuyện nhảm ở trại, lần này có lãi.',
	'earn-bite': (_, { whom }) => `Tiền đền của ${whom} sau khi bị chó cắn.`,
	'spend-upgrade': ({ value }) => (value ? `Nâng trại lên cấp ${number(value)}.` : 'Nâng cấp trại.'),
	'spend-shop': () => 'Mua đồ ở tiệm tạp hóa.',
	'spend-trade': () => 'Phí trao đổi thẻ.',
	'spend-smash': () => 'Phí chó chặt. Thợ lò không làm không công.',
	'spend-raid': () => 'Đi trộm hụt, bị chó cắn và phải đền.',
	'spend-dress': () => 'Sắm đồ cho chó.',
	'spend-dye': () => 'Phí nhuộm lông.',
	'spend-temple': () => 'Góp xây Đình làng cún.',
	'spend-trophy': () => 'Mua Sao để khoe.',
	'spend-event': () => 'Chuyện nhảm ở trại, lần này lỗ.',
	'spend-overflow': () => 'Ví đầy, xương tràn ra ngoài và bị tha mất.',

	// Tab "Loa phường", read by the whole group.
	'feed-robbed': (_, { who, dogPlus, other }) => `${who} trộm mất ${dogPlus} của ${other}.`,
	'feed-revenge': (_, { who, dogPlus, other }) => `${who} sang tận nhà ${other} đòi lại ${dogPlus}.`,
	'feed-trade': (_, { who, other, dog, given }) => `${who} đổi ${given} lấy ${dog} của ${other}.`,
	'feed-plus': (_, { who, dog, level }) => `${who} đập ${dog}${level}. Cả xóm nghe tiếng búa.`,
	'feed-broken': (_, { whom, dogPlus }) => `Một phút mặc niệm cho ${dogPlus} của ${whom}.`,
	'feed-ur': (_, { who, dog }) => `${who} vừa cho ra lò ${dog}. Cả xóm xin vía.`,
	'feed-event': feedEvent,
	'feed-party': (_, { who }) => `${who} mở tiệc sinh nhật. Cả nhóm kiếm thêm 10% trong 24 giờ.`,
	'feed-temple': ({ value }, { count }) =>
		`Đình làng cún đã góp đủ ${value ? `${count} xương` : 'một mốc mới'}. Cả nhóm có cảnh mới.`
} satisfies Record<string, Write>;

export type LogType = keyof typeof SENTENCES;
export const LOG_TYPES = Object.keys(SENTENCES) as LogType[];

/** One entry in words. Bones are not mentioned: they have a column of their own. */
export function sentence(entry: LogEntry, name: Names): string {
	const write: Write | undefined = Object.hasOwn(SENTENCES, entry.type)
		? SENTENCES[entry.type as LogType]
		: undefined;
	return write
		? capital(write(entry, wordsFor(entry, name)))
		: 'Có chuyện mới. Vui lòng tải lại trang để đọc.';
}

const localDay = (at: Time) => Date.parse(`${localDate(new Date(at))}T00:00:00Z`) / DAY_MS;
/** The first of the highest scores, so on a tie the newest entry wins. */
const highest = <T>(list: T[], score: (value: T) => number): T | undefined =>
	list.reduce<T | undefined>(
		(best, value) => (best === undefined || score(value) > score(best) ? value : best),
		undefined
	);
function mostNamed(uids: (string | undefined)[]): string | undefined {
	const counts = new Map<string, number>();
	for (const uid of uids) if (uid) counts.set(uid, (counts.get(uid) ?? 0) + 1);
	return highest([...counts], ([, count]) => count)?.[0];
}

/**
 * The bulletin of the last whole week, Monday to Sunday by local date. `feed` is newest first. A dog taken back in
 * revenge counts for its last owner's bad luck, but does not make anyone the thief of the week.
 */
export function weekly(
	feed: LogEntry[],
	now: Time
): { thief?: string; victim?: string; top?: LogEntry; saddest?: LogEntry; unlucky?: string } {
	const today = localDay(now);
	const monday = today - ((new Date(today * DAY_MS).getUTCDay() + 6) % 7);
	const week = feed.filter(({ at }) => localDay(at) >= monday - 7 && localDay(at) < monday);
	const of = (...types: LogType[]) => week.filter(({ type }) => (types as string[]).includes(type));
	const robbed = of('feed-robbed');
	const taken = of('feed-robbed', 'feed-revenge');
	const broken = of('feed-broken');
	const worth = ({ key, value }: LogEntry) => 1 / rarityFactor(key as CardKey, value ?? 0);
	const gone = week.filter(
		(entry) => (taken.includes(entry) || broken.includes(entry)) && parseKey(entry.key ?? '')
	);
	const mines = of('feed-event').filter(({ event }) => event === 'mine' || event === 'dashcam');
	return {
		thief: mostNamed(robbed.map(({ who }) => who)),
		victim: mostNamed(taken.map(({ other }) => other)),
		top: highest(of('feed-plus'), ({ value }) => value ?? 0),
		saddest: highest(gone, worth),
		unlucky: mostNamed([...taken.map(({ other }) => other), ...[...broken, ...mines].map(({ who }) => who)])
	};
}
