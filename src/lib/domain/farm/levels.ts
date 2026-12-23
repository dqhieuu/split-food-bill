import { MAX_LEVEL, TROPHY_DAYS, TROPHY_GROWTH, WALLET_UPGRADES } from './config';
import type { FarmState } from './types';

export type LevelInfo = {
	level: number;
	/** Id in `ERAS`, from 1 to 8. */
	era: number;
	eraName: string;
	/** What this level adds to the farm. */
	prop: string;
	slots: number;
	/** Every dog earns this many times its level 1 income. */
	factor: number;
	/** What reaching this level costs, so 0 for the first. */
	price: number;
	unlock?: string;
};

/** The eight scenes; `from` is the first level that shows it. Switching between them is free from level 60. */
export const ERAS: { id: number; name: string; days: number; from: number }[] = [
	{ id: 1, name: 'Chòi rách', days: 0, from: 1 },
	{ id: 2, name: 'Chòi vá tôn', days: 0, from: 10 },
	{ id: 3, name: 'Nhà cấp bốn', days: 0, from: 20 },
	{ id: 4, name: 'Nhà có sân', days: 0, from: 30 },
	{ id: 5, name: 'Trang trại', days: 0, from: 40 },
	{ id: 6, name: 'Biệt thự cún', days: 0, from: 50 },
	{ id: 7, name: 'Cung điện cún', days: 0, from: 60 },
	{ id: 8, name: 'Six Seven', days: 0, from: 67 }
];

// One line per era.
// prettier-ignore
const PROPS = [
	'Chòi rách', 'Bát mẻ', 'Ổ rơm', 'Bóng đèn dây', 'Cổng tre', 'Chum nước', 'Dây phơi', 'Ghế nhựa đỏ', 'Bếp than',
	'Mái tôn', 'Bạt xanh', 'Quạt con cóc', 'Giếng khoan', 'Võng', 'Hàng rào lưới B40', 'Loa kéo', 'Bàn nhậu inox', 'Xe wave cũ', 'Cây chuối',
	'Tường gạch', 'Mái ngói', 'Cửa cuốn', 'Tủ lạnh', 'Bàn thờ thần tài', 'Tivi lồi', 'Máy lạnh', 'Gara Exciter', 'Cây khế', 'Bồn nước inox',
	'Sân gạch', 'Hồ cá Koi', 'Xích đu', 'Vườn rau', 'Tiểu cảnh', 'Bếp nướng BBQ', 'Giàn hoa giấy', 'Cổng sắt', 'Đèn lồng Hội An', 'Ghế đá',
	'Đồng cỏ', 'Chuồng gỗ lớn', 'Máy cày', 'Cối xay gió', 'Ao vịt', 'Nhà kho', 'Vườn cà phê', 'Ruộng bậc thang', 'Khinh khí cầu', 'Đường đua cún',
	'Biệt thự', 'Hồ bơi', 'Đài phun nước', 'Phòng karaoke', 'Rạp phim', 'Sân bóng rổ', 'Siêu xe', 'Bar sân thượng', 'Phòng gym cún', 'Sân trực thăng',
	'Cung điện', 'Tượng vàng', 'Ngai xương', 'Rồng đá thời Lý', 'Trống đồng', 'Vườn thượng uyển', 'Cổng trời',
	'Đài Six Seven'
];

const UNLOCKS: Record<number, string> = {
	2: 'Lò đập phôi',
	3: 'Trao đổi thẻ',
	5: 'Trộm, chó canh cổng, bẫy số 1',
	8: 'Tiệm tạp hóa',
	10: 'Ghép vật phẩm',
	12: 'Chó đánh hơi',
	15: 'Đặt tên và mặc đồ cho chó',
	20: 'Kho chứa 30 giờ',
	24: 'May mắn +10',
	25: 'Bẫy số 2',
	28: 'May mắn +10',
	30: 'Tiệm nhuộm lông',
	35: 'Kho chứa 36 giờ',
	40: 'Chó canh thứ hai',
	45: 'Trao đổi 5 lần/ngày',
	50: 'Tiệm có thêm 1 ô hàng hiếm',
	55: 'Kho chứa 48 giờ',
	60: 'Đổi cảnh trại giữa các thời kỳ',
	61: 'May mắn +10',
	67: '20 chỗ chó, cảnh bí mật, mở Sao'
};

export const slotsAt = (level: number): number => (level >= MAX_LEVEL ? 20 : 2 + Math.floor((level - 1) / 4));
export const factorAt = (level: number): number => (100 + 4 * (level - 1)) / 100;

const rawIncome = (level: number) =>
	slotsAt(level) * (10_000 + 22_000 * ((level - 1) / 66) ** 0.7) * factorAt(level);
/** Bones a day of a typical farm at this level: the yardstick for every price. */
export const standardIncome = (level: number): number => Math.round(rawIncome(level));
/** A price in days of standard income. */
export const inDays = (level: number, days: number): number => Math.round(standardIncome(level) * days);

/** Three significant digits, which is how prices read best. */
function round3(value: number): number {
	const step = 10 ** (Math.floor(Math.log10(value)) - 2);
	return Math.round(value / step) * step;
}
/** One day of income at first, about 21 days at the end. */
const priceToLeave = (level: number) => round3(rawIncome(level) * (1 + 20 * (level / 66) ** 1.3));

export const LEVELS: LevelInfo[] = PROPS.map((prop, index) => {
	const level = index + 1;
	const { id, name } = ERAS.findLast(({ from }) => level >= from) ?? ERAS[0];
	return {
		level,
		era: id,
		eraName: name,
		prop,
		slots: slotsAt(level),
		factor: factorAt(level),
		price: index ? priceToLeave(index) : 0,
		unlock: UNLOCKS[level]
	};
});

/** Price of the next level, or null at the top. */
export const upgradePrice = (level: number): number | null => LEVELS[level]?.price ?? null;

export const storageHours = (level: number, clock: boolean): number =>
	(level >= 55 ? 48 : level >= 35 ? 36 : level >= 20 ? 30 : 24) + (clock ? 12 : 0);

export const trophyPrice = (owned: number): number => inDays(MAX_LEVEL, TROPHY_DAYS * TROPHY_GROWTH ** owned);
/** Only a net against mistakes: never lower than for the last level, so an early sale of a rare dog always fits. */
export const walletCap = ({ level, trophies }: Pick<FarmState, 'level' | 'trophies'>): number =>
	WALLET_UPGRADES * Math.max(LEVELS[MAX_LEVEL - 1].price, upgradePrice(level) ?? trophyPrice(trophies));

/** 236.000 · 1,24 triệu · 3,5 tỉ. Cut rather than rounded, so a wallet never looks fuller than it is. */
export function shortBones(n: number): string {
	const whole = Math.trunc(Math.abs(n));
	const sign = n < 0 && whole ? '-' : '';
	if (whole < 1_000_000) return sign + whole.toLocaleString('vi-VN');
	const step = 10 ** (String(whole).length - 3);
	const [unit, word] = whole < 1_000_000_000 ? [1_000_000, 'triệu'] : [1_000_000_000, 'tỉ'];
	const cut = (Math.floor(whole / step) * step) / unit;
	return `${sign}${cut.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ${word}`;
}
