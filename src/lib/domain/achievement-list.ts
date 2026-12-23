export type AchievementGroup =
	'table' | 'calendar' | 'food' | 'outing' | 'host' | 'spending' | 'paying' | 'kennel';
export type Achievement = {
	/** Also the id of its drawing in static/badges/badges.svg and of the number it counts. */
	id: string;
	group: AchievementGroup;
	name: string;
	/** `{n}` is the amount the next level asks for. */
	goal: string;
	/** Rising amounts, one per level; the last one is always Kim cương. */
	levels: number[];
	/** Shows its running count, which goes on after the last level. */
	endless?: boolean;
	money?: boolean;
};

export const GROUPS: { id: AchievementGroup; name: string }[] = [
	{ id: 'table', name: 'Bàn ăn' },
	{ id: 'calendar', name: 'Theo lịch' },
	{ id: 'food', name: 'Món ruột' },
	{ id: 'outing', name: 'Đi chơi' },
	{ id: 'host', name: 'Chủ chi' },
	{ id: 'spending', name: 'Chi tiêu' },
	{ id: 'paying', name: 'Sòng phẳng' },
	{ id: 'kennel', name: 'Trại chó' }
];

type Options = Pick<Achievement, 'endless' | 'money'>;
type Row = [id: string, name: string, goal: string, levels: number[], options?: Options];
const endless: Options = { endless: true };
const money: Options = { money: true };
const endlessMoney: Options = { endless: true, money: true };
const k = 1000;
const m = 1_000_000;
const WEEKDAY = [1, 3, 8, 15, 30];
const DISH = [1, 2, 4, 8, 15];
/** Once a year at most a few times, so a level is roughly one more year. */
const YEARLY = [1, 2, 3, 4, 5];

const rows: Record<AchievementGroup, Row[]> = {
	table: [
		['meals', 'Ăn là chính', 'Ăn {n} bữa cùng nhóm', [1, 10, 30, 75, 150], endless],
		['meal-days', 'Ngày nào cũng đói', 'Có bữa trong {n} ngày khác nhau', [3, 10, 30, 75, 150], endless],
		['week-streak', 'Đều như vắt chanh', 'Ăn cùng nhóm {n} tuần liên tiếp', [2, 4, 8, 16, 30]],
		['day-streak', 'Dạ dày không nghỉ', 'Ăn cùng nhóm {n} ngày liền', [2, 3, 4, 5, 7]],
		['meal-months', 'Cư dân lâu năm', 'Có bữa trong {n} tháng', [1, 3, 6, 12, 24], endless],
		['best-day', 'Chạy sô', 'Ăn {n} bữa trong một ngày', [2, 3, 4, 5, 6]],
		['best-month', 'Tháng ăn chơi', 'Ăn {n} bữa trong một tháng', [3, 8, 15, 25, 40]],
		['big-table', 'Bàn dài', 'Ngồi một bữa có {n} người', [4, 6, 8, 10, 15]],
		['crowd', 'Đông mới vui', 'Ăn {n} bữa từ 5 người trở lên', [1, 5, 15, 30, 60], endless],
		['duo', 'Bàn hai người', 'Ăn {n} bữa chỉ có hai người', [1, 3, 8, 15, 30]],
		['friends', 'Quen mặt', 'Ăn cùng {n} người khác nhau', [3, 6, 10, 15, 25]],
		['best-friend', 'Cạ cứng', 'Ăn {n} bữa với cùng một người', [3, 10, 25, 50, 100], endless]
	],
	calendar: [
		['monday', 'Thứ Hai còn sống', 'Ăn {n} bữa vào thứ Hai', WEEKDAY],
		['tuesday', 'Thứ Ba bật bếp', 'Ăn {n} bữa vào thứ Ba', WEEKDAY],
		['wednesday', 'Thứ Tư qua dốc', 'Ăn {n} bữa vào thứ Tư', WEEKDAY],
		['thursday', 'Thứ Năm tăng tốc', 'Ăn {n} bữa vào thứ Năm', WEEKDAY],
		['friday', 'Thứ Sáu xõa', 'Ăn {n} bữa vào thứ Sáu', WEEKDAY],
		['saturday', 'Thứ Bảy máu chảy về tim', 'Ăn {n} bữa vào thứ Bảy', WEEKDAY],
		['sunday', 'Chủ Nhật nằm dài', 'Ăn {n} bữa vào Chủ Nhật', WEEKDAY],
		['full-week', 'Đủ bộ bảy ngày', 'Từng ăn vào {n} thứ khác nhau trong tuần', [3, 4, 5, 6, 7]],
		['new-moon', 'Mùng Một không kiêng', 'Ăn {n} bữa vào mùng Một âm lịch', [1, 2, 4, 8, 12]],
		['full-moon', 'Rằm no bụng', 'Ăn {n} bữa vào ngày Rằm', [1, 2, 4, 8, 12]],
		['payday', 'Vừa lĩnh lương', 'Ăn {n} bữa từ mùng 1 đến mùng 5', [1, 5, 12, 25, 50]],
		['month-end', 'Cuối tháng vẫn ăn', 'Ăn {n} bữa từ ngày 26 trở đi', [1, 5, 12, 25, 50]],
		['friday-13', 'Thứ Sáu ngày 13', 'Ăn {n} bữa vào thứ Sáu ngày 13', YEARLY],
		['double-day', 'Ngày đôi', 'Ăn {n} bữa vào ngày trùng tháng như 9/9', [1, 2, 4, 7, 12]],
		['holidays', 'Lễ cũng không nghỉ', 'Ăn {n} bữa vào ngày lễ', [1, 3, 6, 10, 15]],
		['tet', 'Ăn Tết', 'Ăn {n} bữa trong ba ngày Tết', YEARLY],
		['mid-autumn', 'Phá cỗ', 'Ăn {n} bữa đúng Trung thu', YEARLY],
		['halloween', 'Ma đói', 'Ăn {n} bữa đúng Halloween', YEARLY],
		['noel', 'Ông già No-en', 'Ăn {n} bữa ngày 24 hoặc 25/12', YEARLY],
		['year-end', 'Tất niên', 'Ăn {n} bữa trong bốn ngày cuối năm', YEARLY]
	],
	food: [
		['pho', 'Phở là chân ái', 'Ăn phở {n} lần', DISH],
		['bun', 'Bún các kiểu', 'Ăn bún {n} lần', DISH],
		['com', 'Chắc bụng', 'Ăn cơm {n} lần', DISH],
		['noodles', 'Húp sùm sụp', 'Ăn mì, miến hoặc malatang {n} lần', DISH],
		['hotpot', 'Nồi lẩu giữa bàn', 'Ăn lẩu {n} lần', DISH],
		['grill', 'Ám mùi khói', 'Ăn đồ nướng {n} lần', DISH],
		['banh-mi', 'Giòn rụm', 'Ăn bánh mì {n} lần', DISH],
		['sweets', 'Bụng riêng cho đồ ngọt', 'Ăn bánh ngọt, kem hoặc chè {n} lần', DISH],
		['coffee', 'Tim đập vì cà phê', 'Uống cà phê {n} lần', DISH],
		['tea', 'Thêm trân châu', 'Uống trà {n} lần', DISH],
		['drinks', 'Dô!', 'Đi nhậu {n} lần', DISH],
		['poultry', 'Hội cánh đùi', 'Ăn gà hoặc vịt {n} lần', DISH],
		['seafood', 'Con nhà biển', 'Ăn cá hoặc hải sản {n} lần', DISH],
		['beef', 'Bò tới bến', 'Ăn bò {n} lần', DISH],
		['pork', 'Heo hút hồn', 'Ăn món thịt, giò chả {n} lần', DISH],
		['western', 'Dao nĩa', 'Ăn pizza, burger hoặc đồ Tây {n} lần', DISH],
		['breakfast', 'Dậy sớm có phần', 'Ăn xôi, cháo hoặc bánh cuốn {n} lần', DISH],
		['variety', 'Không kén ăn', 'Ăn đủ {n} loại món', [2, 4, 7, 11, 16]]
	],
	outing: [
		['ride', 'Lên xe đi', 'Đi xe cùng nhóm {n} lần', DISH],
		['karaoke', 'Giọng ca vàng', 'Đi hát {n} lần', DISH],
		['games', 'Người chơi hệ thắng', 'Đi chơi game, bowling {n} lần', DISH],
		['movie', 'Ghế giữa rạp', 'Đi xem phim {n} lần', DISH],
		['trip', 'Xách ba lô lên', 'Đi chuyến xa {n} lần', DISH]
	],
	host: [
		['host', 'Chủ xị', 'Đứng ra trả {n} hoá đơn', [1, 5, 15, 40, 80], endless],
		[
			'host-amount',
			'Két sắt di động',
			'Trả trước tổng cộng {n}',
			[500 * k, 2 * m, 10 * m, 30 * m, 80 * m],
			endlessMoney
		],
		['host-max', 'Quẹt không run tay', 'Trả một hoá đơn từ {n}', [200 * k, 500 * k, m, 3 * m, 5 * m], money],
		['host-guests', 'Khoản đãi', 'Trả trước cho {n} lượt người', [5, 20, 60, 150, 300], endless],
		['host-people', 'Ai cũng từng được bao', 'Trả trước cho {n} người khác nhau', [2, 5, 8, 12, 20]],
		['host-crowd', 'Trưởng đoàn', 'Đứng ra trả cho một bàn {n} người', [3, 5, 7, 9, 12]],
		['host-month', 'Tháng của chủ xị', 'Trả {n} hoá đơn trong một tháng', [2, 4, 8, 12, 20]],
		['recorder', 'Thư ký', 'Ghi {n} hoá đơn', [1, 5, 15, 40, 80], endless],
		['photographer', 'Có ảnh làm chứng', 'Ghi {n} hoá đơn kèm ảnh', [1, 5, 15, 30, 60], endless],
		['helper', 'Ghi hộ bạn bè', 'Ghi {n} hoá đơn người khác trả', [1, 3, 6, 12, 25]],
		['on-the-spot', 'Xong ngay tại bàn', 'Ghi {n} hoá đơn đã thu đủ tiền', [1, 3, 6, 12, 25]]
	],
	spending: [
		[
			'spent',
			'Vì sự nghiệp ẩm thực',
			'Phần của bạn cộng lại {n}',
			[200 * k, m, 5 * m, 15 * m, 40 * m],
			endlessMoney
		],
		[
			'share-max',
			'Bữa nhớ đời',
			'Một bữa phần của bạn từ {n}',
			[100 * k, 300 * k, 700 * k, 1.5 * m, 3 * m],
			money
		],
		['month-max', 'Tháng cháy ví', 'Tiêu {n} trong một tháng', [300 * k, m, 2 * m, 4 * m, 8 * m], money],
		['cheap', 'Ngon bổ rẻ', 'Ăn {n} bữa không quá 50 nghìn', [1, 5, 12, 25, 50], endless],
		['pricey', 'Hôm nay sang', 'Ăn {n} bữa từ 300 nghìn', [1, 3, 8, 15, 30]],
		['round', 'Số đẹp', 'Có {n} bữa tròn trăm nghìn', [1, 3, 6, 12, 25]],
		['odd', 'Lẻ từng đồng', 'Có {n} bữa lẻ dưới một nghìn', [1, 5, 15, 30, 60]]
	],
	paying: [
		['payments', 'Trả là nhẹ người', 'Trả tiền {n} lần', [1, 5, 15, 40, 80], endless],
		[
			'paid-amount',
			'Tiền bay theo gió',
			'Trả tổng cộng {n}',
			[200 * k, m, 5 * m, 15 * m, 40 * m],
			endlessMoney
		],
		['paid-max', 'Dứt điểm', 'Trả một lần từ {n}', [100 * k, 300 * k, 700 * k, 1.5 * m, 3 * m], money],
		['qr', 'Quét là xong', 'Trả bằng mã QR {n} lần', [1, 5, 15, 30, 60], endless],
		['paid-people', 'Trả khắp nơi', 'Trả cho {n} người khác nhau', [1, 3, 6, 10, 15]],
		['received', 'Ting ting', 'Được trả tiền {n} lần', [1, 5, 15, 40, 80], endless],
		[
			'received-amount',
			'Rương kho báu',
			'Được trả tổng cộng {n}',
			[200 * k, m, 5 * m, 15 * m, 40 * m],
			endlessMoney
		],
		['pay-spree', 'Dọn nợ một lượt', 'Trả {n} lần trong một ngày', [2, 3, 4, 6, 8]],
		['settlement', 'Gỡ rối', 'Có mặt trong {n} lần tối giản nợ', [1, 3, 6, 12, 20]]
	],
	kennel: [
		['check-ins', 'Có mặt!', 'Điểm danh {n} ngày', [1, 7, 30, 90, 200], endless],
		['streak', 'Giữ lửa', 'Điểm danh {n} ngày liền', [3, 7, 14, 30, 100], endless],
		['full-weeks', 'Trọn tuần', 'Hoàn thành {n} chuỗi bảy ngày', [1, 2, 4, 10, 26], endless],
		['comeback', 'Quay lại là được', 'Điểm danh lại {n} lần sau khi lỡ', [1, 2, 3, 5, 8]],
		['rolls', 'Nghiện quay', 'Quay {n} thẻ', [10, 30, 100, 250, 600], endless],
		['collection', 'Dày cuốn album', 'Có {n} thẻ khác nhau', [10, 30, 55, 80, 100]],
		['dogs', 'Trại đông vui', 'Có {n} chú chó khác nhau', [5, 15, 30, 50, 70]],
		['foods', 'Bát ăn đầy', 'Có {n} thẻ đồ ăn khác nhau', [5, 10, 17, 24, 30]],
		['prized', 'Mắt nhìn hàng', 'Quay ra {n} thẻ từ Super Rare', [1, 3, 8, 20, 50], endless],
		['ultra', 'Gặp huyền thoại', 'Quay ra {n} thẻ Ultra Rare', [1, 2, 3, 5, 8], endless],
		['color', 'Hộp màu', 'Quay ra {n} thẻ có màu', [1, 5, 15, 40, 80]],
		['foil', 'Lấp la lấp lánh', 'Quay ra {n} thẻ lấp lánh', [1, 3, 8, 20, 40]],
		['prism', 'Bắt được cầu vồng', 'Quay ra {n} thẻ màu lấp lánh', [1, 2, 4, 8, 15]],
		['duplicate', 'Lại là mày', 'Có {n} bản của cùng một thẻ', [2, 3, 5, 8, 12]],
		['printings', 'Đủ màu đủ vẻ', 'Có {n} kiểu in của cùng một thẻ', [2, 3, 4]],
		['hung', 'Treo kín bảng', 'Treo {n} chú chó trên trang cá nhân', [1, 2, 3, 4]],
		['hunter', 'Thợ săn huy hiệu', 'Mở {n} huy hiệu khác', [5, 15, 30, 50, 80], endless],
		['diamonds', 'Lấp lánh kim cương', 'Đưa {n} huy hiệu khác lên Kim cương', [1, 3, 8, 20, 40], endless]
	]
};

export const ACHIEVEMENTS: Achievement[] = GROUPS.flatMap(({ id: group }) =>
	rows[group].map(([id, name, goal, levels, options]) => ({ id, group, name, goal, levels, ...options }))
);
