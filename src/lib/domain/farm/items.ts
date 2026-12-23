import { DomainError } from '../ledger';
import { pickOne, type Random } from './chance';
import {
	COMMON_ITEMS,
	EPIC_ITEMS,
	ODD_ITEMS,
	RARE_ITEMS,
	type FarmState,
	type ItemId,
	type ItemTier
} from './types';

export type ItemUse = 'trap' | 'tool' | 'chase' | 'forge' | 'farm' | 'fun';
export type ItemInfo = {
	name: string;
	tier: ItemTier;
	use: ItemUse;
	/** Always positive: percent points for traps, tools and chases, fodder points for dust. */
	points?: number;
	text: string;
};

export const TIERS: { id: ItemTier; name: string; items: readonly ItemId[] }[] = [
	{ id: 'common', name: 'Thường', items: COMMON_ITEMS },
	{ id: 'odd', name: 'Lạ', items: ODD_ITEMS },
	{ id: 'rare', name: 'Hiếm', items: RARE_ITEMS },
	{ id: 'epic', name: 'Siêu hiếm', items: EPIC_ITEMS }
];

/** `trap` guards the dogs, `tool` goes along on a raid, `chase` helps to get a dog back. */
export const ITEMS: Record<ItemId, ItemInfo> = {
	banana: {
		name: 'Vỏ chuối',
		tier: 'common',
		use: 'trap',
		points: 10,
		text: 'Kẻ trộm kế tiếp trượt chân: khó hơn 10%.'
	},
	sign: {
		name: 'Biển "Chó dữ"',
		tier: 'common',
		use: 'trap',
		points: 5,
		text: 'Kẻ trộm kế tiếp hơi chùn bước: khó hơn 5%.'
	},
	sausage: {
		name: 'Xúc xích dụ chó',
		tier: 'common',
		use: 'tool',
		points: 10,
		text: 'Mang theo khi đi trộm: dễ hơn 10%.'
	},
	ball: { name: 'Bóng', tier: 'common', use: 'fun', text: 'Ném cho cả đàn chạy theo. Chỉ để vui.' },
	confetti: {
		name: 'Pháo giấy',
		tier: 'common',
		use: 'fun',
		text: 'Bắn một phát, cả đàn giật mình. Chỉ để vui.'
	},
	dust: { name: 'Vụn phôi', tier: 'common', use: 'forge', points: 1, text: 'Thêm 1 điểm phôi cho Đập cộng.' },
	shovel: { name: 'Xẻng', tier: 'common', use: 'farm', text: 'Đào ngay 1 thùng đồ.' },
	lock: {
		name: 'Ổ khóa',
		tier: 'odd',
		use: 'trap',
		points: 15,
		text: 'Kẻ trộm kế tiếp đứng loay hoay: khó hơn 15%. Kìm cộng lực phá được.'
	},
	sack: { name: 'Bao tải', tier: 'odd', use: 'tool', points: 15, text: 'Mang theo khi đi trộm: dễ hơn 15%.' },
	whistle: { name: 'Còi', tier: 'odd', use: 'chase', points: 15, text: 'Lần Trả thù kế tiếp dễ hơn 15%.' },
	flyer: {
		name: 'Tờ rơi',
		tier: 'odd',
		use: 'chase',
		text: 'Lộ tên kẻ vừa trộm chó, dù có đeo khẩu trang.'
	},
	feed: { name: 'Cám tăng trọng', tier: 'odd', use: 'farm', text: 'Cả trại kiếm thêm 25% trong 12 giờ.' },
	paint: {
		name: 'Thùng sơn trại',
		tier: 'odd',
		use: 'fun',
		text: 'Sơn lại trại cho có không khí. Chỉ để vui.'
	},
	'big-dust': {
		name: 'Vụn phôi to',
		tier: 'odd',
		use: 'forge',
		points: 3,
		text: 'Thêm 3 điểm phôi cho Đập cộng.'
	},
	clover: {
		name: 'Cỏ bốn lá',
		tier: 'odd',
		use: 'farm',
		text: 'May mắn +40 trong 24 giờ. Dùng thêm thì lâu hơn chứ không may hơn.'
	},
	fence: {
		name: 'Hàng rào kẽm gai',
		tier: 'rare',
		use: 'trap',
		points: 20,
		text: 'Mọi kẻ trộm đều khó hơn 20% trong 24 giờ.'
	},
	cutter: {
		name: 'Kìm cộng lực',
		tier: 'rare',
		use: 'tool',
		points: 15,
		text: 'Mang theo khi đi trộm: phá ổ khóa và dễ hơn 10%, không có khóa thì dễ hơn 15%.'
	},
	mask: { name: 'Khẩu trang', tier: 'rare', use: 'tool', text: 'Giấu tên khi đi trộm trong 24 giờ.' },
	exciter: {
		name: 'Exciter',
		tier: 'rare',
		use: 'tool',
		text: 'Mang theo khi đi trộm: trượt cũng không phải đền.'
	},
	gps: {
		name: 'Vòng GPS',
		tier: 'rare',
		use: 'chase',
		points: 20,
		text: 'Đeo cho 1 con. Nếu nó bị trộm thì biết đang ở nhà ai, và Trả thù đúng con đó dễ hơn 20%.'
	},
	'keep-charm': { name: 'Bùa giữ cấp', tier: 'rare', use: 'forge', text: 'Chặn tụt cấp trong một lần đập.' },
	clock: { name: 'Đồng hồ', tier: 'rare', use: 'farm', text: 'Kho chứa thêm 12 giờ trong 3 ngày.' },
	core: { name: 'Lõi phôi', tier: 'rare', use: 'forge', points: 10, text: 'Thêm 10 điểm phôi cho Đập cộng.' },
	magnet: {
		name: 'Nam châm',
		tier: 'rare',
		use: 'farm',
		text: 'Trong 3 ngày, cứ 6 giờ có một thùng và giữ được 4 thùng.'
	},
	'stone-dog': {
		name: 'Chó đá phong thủy',
		tier: 'epic',
		use: 'trap',
		text: 'Không ai trộm được trong 24 giờ.'
	},
	lofi: { name: 'Loa lofi', tier: 'epic', use: 'tool', text: 'Mang theo khi đi trộm: ru ngủ hết chó canh.' },
	drum: {
		name: 'Trống làng',
		tier: 'epic',
		use: 'chase',
		points: 30,
		text: 'Trả thù ngay, không phải chờ nhà kia hết bảo vệ, và dễ hơn 30%.'
	},
	'life-charm': { name: 'Bùa hộ mệnh', tier: 'epic', use: 'forge', text: 'Chặn vỡ trong một lần đập.' },
	fortune: {
		name: 'Thần Tài mini',
		tier: 'epic',
		use: 'farm',
		text: '3 thùng thường kế tiếp thành thùng tốt.'
	}
};

/** Most of one item a member can hold. */
export const ITEM_LIMIT = 5;
/** Most tools on one raid. */
export const TOOL_LIMIT = 2;

/** `kept` is how many fitted in the bag; the others are lost. */
export function addItem(f: FarmState, item: ItemId, count = 1): { farm: FarmState; kept: number } {
	const have = f.items[item] ?? 0;
	const kept = Math.max(0, Math.min(count, ITEM_LIMIT - have));
	return { kept, farm: kept ? { ...f, items: { ...f.items, [item]: have + kept } } : f };
}

export function takeItem(f: FarmState, item: ItemId, count = 1): FarmState {
	const left = (f.items[item] ?? 0) - count;
	if (!(left >= 0)) throw new DomainError(`Bạn không đủ món ${ITEMS[item]?.name ?? 'này'}.`, 409);
	const { [item]: _, ...items } = f.items;
	return { ...f, items: left ? { ...items, [item]: left } : items };
}

/** Three items of one tier become a random one of the next tier. Taking them from the bag is up to the caller. */
export function merge(items: ItemId[], random: Random): ItemId {
	const tier = ITEMS[items[0]]?.tier;
	if (items.length !== 3 || !tier || items.some((item) => ITEMS[item]?.tier !== tier))
		throw new DomainError('Cần đúng 3 món cùng độ hiếm.');
	const next = TIERS[TIERS.findIndex(({ id }) => id === tier) + 1];
	if (!next) throw new DomainError('Đồ siêu hiếm không ghép lên được nữa.');
	return pickOne(next.items, random());
}
