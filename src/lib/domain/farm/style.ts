import { FEE_DAYS } from './config';
import { inDays } from './levels';

export { ERAS } from './levels';

/** `days` is the price in days of standard income. */
export type StyleItem = { id: string; name: string; days: number };

export const HATS: StyleItem[] = [
	{ id: 'non-la', name: 'Nón lá', days: 0.3 },
	{ id: 'mu-tai-beo', name: 'Mũ tai bèo', days: 0.4 },
	{ id: 'mu-len', name: 'Mũ len', days: 0.5 },
	{ id: 'mu-luoi-trai', name: 'Mũ lưỡi trai', days: 0.6 },
	{ id: 'non-bao-hiem', name: 'Nón bảo hiểm', days: 0.8 },
	{ id: 'mu-dau-bep', name: 'Mũ đầu bếp', days: 1 },
	{ id: 'khan-dong', name: 'Khăn đóng', days: 1.2 },
	{ id: 'mu-phu-thuy', name: 'Mũ phù thủy', days: 1.5 },
	{ id: 'vuong-mien', name: 'Vương miện', days: 2 }
];
export const COLLARS: StyleItem[] = [
	{ id: 'vong-da', name: 'Vòng da', days: 0.3 },
	{ id: 'vong-chuong', name: 'Vòng chuông', days: 0.4 },
	{ id: 'khan-ran', name: 'Khăn rằn', days: 0.6 },
	{ id: 'no-buom', name: 'Nơ bướm', days: 0.8 },
	{ id: 'vong-hoa', name: 'Vòng hoa', days: 1 },
	{ id: 'vong-dinh', name: 'Vòng đinh', days: 1.3 },
	{ id: 'day-chuyen-vang', name: 'Dây chuyền vàng', days: 2 }
];
export const DYES: (StyleItem & { color: string })[] = [
	{ id: 'nau-ca-phe', name: 'Nâu cà phê', days: 1, color: '#8a5a3c' },
	{ id: 'cam-dat', name: 'Cam đất', days: 1, color: '#d9763f' },
	{ id: 'xanh-ngoc', name: 'Xanh ngọc', days: 1.5, color: '#3fb8a5' },
	{ id: 'xanh-troi', name: 'Xanh trời', days: 1.5, color: '#5aa9e6' },
	{ id: 'hong-phan', name: 'Hồng phấn', days: 2, color: '#f19ab8' },
	{ id: 'tim-khoai-mon', name: 'Tím khoai môn', days: 2, color: '#a07cc5' },
	{ id: 'vang-kim', name: 'Vàng kim', days: 3, color: '#e2b13c' }
];

/** Bones the whole group has given the temple in total; each goal opens the wall at the same place. */
export const TEMPLE_GOALS = [5_000_000, 15_000_000, 40_000_000, 100_000_000, 250_000_000];
/** Free for everyone once open. */
export const WALLS: StyleItem[] = [
	{ id: 'luy-tre', name: 'Lũy tre làng', days: 0 },
	{ id: 'cay-da-gieng-nuoc', name: 'Cây đa giếng nước', days: 0 },
	{ id: 'hoi-lang', name: 'Hội làng', days: 0 },
	{ id: 'dem-hoa-dang', name: 'Đêm hoa đăng', days: 0 },
	{ id: 'dinh-vang', name: 'Đình vàng', days: 0 }
];
export const openWalls = (given: number): StyleItem[] =>
	WALLS.filter((_, index) => given >= TEMPLE_GOALS[index]);

export const stylePrice = (level: number, { days }: Pick<StyleItem, 'days'>): number => inDays(level, days);
/** Naming a dog, or renaming it. */
export const namePrice = (level: number): number => inDays(level, FEE_DAYS.name);
