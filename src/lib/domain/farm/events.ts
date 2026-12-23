import { addBox } from './boxes';
import { pickOne, walk, type Random } from './chance';
import { DAY_MS, HOUR_MS } from './config';
import { earn, farmRate, spend } from './income';
import { TIERS, addItem } from './items';
import type { BoxKind, FarmState, ItemId, Time } from './types';

/** Everything here happens by itself; nobody ever chooses. */
export type FarmEvent = {
	id: string;
	weight: number;
	title: string;
	text: string;
	/** What it does, for people to read. */
	note: string;
	/** Hours of the farm's own income, gained or lost. */
	hours?: number;
	item?: ItemId | 'common' | 'odd';
	box?: BoxKind;
	luck?: number;
	/** Card id of a dog that must live here. */
	needs?: string;
	/** Told to the whole group. */
	group?: boolean;
	/** The dogs sparkle for a day. Only for show. */
	glitter?: boolean;
	/** The server names a random other member. */
	blame?: boolean;
};
export type RaidEvent = {
	id: string;
	weight: number;
	title: string;
	/** Speaks to the thief. */
	text: string;
	note: string;
	/** Percent points for the thief, with their sign. */
	points?: number;
	/** The name comes out even behind a mask. */
	unmask?: boolean;
	group?: boolean;
	cancel?: boolean;
	/** Fails for certain, but without a bite or a fine. */
	chicken?: boolean;
	gift?: ItemId;
	/** The owner finds a review in the diary. */
	review?: boolean;
};

const NOTHING = 'Không có gì';

export const FARM_EVENTS: FarmEvent[] = [
	{
		id: 'secret-meeting',
		weight: 4,
		title: 'Họp kín',
		text: 'Cả đàn đứng quay vào nhau thành vòng tròn. Không ai biết nội dung',
		note: NOTHING
	},
	{
		id: 'leak',
		weight: 4,
		title: 'Dột mái',
		text: 'Mưa đêm, chó phải kê nồi hứng nước',
		note: '-1 giờ thu nhập',
		hours: -1
	},
	{
		id: 'treasure',
		weight: 3,
		title: 'Kho báu bà ngoại',
		text: 'Chó đào được hũ xương chôn từ năm 1987',
		note: '+3 giờ thu nhập',
		hours: 3
	},
	{
		id: 'slipper',
		weight: 3,
		title: 'Dép tổ ong từ trên trời',
		text: 'Có con hú lúc 3 giờ sáng, hàng xóm đáp lễ',
		note: '+1 Vỏ chuối dính trên dép',
		item: 'banana'
	},
	{
		id: 'debt-book',
		weight: 3,
		title: 'Ăn mất sổ nợ',
		text: 'Chó nhai quyển sổ nợ. Rất tiếc, nợ thật trong app vẫn còn nguyên',
		note: NOTHING
	},
	{
		id: 'mirror',
		weight: 3,
		title: 'Gương thần',
		text: 'Một con nhìn gương, tưởng có con khác, sủa 40 phút',
		note: NOTHING
	},
	{
		id: 'cat-fee',
		weight: 3,
		title: 'Mèo bảo kê',
		text: 'Mèo đầu ngõ tới thu phí bảo vệ hàng tháng',
		note: '-1 giờ thu nhập',
		hours: -1
	},
	{
		id: 'exciter-chase',
		weight: 3,
		title: 'Đuổi theo Exciter',
		text: 'Cả trại chạy theo một chiếc xe rồi quên đường về',
		note: '-1 giờ thu nhập',
		hours: -1
	},
	{
		id: 'viral',
		weight: 3,
		title: 'Lên xu hướng',
		text: 'Clip chó ngáp được 2 triệu lượt xem',
		note: '+2 giờ thu nhập',
		hours: 2
	},
	{
		id: 'lottery',
		weight: 3,
		title: 'Trúng số',
		text: 'Chó tha về tờ vé số trúng độc đắc. Của kỳ trước',
		note: NOTHING
	},
	{
		id: 'boss-raise',
		weight: 2,
		title: 'Sếp tự tăng lương',
		text: 'Cún giám đốc ký quyết định tăng lương cho Cún giám đốc',
		note: '-1 giờ thu nhập. Cần nuôi Cún giám đốc',
		hours: -1,
		needs: 'cun-giam-doc'
	},
	{
		id: 'samurai-cut',
		weight: 2,
		title: 'Chém nhầm',
		text: 'Cún samurai rút kiếm, dây phơi đồ đứt làm đôi',
		note: '-1 giờ thu nhập. Cần nuôi Cún samurai',
		hours: -1,
		needs: 'cun-samurai'
	},
	{
		id: 'wrong-parcel',
		weight: 2,
		title: 'Giao nhầm',
		text: 'Shipper để lại một thùng, bảo "nhà này phải không em"',
		note: '+1 thùng thường',
		box: 'plain'
	},
	{
		id: 'feng-shui',
		weight: 2,
		title: 'Thầy phong thủy',
		text: 'Thầy phán ổ chó đặt sai hướng, xoay 3 độ',
		note: 'May mắn +20 trong 12 giờ',
		luck: 20
	},
	{
		id: 'cable',
		weight: 2,
		title: 'Đứt cáp',
		text: 'Chó đào trúng cáp quang, cả xóm mất mạng',
		note: 'Cả nhóm nhận thông báo',
		group: true
	},
	{
		id: 'ufo',
		weight: 2,
		title: 'UFO',
		text: 'Bị bắt lên đĩa bay, 5 phút sau được trả lại vì ồn quá',
		note: '+1 giờ thu nhập bồi thường',
		hours: 1
	},
	{
		id: 'six-seven',
		weight: 1,
		title: 'Six Seven',
		text: 'Cả đàn đồng loạt giơ hai chân lên xuống, không ai giải thích',
		note: '+6 giờ 7 phút thu nhập',
		hours: 6 + 7 / 60,
		group: true
	},
	{
		id: 'real-bones',
		weight: 2,
		title: 'Xương sỉ hàng thật',
		text: 'Chó tự mua xương giá sỉ của người lạ, ai ngờ hàng xịn',
		note: '+2 giờ thu nhập',
		hours: 2
	},
	{
		id: 'fake-bones',
		weight: 2,
		title: 'Xương sỉ hàng giả',
		text: 'Chó tự mua xương giá sỉ của người lạ. Bên trong là cục gạch',
		note: '-2 giờ thu nhập',
		hours: -2
	},
	{
		id: 'guest',
		weight: 2,
		title: 'Khách không mời',
		text: 'Chó lạ ngủ nhờ một đêm, sáng ra để lại quà',
		note: '+1 thùng thường',
		box: 'plain'
	},
	{
		id: 'hungry-guest',
		weight: 2,
		title: 'Khách ăn khỏe',
		text: 'Chó lạ ngủ nhờ một đêm, sáng ra hết sạch nồi cơm',
		note: '-1 giờ thu nhập',
		hours: -1
	},
	{
		id: 'warden',
		weight: 2,
		title: 'Tổ trưởng dân phố',
		text: '"Chó nhà ai sủa to thế?" Cả đàn chỉ sang hàng xóm',
		note: 'Một người ngẫu nhiên trong nhóm bị ghi vào Loa phường',
		blame: true,
		group: true
	},
	{
		id: 'fan-fight',
		weight: 2,
		title: 'Tranh ổ',
		text: 'Hai con cãi nhau ai nằm cạnh quạt. Quạt hỏng',
		note: NOTHING
	},
	{
		id: 'junk-lady',
		weight: 2,
		title: 'Bà đồng nát',
		text: '"Có gì cũ bán cô đi." Chó đưa luôn đôi dép của bạn',
		note: '+1 món đồ thường',
		item: 'common'
	},
	{
		id: 'ticking-box',
		weight: 2,
		title: 'Hộp kêu tích tắc',
		text: 'Cái hộp trước cổng nổ ra kim tuyến',
		note: 'Cả đàn lấp lánh 24 giờ, chỉ để đẹp',
		glitter: true
	},
	{
		id: 'real-clock',
		weight: 2,
		title: 'Đồng hồ thật',
		text: 'Cái hộp kêu tích tắc hóa ra là đồng hồ',
		note: '+1 món đồ lạ',
		item: 'odd'
	},
	{
		id: 'karaoke',
		weight: 2,
		title: 'Karaoke xuyên đêm',
		text: 'Loa kéo, bài "Duyên phận", 14 lần',
		note: '-1 giờ thu nhập vì mất ngủ',
		hours: -1
	},
	{
		id: 'blackout',
		weight: 2,
		title: 'Mất điện',
		text: 'Cả đàn nằm sấp trên nền gạch từ chiều tới tối',
		note: NOTHING
	},
	{
		id: 'interview',
		weight: 2,
		title: 'Phỏng vấn',
		text: 'Chó mẫu giáo được hỏi 5 năm nữa muốn ở đâu. Nó nói "ngoài cổng"',
		note: NOTHING
	},
	{
		id: 'startup',
		weight: 2,
		title: 'Khởi nghiệp',
		text: 'Đàn chó mở công ty, gọi vốn, phá sản, trong một buổi sáng',
		note: '-1 giờ thu nhập',
		hours: -1
	},
	{
		id: 'bonus',
		weight: 2,
		title: 'Thưởng Tết sớm',
		text: 'Kế toán tính nhầm, có lợi cho chó',
		note: '+2 giờ thu nhập',
		hours: 2
	},
	{
		id: 'deadline',
		weight: 2,
		title: 'Deadline',
		text: 'Cún văn phòng thức tới 4 giờ sáng rồi quên bấm lưu',
		note: NOTHING
	},
	{
		id: 'isekai',
		weight: 2,
		title: 'Chuyển sinh',
		text: 'Một con bị xe tải trượt qua, tỉnh dậy vẫn ở đúng chỗ cũ',
		note: NOTHING
	},
	{
		id: 'tail-war',
		weight: 2,
		title: 'Đại chiến đuôi',
		text: 'Một con phát hiện ra cái đuôi của mình. Trận đấu bất phân thắng bại',
		note: NOTHING
	},
	{
		id: 'fish-rain',
		weight: 2,
		title: 'Mưa cá',
		text: 'Trời mưa ra cá khô. Đàn mèo xin đổi quốc tịch',
		note: '+1 giờ thu nhập',
		hours: 1
	},
	{
		id: 'inspection',
		weight: 2,
		title: 'Kiểm tra vệ sinh',
		text: 'Trại được 3 sao, trừ điểm vì có chó',
		note: NOTHING
	},
	{
		id: 'pothole',
		weight: 2,
		title: 'Ổ gà',
		text: 'Shipper xương ngã ở đầu ngõ, xương đổ đầy đường',
		note: '+1 giờ thu nhập',
		hours: 1
	},
	{
		id: 'land-fever',
		weight: 2,
		title: 'Sốt đất',
		text: 'Cò đất trả giá cái chòi. Đàn chó chặt chém quá, cò bỏ đi',
		note: NOTHING
	},
	{
		id: 'surfing',
		weight: 2,
		title: 'Lướt sóng',
		text: 'Chó bán xương lúc đáy, mua lại lúc đỉnh',
		note: '-1 giờ thu nhập',
		hours: -1
	},
	{
		id: 'profit',
		weight: 2,
		title: 'Lãi thật',
		text: 'Chó bán xương lúc đỉnh, do ngủ quên trên bàn phím',
		note: '+1 giờ thu nhập',
		hours: 1
	},
	{
		id: 'id-photo',
		weight: 2,
		title: 'Ảnh thẻ',
		text: 'Cả đàn chụp ảnh thẻ, con nào cũng nhắm mắt',
		note: NOTHING
	},
	{ id: 'yoga', weight: 2, title: 'Yoga', text: 'Lớp yoga cho cún. Tư thế duy nhất là nằm', note: NOTHING },
	{
		id: 'wrong-birthday',
		weight: 2,
		title: 'Tiệc sinh nhật nhầm ngày',
		text: 'Không con nào nhớ sinh nhật ai, vẫn ăn hết bánh',
		note: '+1 giờ thu nhập tiền mừng',
		hours: 1
	},
	{
		id: 'glasses',
		weight: 2,
		title: 'Đeo nhầm kính',
		text: 'Doge kính ngầu mượn kính cận, đi thẳng vào tường',
		note: NOTHING
	},
	{
		id: 'slow-net',
		weight: 2,
		title: 'Mạng yếu',
		text: 'Chó xem phim tới đoạn hay thì xoay vòng tròn. Nó ngồi xem vòng tròn',
		note: NOTHING
	},
	{
		id: 'auction',
		weight: 2,
		title: 'Đấu giá',
		text: 'Cả đàn đấu giá một cành cây. Giá chốt cao kỷ lục',
		note: '-1 giờ thu nhập',
		hours: -1
	},
	{
		id: 'tea-stall',
		weight: 2,
		title: 'Ông hàng nước',
		text: 'Trà đá vỉa hè, chó nghe được bí mật quốc gia, quên ngay',
		note: NOTHING
	},
	{
		id: 'suitcase',
		weight: 2,
		title: 'Vali bí ẩn',
		text: 'Có cái vali ở cổng. Bên trong là một cái vali nhỏ hơn',
		note: '+1 món đồ thường',
		item: 'common'
	},
	{
		id: 'barker',
		weight: 2,
		title: 'Thánh sủa',
		text: 'Một con sủa trúng nhịp, cả xóm vỗ tay',
		note: '+1 giờ thu nhập tiền boa',
		hours: 1
	},
	{
		id: 'movie-end',
		weight: 2,
		title: 'Hết phim',
		text: 'Đàn chó diễn lại đoạn kết phim buồn, không ai cầm được nước mắt',
		note: NOTHING
	}
];

export const RAID_EVENTS: RaidEvent[] = [
	{ id: 'wet-roof', weight: 3, title: 'Mái trơn', text: 'Trời mưa, ngói trơn', note: '-5%', points: -5 },
	{
		id: 'mine',
		weight: 3,
		title: 'Dẫm phải mìn',
		text: 'Mìn này do chó đặt',
		note: '-10%, cả nhóm biết vì mùi',
		points: -10,
		group: true
	},
	{ id: 'sneeze', weight: 3, title: 'Hắt xì', text: 'Ngay cạnh tai chó canh', note: '-10%', points: -10 },
	{
		id: 'mask-slip',
		weight: 2,
		title: 'Tuột khẩu trang',
		text: 'Bạn cười với camera theo phản xạ',
		note: 'Lộ tên dù có đeo Khẩu trang',
		unmask: true
	},
	{ id: 'power-cut', weight: 3, title: 'Cúp điện', text: 'Cả xóm tối om', note: '+10%', points: 10 },
	{
		id: 'hoarse',
		weight: 2,
		title: 'Sủa không ra tiếng',
		text: 'Chó canh khản giọng sau đêm karaoke',
		note: '+10%',
		points: 10
	},
	{
		id: 'mother',
		weight: 2,
		title: 'Mẹ gọi',
		text: '"Về ăn cơm!" Giọng vang cả xóm',
		note: '-15%',
		points: -15
	},
	{ id: 'fan', weight: 2, title: 'Fan cứng', text: 'Chó canh xin chữ ký', note: '+15%', points: 15 },
	{
		id: 'colleague',
		weight: 2,
		title: 'Đồng nghiệp',
		text: 'Gặp một kẻ trộm khác trên mái, hai bên gật đầu',
		note: '+10%',
		points: 10
	},
	{
		id: 'courier',
		weight: 2,
		title: 'Tưởng shipper',
		text: 'Hàng xóm mở cổng hộ, còn dặn "để ở hiên nhé"',
		note: '+10%',
		points: 10
	},
	{
		id: 'whole-bed',
		weight: 2,
		title: 'Mang cả ổ',
		text: 'Con chó đòi đem theo gối, chăn và bát',
		note: '-5% vì nặng',
		points: -5
	},
	{
		id: 'review',
		weight: 2,
		title: 'Đánh giá 5 sao',
		text: 'Trại đẹp quá, kẻ trộm để lại nhận xét',
		note: 'Nhận xét hiện trong nhật ký chủ nhà',
		review: true
	},
	{ id: 'stalled', weight: 2, title: 'Đề không nổ', text: 'Exciter dở chứng', note: '-10%', points: -10 },
	{
		id: 'volunteer',
		weight: 2,
		title: 'Tự nguyện',
		text: 'Con chó tự xách vali ra cổng',
		note: '+15%',
		points: 15
	},
	{
		id: 'wrong-house',
		weight: 1,
		title: 'Nhầm nhà',
		text: 'Trèo vào mới biết là nhà mình',
		note: 'Hủy chuyến, không mất lượt',
		cancel: true
	},
	{
		id: 'chicken',
		weight: 1,
		title: 'Ôm nhầm con gà',
		text: 'Ra tới ngõ mới nghe tiếng cục tác',
		note: 'Trượt chắc chắn, nhưng không bị cắn và không phải đền',
		chicken: true
	},
	{
		id: 'stare-won',
		weight: 2,
		title: 'Đấu mắt thắng',
		text: 'Chó canh nhìn thẳng vào mắt bạn. Nó chớp trước',
		note: '+15%',
		points: 15
	},
	{
		id: 'stare-lost',
		weight: 2,
		title: 'Đấu mắt thua',
		text: 'Chó canh nhìn thẳng vào mắt bạn. Bạn chớp trước',
		note: '-15%',
		points: -15
	},
	{
		id: 'tree',
		weight: 2,
		title: 'Giả làm cái cây',
		text: 'Bạn đứng im 20 phút. Có con chó tới tè',
		note: '+5%',
		points: 5
	},
	{
		id: 'phone',
		weight: 2,
		title: 'Chuông điện thoại',
		text: 'Nhạc chuông là bài hồi cấp hai, âm lượng tối đa',
		note: '-10%',
		points: -10
	},
	{
		id: 'maps',
		weight: 2,
		title: 'Google Maps',
		text: '"Bạn đã đến nơi." Nó nói to hơn cần thiết',
		note: '-5%',
		points: -5
	},
	{
		id: 'ninja',
		weight: 2,
		title: 'Ninja thật',
		text: 'Bạn lộn một vòng không cần thiết nhưng rất đẹp',
		note: '+5%',
		points: 5
	},
	{
		id: 'fake-ninja',
		weight: 2,
		title: 'Ninja giả',
		text: 'Bạn lộn một vòng không cần thiết và trẹo lưng',
		note: '-10%',
		points: -10
	},
	{
		id: 'lost',
		weight: 2,
		title: 'Đi lạc',
		text: 'Vào nhầm nhà kho, tìm thấy cái xẻng',
		note: '+1 Xẻng',
		gift: 'shovel'
	},
	{
		id: 'spy-cat',
		weight: 2,
		title: 'Mèo mật thám',
		text: 'Mèo hàng xóm nhìn thấy hết, đòi chia phần',
		note: '-5%',
		points: -5
	},
	{
		id: 'helper-cat',
		weight: 2,
		title: 'Mèo đồng lõa',
		text: 'Mèo hàng xóm chỉ lối cửa sau',
		note: '+10%',
		points: 10
	},
	{
		id: 'toilet',
		weight: 2,
		title: 'Chó canh đi vệ sinh',
		text: 'Bạn có đúng 4 phút',
		note: '+15%',
		points: 15
	},
	{
		id: 'shift',
		weight: 2,
		title: 'Đổi ca',
		text: 'Chó ca đêm chưa tới, chó ca ngày đã về',
		note: '+10%',
		points: 10
	},
	{
		id: 'tin-cans',
		weight: 2,
		title: 'Bẫy tự chế',
		text: 'Chủ nhà chăng dây với mấy cái lon. Kêu như dàn trống',
		note: '-10%',
		points: -10
	},
	{
		id: 'loudspeaker',
		weight: 2,
		title: 'Loa phường 5 giờ',
		text: 'Đúng lúc bạn trèo tường thì loa bật thể dục buổi sáng',
		note: '-10%',
		points: -10
	},
	{
		id: 'no-tools',
		weight: 2,
		title: 'Quên đồ nghề',
		text: 'Mở balo ra chỉ có áo mưa',
		note: '-5%',
		points: -5
	},
	{
		id: 'raincoat',
		weight: 2,
		title: 'Áo mưa',
		text: 'Trời đổ mưa thật. Bạn là người duy nhất chuẩn bị',
		note: '+5%',
		points: 5
	},
	{
		id: 'lamp-post',
		weight: 2,
		title: 'Diễn vai cột điện',
		text: 'Bạn đứng thẳng, có người dán quảng cáo khoan cắt bê tông lên lưng',
		note: '+5%',
		points: 5
	},
	{
		id: 'puppy-guide',
		weight: 2,
		title: 'Chó con dẫn đường',
		text: 'Một con chó con tưởng bạn là bố',
		note: '+10%',
		points: 10
	},
	{
		id: 'dog-door',
		weight: 2,
		title: 'Kẹt cửa chó',
		text: 'Bạn chui cửa cho chó. Nửa người',
		note: '-15%',
		points: -15
	},
	{
		id: 'dashcam',
		weight: 2,
		title: 'Camera hành trình',
		text: 'Toàn bộ quá trình được quay lại, góc rất xấu',
		note: 'Lộ tên, ảnh lên Loa phường',
		unmask: true,
		group: true
	},
	{
		id: 'neighbour',
		weight: 2,
		title: 'Hàng xóm mất ngủ',
		text: 'Bác hàng xóm ra ban công hóng gió, vẫy tay chào bạn',
		note: '-5%',
		points: -5
	},
	{
		id: 'uniform',
		weight: 2,
		title: 'Đồng phục',
		text: 'Bạn mặc giống chủ nhà. Đàn chó vẫy đuôi',
		note: '+15%',
		points: 15
	},
	{
		id: 'shrimp-smell',
		weight: 2,
		title: 'Mùi quen',
		text: 'Bạn có mùi mắm tôm, chó canh lùi lại 3 bước',
		note: '+10%',
		points: 10
	},
	{
		id: 'moved',
		weight: 2,
		title: 'Xúc động',
		text: 'Bạn nhìn đàn chó ngủ và thấy có lỗi',
		note: '-5%',
		points: -5
	},
	{
		id: 'unmoved',
		weight: 2,
		title: 'Hết xúc động',
		text: 'Rồi bạn nhớ tuần trước nó trộm con Samoyed của bạn',
		note: '+5%',
		points: 5
	},
	{
		id: 'livestream',
		weight: 2,
		title: 'Livestream',
		text: 'Chủ nhà đang phát trực tiếp, 3 người xem, một người là bạn',
		note: '-10%',
		points: -10
	},
	{
		id: 'six-seven-dance',
		weight: 2,
		title: 'Thử thách 6 7',
		text: 'Cả đàn chó giơ tay lên xuống, bạn đứng làm theo',
		note: '-5%, mất 6 phút 7 giây cuộc đời',
		points: -5
	},
	{
		id: 'fan-noise',
		weight: 2,
		title: 'Quạt máy',
		text: 'Tiếng quạt con cóc át hết tiếng chân',
		note: '+5%',
		points: 5
	},
	{ id: 'padlock', weight: 2, title: 'Ổ khóa số', text: 'Mật khẩu là 1234', note: '+10%', points: 10 },
	{
		id: 'padlock-2',
		weight: 2,
		title: 'Ổ khóa số 2',
		text: 'Mật khẩu là ngày kỷ niệm. Chủ nhà cũng không nhớ',
		note: '-5%',
		points: -5
	},
	{
		id: 'hero',
		weight: 2,
		title: 'Nhân vật chính',
		text: 'Nhạc nền nổi lên từ đâu đó, gió thổi áo khoác bay',
		note: '+5%',
		points: 5
	},
	{
		id: 'side-role',
		weight: 2,
		title: 'Nhân vật phụ',
		text: 'Bạn kịp nói "xong vụ này tôi sẽ giải nghệ"',
		note: '-10%',
		points: -10
	},
	{
		id: 'short-legs',
		weight: 2,
		title: 'Chân ngắn',
		text: 'Tường cao hơn trong trí nhớ',
		note: '-5%',
		points: -5
	},
	{
		id: 'meal-time',
		weight: 2,
		title: 'Đúng giờ ăn',
		text: 'Đàn chó bận cắm mặt vào bát',
		note: '+10%',
		points: 10
	}
];

/** What a stolen dog writes home. */
export const LETTERS: string[] = [
	'Ở đây cơm ngon hơn. Con nói thật.',
	'Họ gọi con là Lu. Con không phải Lu.',
	'Con đã dạy cả nhà bên này sủa lúc 3 giờ sáng. Coi như trả thù giúp.',
	'Con có quạt riêng rồi.',
	'Bạn cùng ổ mới ngáy to hơn cả bạn cũ.',
	'Tối nay có xương ống. Khỏi vội.',
	'Con thấy họ vẫn để cửa sau không khóa. Con chỉ nói vậy thôi.',
	'Chủ mới cũng nợ tiền ăn y như chủ cũ.',
	'Con vẫn giữ cái dép của nhà mình.',
	'Mèo bên này cũng thu phí bảo kê.'
];

const farmEvents = new Map(FARM_EVENTS.map((event) => [event.id, event]));
const raidEvents = new Map(RAID_EVENTS.map((event) => [event.id, event]));
export const farmEvent = (id: string | null | undefined): FarmEvent | undefined => farmEvents.get(id ?? '');
export const raidEvent = (id: string | null | undefined): RaidEvent | undefined => raidEvents.get(id ?? '');

const totalWeight = (events: { weight: number }[]) => events.reduce((sum, { weight }) => sum + weight, 0);

/** `dogs` are the card ids that live here; an event about another dog leaves its share to the rest. */
export function drawFarmEvent(dogs: string[], random: Random): FarmEvent {
	const possible = FARM_EVENTS.filter(({ needs }) => !needs || dogs.includes(needs));
	const total = totalWeight(possible);
	return farmEvents.get(
		walk(
			possible.map(({ id, weight }): [string, number] => [id, weight / total]),
			random()
		)
	)!;
}

const RAID_TOTAL = totalWeight(RAID_EVENTS);
/** Half of all raids are quiet; one number decides both whether and what. */
const RAID_ODDS: [string, number][] = [
	['', 0.5],
	...RAID_EVENTS.map(({ id, weight }): [string, number] => [id, weight / RAID_TOTAL / 2])
];
export const drawRaidEvent = (random: Random): RaidEvent | null =>
	raidEvents.get(walk(RAID_ODDS, random())) ?? null;

const EVERY = 6 * HOUR_MS;
const MOST = 4;

export type PassedEvent = {
	event: FarmEvent;
	at: Time;
	/** Whole bones, gained or lost. */
	bones: number;
	/** The wallet right after it. */
	balance: number;
	/** The item that went into the bag; missing when five of it were there already. */
	item?: ItemId;
};

/**
 * Every six hours one event happens with a chance of a half. Only the last day of an absence counts. `held` are the
 * card ids of all dogs of the member, from `heldDogs`; without it only dogs with a place or a job are known.
 */
export function passEvents(
	f: FarmState,
	now: Time,
	random: Random,
	held?: string[]
): { farm: FarmState; events: PassedEvent[] } {
	const passed = Math.floor((now - f.eventsAt) / EVERY);
	if (passed < 1) return { farm: f, events: [] };
	const residents = [...f.dogs, ...f.home, ...f.guards, ...(f.sniffer ? [f.sniffer] : [])];
	const dogs = held ?? residents.map((key) => key.slice(0, key.lastIndexOf(':')));
	const events: PassedEvent[] = [];
	let farm: FarmState = { ...f, eventsAt: f.eventsAt + passed * EVERY };
	for (let turn = Math.max(1, passed - MOST + 1); turn <= passed; turn++) {
		if (random() >= 0.5) continue;
		const at = f.eventsAt + turn * EVERY;
		const event = drawFarmEvent(dogs, random);
		const before = farm.bones;
		const worth = Math.round((farmRate(farm, at) * Math.abs(event.hours ?? 0)) / 24);
		if (event.hours && event.hours > 0) farm = earn(farm, 'event', worth).farm;
		if (event.hours && event.hours < 0) farm = spend(farm, 'event', Math.min(worth, farm.bones));
		if (event.box) farm = addBox(farm, event.box);
		if (event.luck) farm = { ...farm, blessedUntil: Math.max(farm.blessedUntil, at + 12 * HOUR_MS) };
		if (event.glitter) farm = { ...farm, glitterUntil: now + DAY_MS };
		const tier = TIERS.find(({ id }) => id === event.item);
		const item = tier ? pickOne(tier.items, random()) : (event.item as ItemId | undefined);
		const got = item && addItem(farm, item);
		if (got) farm = got.farm;
		events.push({
			event,
			at,
			bones: farm.bones - before,
			balance: farm.bones,
			...(got && got.kept && { item })
		});
	}
	return { farm, events };
}
