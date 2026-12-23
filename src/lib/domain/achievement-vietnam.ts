import type { AchievementGroup } from './achievement-list';

/**
 * What a meal has to be to count, so that a new achievement is one more row and no more code:
 * - `solar 05-07 …` and `lunar 01-15 …`: eaten on one of these days, as MM-DD
 * - `term 315`: eaten in the solar term that starts at this longitude of the sun
 * - `branch 0`: eaten on a day of this earthly branch, 0 for Tý
 * - `month 1`: eaten in this lunar month
 * - `words phở cuốn|…`: one of these is in the bill's name or the member's own line
 *   (whole words; `-ấm cúng` is a phrase that does not count, even though it contains one that does)
 * - `digits 68`: these digits are in the member's share
 * - `exact 50000`: the member's share is exactly this
 * - `people 4`: eaten by exactly this many people
 * - `custom`: counted in member-stats.ts by its id
 */
export type Rule = { kind: string; values: string[] };
type Row = [id: string, name: string, goal: string, rule: string, levels?: number[]];

/** Levels lie far apart on purpose: the first comes with one meal, the last takes a regular member years. */
const YEARLY = [1, 2, 4, 8, 15];
const LEVELS: Record<string, number[]> = {
	solar: YEARLY,
	lunar: YEARLY,
	term: [1, 5, 15, 40, 100],
	branch: [1, 5, 20, 60, 150],
	month: [1, 8, 30, 80, 200],
	words: [1, 4, 12, 30, 80],
	digits: [1, 5, 15, 40, 100],
	exact: [1, 5, 15, 40, 100],
	people: [1, 10, 40, 120, 300],
	custom: [1, 5, 20, 60, 150]
};

const on = (day: string) => `Ăn {n} bữa ${day}`;
const day = (id: string, name: string, when: string, rule: string): Row => [id, name, on(when), rule];
const dish = (id: string, name: string, what: string, words: string): Row => [
	id,
	name,
	`${what} {n} lần`,
	`words ${words}`
];
const place = (id: string, name: string, where: string, words: string): Row => [
	id,
	name,
	`Có {n} hoá đơn gắn với ${where}`,
	`words ${words}`
];

const rows: Partial<Record<AchievementGroup, Row[]>> = {
	table: [
		['mot-minh', 'Một mình một mâm', 'Ăn {n} bữa chỉ có một mình', 'people 1'],
		['bo-ba', 'Bộ ba nguyên tử', 'Ăn {n} bữa đúng ba người', 'people 3'],
		['bo-tu', 'Tứ trụ triều đình', 'Ăn {n} bữa đúng bốn người', 'people 4'],
		['ngu-ho', 'Ngũ hổ tướng', 'Ăn {n} bữa đúng năm người', 'people 5'],
		['that-tinh', 'Bảy viên ngọc rồng', 'Ăn {n} bữa đúng bảy người', 'people 7', [1, 5, 15, 40, 100]],
		['bat-tien', 'Bát tiên quá hải', 'Ăn {n} bữa đúng tám người', 'people 8', [1, 5, 15, 40, 100]],
		['chien-huu', 'Hội bàn đào', 'Ăn {n} bữa với đúng một hội từ ba người', 'custom', [2, 8, 25, 70, 180]],
		['tro-ve', 'Đi thật xa để trở về', 'Ăn lại {n} lần sau hai tuần vắng mặt', 'custom', [1, 3, 8, 16, 30]],
		['hai-bua', 'Sáng đói trưa thèm', 'Có {n} ngày ăn từ hai bữa', 'custom'],
		['tron-cuoi-tuan', 'Cuối tuần trọn vẹn', 'Ăn cả thứ Bảy lẫn Chủ Nhật {n} tuần', 'custom'],
		['duoc-bao', 'Lộc ăn', 'Ăn {n} bữa không mất đồng nào', 'custom', [1, 5, 15, 40, 100]]
	],
	festival: [
		day('nguyen-tieu', 'Đèn lồng Nguyên tiêu', 'Rằm tháng Giêng', 'lunar 01-15'),
		day('chua-huong', 'Trẩy hội chùa Hương', 'mùng 6 tháng Giêng', 'lunar 01-06'),
		day('giong', 'Ngựa sắt Sóc Sơn', 'hội Gióng, mùng 7 tháng Giêng', 'lunar 01-07'),
		day('lim', 'Liền anh liền chị', 'hội Lim, 13 tháng Giêng', 'lunar 01-13'),
		day('dong-da', 'Áo vải cờ đào', 'giỗ trận Đống Đa, mùng 5 Tết', 'lunar 01-05'),
		day('yen-tu', 'Hành hương Yên Tử', 'khai hội Yên Tử, mùng 10 tháng Giêng', 'lunar 01-10'),
		day('than-tai', 'Vía Thần Tài', 'vía Thần Tài, mùng 10 tháng Giêng', 'lunar 01-10'),
		day('khai-an', 'Khai ấn đền Trần', 'khai ấn đền Trần, 14 tháng Giêng', 'lunar 01-14'),
		day('tich-dien', 'Vua đi cày', 'lễ Tịch điền, mùng 5 đến 7 tháng Giêng', 'lunar 01-05 01-06 01-07'),
		day('cau-ngu', 'Thuận buồm xuôi gió', 'lễ Cầu ngư, 12 tháng Giêng', 'lunar 01-12'),
		day('hoa-vang', 'Hoá vàng tiễn Tết', 'hoá vàng, mùng 3 hoặc 4 Tết', 'lunar 01-03 01-04'),
		day('ha-neu', 'Hạ cây nêu', 'hạ nêu, mùng 7 Tết', 'lunar 01-07'),
		day('hai-ba-trung', 'Cưỡi voi ra trận', 'giỗ Hai Bà Trưng, mùng 6 tháng Hai âm', 'lunar 02-06'),
		day('han-thuc', 'Bánh trôi bánh chay', 'Tết Hàn thực, mùng 3 tháng Ba âm', 'lunar 03-03'),
		day(
			'phu-day',
			'Tháng Ba giỗ Mẹ',
			'hội Phủ Dầy, mùng 3 đến 10 tháng Ba âm',
			'lunar 03-03 03-04 03-05 03-06 03-07 03-08 03-09 03-10'
		),
		day('hung-vuong', 'Con Rồng cháu Tiên', 'Giỗ Tổ Hùng Vương', 'lunar 03-10'),
		day('phu-dong', 'Tre đằng ngà', 'hội Gióng Phù Đổng, mùng 9 tháng Tư âm', 'lunar 04-09'),
		day('phat-dan', 'Sen nở Phật đản', 'lễ Phật đản, Rằm tháng Tư', 'lunar 04-15'),
		day(
			'ba-chua-xu',
			'Vía Bà núi Sam',
			'vía Bà Chúa Xứ, 23 đến 27 tháng Tư âm',
			'lunar 04-23 04-24 04-25 04-26 04-27'
		),
		day('doan-ngo', 'Giết sâu bọ', 'Tết Đoan ngọ', 'lunar 05-05'),
		day('that-tich', 'Cầu Ô Thước', 'Thất tịch', 'lunar 07-07'),
		day('vu-lan', 'Bông hồng cài áo', 'lễ Vu lan, Rằm tháng Bảy', 'lunar 07-15'),
		day('choi-trau', 'Chọi trâu Đồ Sơn', 'hội chọi trâu, mùng 9 tháng Tám âm', 'lunar 08-09'),
		day(
			'nghinh-ong',
			'Nghinh Ông',
			'lễ Nghinh Ông Cần Giờ, 14 đến 17 tháng Tám âm',
			'lunar 08-14 08-15 08-16 08-17'
		),
		day('tran-hung-dao', 'Tháng Tám giỗ Cha', 'giỗ Trần Hưng Đạo, 20 tháng Tám âm', 'lunar 08-20'),
		day('trung-cuu', 'Uống rượu ngắm cúc', 'Tết Trùng cửu, mùng 9 tháng Chín âm', 'lunar 09-09'),
		day('com-moi', 'Cơm mới cá rô', 'Tết Cơm mới, mùng 10 tháng Mười âm', 'lunar 10-10'),
		day('ok-om-bok', 'Đua ghe ngo', 'Ok Om Bok, Rằm tháng Mười', 'lunar 10-14 10-15'),
		day('ong-tao', 'Cưỡi cá chép về trời', 'ngày ông Công ông Táo', 'lunar 12-23'),
		day('goi-banh', 'Canh nồi bánh chưng', '27 hoặc 28 tháng Chạp', 'lunar 12-27 12-28'),
		['giao-thua', 'Đón giao thừa', on('đúng ngày Tất niên'), 'custom', YEARLY],
		day('chol-chnam', 'Té nước Chôl Chnăm Thmây', 'từ 14 đến 16/4', 'solar 04-14 04-15 04-16')
	],
	national: [
		day('tong-tuyen-cu', 'Lá phiếu đầu tiên', 'Tổng tuyển cử đầu tiên, 6/1', 'solar 01-06'),
		day('hoc-sinh', 'Một thời áo trắng', 'Ngày Học sinh Sinh viên, 9/1', 'solar 01-09'),
		day('thuong-chau', 'Tuyết trắng Thường Châu', 'chung kết U23 châu Á, 27/1', 'solar 01-27'),
		day('thanh-lap-dang', 'Mùa xuân 3/2', 'ngày 3/2', 'solar 02-03'),
		day('thay-thuoc', 'Lương y như từ mẫu', 'Ngày Thầy thuốc, 27/2', 'solar 02-27'),
		day('bien-phong', 'Cột mốc biên cương', 'Ngày Biên phòng, 3/3', 'solar 03-03'),
		day('ngay-banh-mi', 'Bánh mì ra thế giới', 'ngày bánh mì vào từ điển Oxford, 24/3', 'solar 03-24'),
		day('ngay-doan', 'Áo xanh tình nguyện', 'thành lập Đoàn, 26/3', 'solar 03-26'),
		day('the-thao', 'Khoẻ vì nước', 'Ngày Thể thao Việt Nam, 27/3', 'solar 03-27'),
		day('ngay-sach', 'Mọt sách', 'Ngày Sách Việt Nam, 21/4', 'solar 04-21'),
		day('thong-nhat', 'Non sông liền một dải', 'ngày Thống nhất, 30/4', 'solar 04-30'),
		day('dien-bien', 'Xe thồ Điện Biên', 'Chiến thắng Điện Biên Phủ, 7/5', 'solar 05-07'),
		day('bac-ho', 'Nhà sàn làng Sen', 'sinh nhật Bác, 19/5', 'solar 05-19'),
		day('bao-chi', 'Tin nóng hổi', 'Ngày Báo chí Cách mạng, 21/6', 'solar 06-21'),
		day('gia-dinh', 'Cơm nhà là nhất', 'Ngày Gia đình Việt Nam, 28/6', 'solar 06-28'),
		day('thuong-binh', 'Uống nước nhớ nguồn', 'Ngày Thương binh Liệt sĩ, 27/7', 'solar 07-27'),
		day('cach-mang', 'Mùa thu tháng Tám', 'Cách mạng tháng Tám, 19/8', 'solar 08-19'),
		day('quoc-khanh', 'Tết Độc lập', 'Quốc khánh, 2/9', 'solar 09-02'),
		day('khai-giang', 'Tiếng trống trường', 'khai giảng, 5/9', 'solar 09-05'),
		day('nam-bo', 'Khăn rằn Nam Bộ', 'Nam Bộ kháng chiến, 23/9', 'solar 09-23'),
		day('thu-do', 'Năm cửa ô', 'Giải phóng Thủ đô, 10/10', 'solar 10-10'),
		day('doanh-nhan', 'Chốt đơn', 'Ngày Doanh nhân, 13/10', 'solar 10-13'),
		day('phu-nu-vn', 'Tà áo dài', 'Ngày Phụ nữ Việt Nam, 20/10', 'solar 10-20'),
		day('internet', 'Tiếng kêu quay số', 'ngày Internet vào Việt Nam, 19/11', 'solar 11-19'),
		day('nha-giao', 'Tôn sư trọng đạo', 'Ngày Nhà giáo, 20/11', 'solar 11-20'),
		day('di-san', 'Giữ hồn di sản', 'Ngày Di sản Văn hoá, 23/11', 'solar 11-23'),
		day('ngay-pho', 'Ngày của Phở', 'Ngày của Phở, 12/12', 'solar 12-12'),
		day('aff-2018', 'Đi bão', 'vô địch AFF Cup, 15/12', 'solar 12-15'),
		day('quan-doi', 'Mũ cối ngôi sao', 'thành lập Quân đội, 22/12', 'solar 12-22'),
		day('aff-2008', 'Cú đánh đầu phút 90', 'vô địch AFF Cup lần đầu, 28/12', 'solar 12-28')
	],
	world: [
		day('nam-moi', 'Trang lịch đầu tiên', 'Tết Dương lịch, 1/1', 'solar 01-01'),
		day('valentine', 'Hộp sô-cô-la', 'Lễ Tình nhân, 14/2', 'solar 02-14'),
		['ngay-nhuan', 'Bốn năm một lần', on('ngày 29/2'), 'solar 02-29', [1, 2, 4]],
		day('phu-nu', 'Bó hoa mùng 8', 'Quốc tế Phụ nữ, 8/3', 'solar 03-08'),
		day('valentine-trang', 'Đáp lễ', 'Valentine trắng, 14/3', 'solar 03-14'),
		day('so-pi', '3,14159…', 'Ngày số Pi, 14/3', 'solar 03-14'),
		day('hanh-phuc', 'Cứ vui là được', 'Quốc tế Hạnh phúc, 20/3', 'solar 03-20'),
		day('ngay-nuoc', 'Giọt nước', 'Ngày Nước thế giới, 22/3', 'solar 03-22'),
		['gio-trai-dat', 'Tắt đèn ăn tối', on('Giờ Trái Đất, thứ Bảy cuối tháng 3'), 'custom', YEARLY],
		day('ca-thang-tu', 'Bữa này tôi bao', 'Cá tháng Tư, 1/4', 'solar 04-01'),
		day('valentine-den', 'Mì đen FA', 'Valentine đen, 14/4', 'solar 04-14'),
		day('trai-dat', 'Quả đất tròn', 'Ngày Trái Đất, 22/4', 'solar 04-22'),
		day('lao-dong', 'Lao động là vinh quang', 'Quốc tế Lao động, 1/5', 'solar 05-01'),
		['ngay-cua-me', 'Cơm mẹ nấu', on('Ngày của Mẹ'), 'custom', YEARLY],
		day('thieu-nhi', 'Vẫn còn bé', 'Quốc tế Thiếu nhi, 1/6', 'solar 06-01'),
		day('moi-truong', 'Trồng một cái cây', 'Ngày Môi trường, 5/6', 'solar 06-05'),
		['ngay-cua-cha', 'Ria mép của bố', on('Ngày của Cha'), 'custom', YEARLY],
		day('nu-hon', 'Moa!', 'Ngày Nụ hôn, 6/7', 'solar 07-06'),
		day('emoji', 'Cười ra nước mắt', 'Ngày Emoji, 17/7', 'solar 07-17'),
		day('tinh-ban', 'Hai mảnh ghép', 'Quốc tế Tình bạn, 30/7', 'solar 07-30'),
		day('ngay-meo', 'Sen của hoàng thượng', 'Quốc tế Mèo, 8/8', 'solar 08-08'),
		day('ngay-cho', 'Bạn bốn chân', 'Quốc tế Chó, 26/8', 'solar 08-26'),
		day('hoa-binh', 'Bồ câu trắng', 'Quốc tế Hoà bình, 21/9', 'solar 09-21'),
		day('du-lich', 'Va li dán kín', 'Ngày Du lịch thế giới, 27/9', 'solar 09-27'),
		day('ca-phe-quoc-te', 'Hạt robusta', 'Quốc tế Cà phê, 1/10', 'solar 10-01'),
		day('luong-thuc', 'Hạt gạo làng ta', 'Ngày Lương thực, 16/10', 'solar 10-16'),
		day('doc-than', 'Cây xương rồng', 'Ngày Độc thân, 11/11', 'solar 11-11'),
		day('dan-ong', 'Anh em có ngày này', 'Quốc tế Nam giới, 19/11', 'solar 11-19'),
		['black-friday', 'Giảm giá sập sàn', on('Black Friday'), 'custom', YEARLY]
	],
	season: [
		day('lap-xuan', 'Lập xuân', 'trong tiết Lập xuân', 'term 315'),
		day('vu-thuy', 'Vũ thuỷ', 'trong tiết Vũ thuỷ', 'term 330'),
		day('kinh-trap', 'Kinh trập', 'trong tiết Kinh trập', 'term 345'),
		day('xuan-phan', 'Xuân phân', 'trong tiết Xuân phân', 'term 0'),
		day('thanh-minh', 'Thanh minh', 'trong tiết Thanh minh', 'term 15'),
		day('coc-vu', 'Cốc vũ', 'trong tiết Cốc vũ', 'term 30'),
		day('lap-ha', 'Lập hạ', 'trong tiết Lập hạ', 'term 45'),
		day('tieu-man', 'Tiểu mãn', 'trong tiết Tiểu mãn', 'term 60'),
		day('mang-chung', 'Mang chủng', 'trong tiết Mang chủng', 'term 75'),
		day('ha-chi', 'Hạ chí', 'trong tiết Hạ chí', 'term 90'),
		day('tieu-thu', 'Tiểu thử', 'trong tiết Tiểu thử', 'term 105'),
		day('dai-thu', 'Đại thử', 'trong tiết Đại thử', 'term 120'),
		day('lap-thu', 'Lập thu', 'trong tiết Lập thu', 'term 135'),
		day('xu-thu', 'Xử thử', 'trong tiết Xử thử', 'term 150'),
		day('bach-lo', 'Bạch lộ', 'trong tiết Bạch lộ', 'term 165'),
		day('thu-phan', 'Thu phân', 'trong tiết Thu phân', 'term 180'),
		day('han-lo', 'Hàn lộ', 'trong tiết Hàn lộ', 'term 195'),
		day('suong-giang', 'Sương giáng', 'trong tiết Sương giáng', 'term 210'),
		day('lap-dong', 'Lập đông', 'trong tiết Lập đông', 'term 225'),
		day('tieu-tuyet', 'Tiểu tuyết', 'trong tiết Tiểu tuyết', 'term 240'),
		day('dai-tuyet', 'Đại tuyết', 'trong tiết Đại tuyết', 'term 255'),
		day('dong-chi', 'Đông chí', 'trong tiết Đông chí', 'term 270'),
		day('tieu-han', 'Tiểu hàn', 'trong tiết Tiểu hàn', 'term 285'),
		day('dai-han', 'Đại hàn', 'trong tiết Đại hàn', 'term 300'),
		day('con-ty', 'Chuột sa chĩnh gạo', 'vào ngày Tý', 'branch 0'),
		day('con-suu', 'Khoẻ như trâu', 'vào ngày Sửu', 'branch 1'),
		day('con-dan', 'Ăn như hổ đói', 'vào ngày Dần', 'branch 2'),
		day('con-mao', 'Mèo chê mỡ', 'vào ngày Mão', 'branch 3'),
		day('con-thin', 'Rồng đến nhà tôm', 'vào ngày Thìn', 'branch 4'),
		day('con-ti', 'Vẽ rắn thêm chân', 'vào ngày Tỵ', 'branch 5'),
		day('con-ngo', 'Thẳng ruột ngựa', 'vào ngày Ngọ', 'branch 6'),
		day('con-mui', 'Treo đầu dê', 'vào ngày Mùi', 'branch 7'),
		day('con-than', 'Khỉ ho cò gáy', 'vào ngày Thân', 'branch 8'),
		day('con-dau', 'Gà gáy sang canh', 'vào ngày Dậu', 'branch 9'),
		day('con-tuat', 'Chó treo mèo đậy', 'vào ngày Tuất', 'branch 10'),
		day('con-hoi', 'Lợn lành lợn què', 'vào ngày Hợi', 'branch 11'),
		day('thang-gieng', 'Tháng Giêng hoa đào', 'trong tháng Giêng âm', 'month 1'),
		day('thang-hai', 'Tháng Hai hoa bưởi', 'trong tháng Hai âm', 'month 2'),
		day('thang-ba', 'Tháng Ba hoa gạo', 'trong tháng Ba âm', 'month 3'),
		day('thang-tu', 'Tháng Tư loa kèn', 'trong tháng Tư âm', 'month 4'),
		day('thang-nam', 'Tháng Năm mùa vải', 'trong tháng Năm âm', 'month 5'),
		day('thang-sau', 'Tháng Sáu đầm sen', 'trong tháng Sáu âm', 'month 6'),
		day('thang-bay', 'Tháng Bảy nhãn lồng', 'trong tháng Bảy âm', 'month 7'),
		day('thang-tam', 'Tháng Tám bưởi vàng', 'trong tháng Tám âm', 'month 8'),
		day('thang-chin', 'Tháng Chín hoa cúc', 'trong tháng Chín âm', 'month 9'),
		day('thang-muoi', 'Tháng Mười cốm xanh', 'trong tháng Mười âm', 'month 10'),
		day('thang-mot', 'Tháng Một cam sành', 'trong tháng Mười một âm', 'month 11'),
		day('thang-chap', 'Tháng Chạp cây quất', 'trong tháng Chạp', 'month 12')
	],
	specialty: [
		dish('bun-cha', 'Bún chả Hàng Mành', 'Ăn bún chả', 'bún chả|bun cha'),
		dish('bun-dau', 'Đậu mắm tôm', 'Ăn bún đậu', 'bún đậu|bun dau|mắm tôm'),
		dish('bun-bo', 'Bún bò xứ Huế', 'Ăn bún bò', 'bún bò|bun bo'),
		dish('bun-rieu', 'Riêu cua ốc', 'Ăn bún riêu, bún ốc', 'bún riêu|bún ốc|bun rieu|bun zieu|bún zieu'),
		dish('bun-ca', 'Bún cá cay', 'Ăn bún cá, bánh đa', 'bún cá|bánh đa cua|bánh đa|bun ca'),
		dish(
			'bun-thang',
			'Bún thang ngày rỗi',
			'Ăn bún thang, bún mọc, bún mắm',
			'bún thang|bún mọc|bún măng|bún mắm|bún lèo'
		),
		dish(
			'pho-cuon',
			'Phở cuốn Ngũ Xã',
			'Ăn phở cuốn, phở xào, phở trộn',
			'phở cuốn|phở xào|phở trộn|phở chiên'
		),
		dish('banh-xeo', 'Xèo xèo', 'Ăn bánh xèo, bánh khọt', 'bánh xèo|bánh khọt|banh xeo'),
		dish('banh-cuon', 'Mỏng như sương', 'Ăn bánh cuốn', 'bánh cuốn|bánh ướt|banh cuon'),
		dish('banh-beo', 'Bèo nậm lọc', 'Ăn bánh bèo, nậm, lọc', 'bánh bèo|bánh nậm|bánh lọc|bánh bột lọc'),
		dish('banh-canh', 'Bánh canh cua', 'Ăn bánh canh', 'bánh canh'),
		dish('banh-trang', 'Pizza Đà Lạt', 'Ăn bánh tráng', 'bánh tráng|bánh đa nướng|bánh tráng trộn'),
		dish(
			'banh-bao',
			'Bánh bao nóng đây',
			'Ăn bánh bao, há cảo, dimsum',
			'bánh bao|há cảo|dimsum|dim sum|sủi cảo'
		),
		dish('banh-ran', 'Tròn vo', 'Ăn bánh rán, bánh tiêu, quẩy', 'bánh rán|bánh cam|bánh tiêu|quẩy|bánh gối'),
		dish(
			'banh-gio',
			'Giò nóng',
			'Ăn bánh giò, bánh chưng, bánh nếp',
			'bánh giò|bánh nếp|bánh tẻ|bánh ú|bánh chưng|bánh tét|bánh dày'
		),
		dish('nem-ran', 'Cuốn vàng ruộm', 'Ăn nem rán, chả giò', 'nem rán|chả giò|nem cua bể|chả ram'),
		dish('nem-chua', 'Đặc sản xứ Thanh', 'Ăn nem chua, nem nướng', 'nem chua|nem nướng|nem lụi|tré'),
		dish(
			'goi-cuon',
			'Gỏi cuốn chấm tương',
			'Ăn gỏi cuốn hoặc nộm',
			'gỏi cuốn|gỏi|nộm|đồ cuốn|cuốn tôm thịt|bò bía'
		),
		dish('cao-lau', 'Cao lầu phố cổ', 'Ăn cao lầu', 'cao lầu'),
		dish('mi-quang', 'Mì Quảng không cần nước', 'Ăn mì Quảng', 'mì quảng|mỳ quảng'),
		dish('hu-tieu', 'Hủ tiếu gõ', 'Ăn hủ tiếu', 'hủ tiếu|hủ tíu'),
		dish('com-tam', 'Sườn bì chả', 'Ăn cơm tấm', 'cơm tấm|cơm sườn|com tam'),
		dish('com-rang', 'Rang dưa bò', 'Ăn cơm rang', 'cơm rang|cơm chiên'),
		dish('com-ga', 'Cơm gà Hội An', 'Ăn cơm gà', 'cơm gà'),
		dish(
			'com-nha',
			'Mâm cơm nhà',
			'Ăn cơm nhà, cơm văn phòng',
			'cơm nhà|cơm văn phòng|cơm trưa|cơm bình dân|cơm niêu|cơm quê|nấu ăn'
		),
		dish(
			'chao-long',
			'Lòng se điếu',
			'Ăn lòng, cháo lòng',
			'cháo lòng|lòng|tiết canh|dồi|phèo|phá lấu|-vui lòng|-hài lòng|-bằng lòng'
		),
		dish('xoi', 'Xôi chắc dạ', 'Ăn xôi', 'xôi|xoi'),
		dish('bo-kho', 'Bò sốt vang', 'Ăn bò kho, sốt vang, bò né', 'bò kho|sốt vang|bò né|bò lá lốt|bò tơ'),
		dish('vit-lon', 'Giải đen', 'Ăn trứng vịt lộn', 'vịt lộn|hột vịt|cút lộn|trứng lộn'),
		dish('mon-oc', 'Hội đồng ốc', 'Ăn ốc, sò, ngao', 'ốc|sò|ngao|hến|nghêu'),
		dish('cha-ca', 'Chả cá Lã Vọng', 'Ăn chả cá, cá nướng, cá kho', 'chả cá|cá lăng|cá kho|cá nướng'),
		dish('lau-ga', 'Lẩu gà lá é', 'Ăn lẩu gà, lẩu bò, lẩu riêu', 'lẩu gà|lẩu bò|lẩu riêu'),
		dish('lau-thai', 'Chua cay', 'Ăn lẩu Thái, lẩu mắm, lẩu cá', 'lẩu thái|lẩu mắm|lẩu hải sản|lẩu cá'),
		dish('thit-de', 'Dê núi Ninh Bình', 'Ăn thịt dê, trâu, cừu', 'dê|trâu|cừu'),
		dish(
			'xien-ban',
			'Xiên bẩn cổng trường',
			'Ăn đồ xiên, đồ chiên',
			'xiên|xiên bẩn|cá viên|nem chua rán|lạp xưởng|xúc xích|hồ lô'
		),
		dish('mi-tom', 'Cuối tháng nấu mì', 'Ăn mì tôm, mì cay', 'mì tôm|mỳ tôm|mì gói|mì cay|hảo hảo|indomie'),
		dish(
			'khoai-ngo',
			'Ngô khoai vỉa hè',
			'Ăn ngô, khoai, hạt dẻ',
			'ngô nướng|ngô luộc|ngô chiên|ngô xào|bắp nướng|bắp luộc|bắp xào|khoai|-khoai tây|hạt dẻ|sắn'
		),
		dish('tra-da', 'Trà đá vỉa hè', 'Uống trà đá, nhân trần', 'trà đá|nhân trần|nước vối|trà nóng'),
		dish(
			'tra-chanh',
			'Trà chanh chém gió',
			'Uống trà chanh, trà đào',
			'trà chanh|trà đào|trà quất|trà mãng cầu|trà vải|trà ổi'
		),
		dish(
			'ca-phe-trung',
			'Kem trứng Hà thành',
			'Uống cà phê trứng, muối, cốt dừa',
			'cà phê trứng|cafe trứng|cà phê muối|cafe muối|cốt dừa'
		),
		dish(
			'bac-xiu',
			'Bạc xỉu nhiều sữa',
			'Uống bạc xỉu, nâu, đen đá',
			'bạc xỉu|nâu đá|cà phê sữa|phin|nâu|đen đá'
		),
		dish('nuoc-mia', 'Nước mía siêu sạch', 'Uống nước mía, nước dừa', 'nước mía|nước dừa|rau má|dừa tươi'),
		dish('sinh-to', 'Sinh tố bơ', 'Uống sinh tố, nước ép', 'sinh tố|nước ép|juice|smoothie'),
		dish('sau-rieng', 'Thơm hay thối', 'Ăn sầu riêng, mít', 'sầu riêng|mít'),
		dish('hoa-qua', 'Mâm ngũ quả', 'Ăn hoa quả', 'hoa quả|trái cây|xoài|dưa hấu|cam|ổi|dứa|vải|nhãn|bưởi'),
		dish('che', 'Chè thập cẩm', 'Ăn chè, tào phớ', 'chè|tào phớ|tàu hũ|sương sáo|thạch rau câu'),
		dish('kem', 'Kem Tràng Tiền', 'Ăn kem, sữa chua', 'kem|sữa chua|gelato|yaourt'),
		dish('bia-hoi', 'Bia hơi góc phố', 'Uống bia', 'bia hơi|bia tươi|bia cỏ|bia'),
		dish('ruou-can', 'Rượu cần Tây Nguyên', 'Uống rượu', 'rượu|táo mèo|rượu cần|soju|sake|cocktail'),
		dish('dau-phong', 'Mồi nhắm', 'Gọi đồ nhắm', 'lạc|mồi|đồ nhắm|khô gà|khô bò|mực khô|bim bim|snack')
	],
	places: [
		place('ha-noi', 'Tháp Rùa', 'Hà Nội', 'hà nội|hn|hồ gươm|hoàn kiếm|hồ tây|tạ hiện'),
		place('sai-gon', 'Chợ Bến Thành', 'Sài Gòn', 'sài gòn|saigon|hcm|sg|hồ chí minh|bùi viện'),
		place('hai-phong', 'Hoa phượng đỏ', 'Hải Phòng', 'hải phòng|hp|đồ sơn|cát bà'),
		place('da-nang', 'Cầu Rồng phun lửa', 'Đà Nẵng', 'đà nẵng|dn|bà nà|mỹ khê|sơn trà'),
		place('hue', 'Ngọ Môn', 'Huế', 'huế|cố đô|lăng cô'),
		place('hoi-an', 'Chùa Cầu', 'Hội An, Quảng Nam', 'hội an|quảng nam|cù lao chàm'),
		place('da-lat', 'Ga Đà Lạt', 'Đà Lạt, Lâm Đồng', 'đà lạt|dalat|lâm đồng'),
		place('nha-trang', 'Tháp Bà', 'Nha Trang, Khánh Hoà', 'nha trang|khánh hoà|cam ranh'),
		place('vung-tau', 'Hải đăng Vũng Tàu', 'Vũng Tàu, Hồ Tràm', 'vũng tàu|hồ tràm|long hải'),
		place('phu-quoc', 'Đảo ngọc', 'Phú Quốc, Nam Du', 'phú quốc|nam du'),
		place('ha-long', 'Hòn Trống Mái', 'Hạ Long, Quảng Ninh', 'hạ long|quảng ninh|cô tô|quan lạn|vân đồn'),
		place('sapa', 'Nóc nhà Đông Dương', 'Sa Pa, Lào Cai', 'sapa|sa pa|fansipan|lào cai|y tý'),
		place('ha-giang', 'Cột cờ Lũng Cú', 'Hà Giang', 'hà giang|lũng cú|đồng văn|mã pì lèng|hoàng su phì'),
		place('ninh-binh', 'Thuyền Tràng An', 'Ninh Bình', 'ninh bình|tràng an|tam cốc|bái đính'),
		place('moc-chau', 'Đồi chè Mộc Châu', 'Mộc Châu, Sơn La', 'mộc châu|sơn la|tà xùa'),
		place('mu-cang-chai', 'Ruộng bậc thang', 'Mù Cang Chải, Yên Bái', 'mù cang chải|yên bái'),
		place(
			'cao-bang',
			'Thác Bản Giốc',
			'Cao Bằng, Bắc Kạn, Lạng Sơn',
			'cao bằng|bản giốc|bắc kạn|ba bể|lạng sơn'
		),
		place('tam-dao', 'Mây Tam Đảo', 'Tam Đảo, Ba Vì, Sóc Sơn', 'tam đảo|ba vì|sóc sơn'),
		place('sam-son', 'Sóng Sầm Sơn', 'xứ Thanh, xứ Nghệ', 'sầm sơn|thanh hoá|nghệ an|cửa lò|tp vinh|hà tĩnh'),
		place(
			'quang-binh',
			'Hang Sơn Đoòng',
			'Quảng Bình, Quảng Trị',
			'quảng bình|phong nha|sơn đoòng|quảng trị'
		),
		place('quy-nhon', 'Tháp Đôi', 'Quy Nhơn, Phú Yên', 'quy nhơn|bình định|phú yên|tuy hoà'),
		place('mui-ne', 'Đồi cát bay', 'Mũi Né', 'mũi né|phan thiết|bình thuận|đồi cát'),
		place('tay-nguyen', 'Nhà rông', 'Tây Nguyên', 'tây nguyên|buôn ma thuột|đắk lắk|pleiku|gia lai|kon tum'),
		place('tay-ninh', 'Núi Bà Đen', 'Tây Ninh', 'tây ninh|núi bà đen'),
		place(
			'can-tho',
			'Chợ nổi Cái Răng',
			'miền Tây',
			'cần thơ|miền tây|bến tre|cái răng|an giang|đồng tháp|tiền giang'
		),
		place('ca-mau', 'Mũi đất cuối trời', 'Cà Mau, Bạc Liêu, Sóc Trăng', 'cà mau|đất mũi|bạc liêu|sóc trăng')
	],
	outing: [
		dish('sinh-nhat', 'Thổi nến ước đi', 'Dự sinh nhật', 'sinh nhật|snvv|birthday|bánh sinh nhật'),
		dish('dam-cuoi', 'Phong bì mừng cưới', 'Đi ăn cưới', 'đám cưới|cưới|ăn cưới|ăn hỏi'),
		dish(
			'tan-gia',
			'Mừng nhà mới',
			'Dự tân gia, liên hoan',
			'tân gia|liên hoan|party|tiệc|chia tay|khao|-party box'
		),
		dish('cau-long', 'Đập cầu', 'Chơi cầu lông, pickleball', 'cầu lông|pickleball|tennis|bóng bàn'),
		dish('bong-da', 'Phủi sân cỏ', 'Đá bóng', 'đá bóng|bóng đá|sân bóng|đá phủi|futsal'),
		dish('bida', 'Đánh dấu cơ', 'Chơi bida', 'bida|bi a|bi da|billiards'),
		dish('boi-loi', 'Kình ngư', 'Đi bơi, tắm biển', 'bơi|bể bơi|tắm biển|vé bơi|đi biển'),
		dish('cam-trai', 'Lửa trại', 'Đi cắm trại, leo núi', 'cắm trại|camping|lều|trekking|leo núi|dã ngoại'),
		dish('di-cho', 'Làn đi chợ', 'Đi chợ, siêu thị', 'chợ|siêu thị|winmart|nguyên liệu|rau|big c|lotte|mart'),
		dish(
			'di-chua',
			'Cầu được ước thấy',
			'Đi chùa, đi lễ',
			'chùa|đi lễ|lễ chùa|đi đền|phủ tây hồ|đồ cúng|cúng rằm'
		),
		dish('xo-so', 'Chiều xổ', 'Mua vé số', 'vé số|xổ số|vietlott|lô đề|lô tô'),
		dish('concert', 'Quẩy lên', 'Đi concert, xem hát', 'concert|liveshow|ca nhạc|kịch|nhạc sống|show'),
		dish(
			'co-ban',
			'Dân làng đi ngủ',
			'Chơi bài, cờ, ma sói',
			'ma sói|uno|bài|cờ|boardgame|board game|tá lả|tiến lên'
		),
		dish('goi-dau', 'Gội đầu dưỡng sinh', 'Đi massage, gội đầu', 'massage|gội đầu|spa|xông hơi|cắt tóc|nail'),
		dish('dat-ship', 'Shipper ơi', 'Đặt ship', 'ship|shipper|shopee|grabfood|giao hàng|tiktok'),
		dish(
			'tien-nha',
			'Đến hẹn lại lên',
			'Chia tiền nhà, điện nước',
			'tiền nhà|tiền điện|điện nước|tiền nước|tiền mạng|wifi|tiền phòng'
		),
		dish('ve-que', 'Về quê ăn cỗ', 'Về quê, ăn cỗ', 'về quê|ăn cỗ|cỗ|giỗ'),
		dish('chup-anh', 'Tách!', 'Đi chụp ảnh, photobooth', 'chụp ảnh|photobooth|studio|in ảnh'),
		dish('gui-xe', 'Vé gửi xe', 'Trả tiền gửi xe, xăng', 'gửi xe|đỗ xe|xăng|cầu đường|bot'),
		dish(
			'may-bay',
			'Bay thôi',
			'Đi tàu, máy bay',
			'máy bay|vé máy bay|vietjet|vietnam airlines|bamboo airways|tàu hoả|vé tàu|đi tàu'
		)
	],
	wibu: [
		day('miku', 'Hành lá xanh', 'Ngày Miku, 9/3', 'solar 03-09'),
		day('miku-831', 'Ca sĩ ảo tuổi 16', 'sinh nhật Miku, 31/8', 'solar 08-31'),
		day('doraemon', 'Túi thần kỳ', 'sinh nhật Mèo Ú, 3/9', 'solar 09-03'),
		day('conan', 'Sự thật chỉ có một', 'sinh nhật Thám tử Conan, 4/5', 'solar 05-04'),
		day('luffy', 'Vua hải tặc', 'sinh nhật Luffy, 5/5', 'solar 05-05'),
		day('goku', 'Trên 9000', 'Ngày Goku, 9/5', 'solar 05-09'),
		day('maid', 'Mừng chủ nhân đã về', 'Ngày Hầu gái, 10/5', 'solar 05-10'),
		day('thuy-thu', 'Thay mặt mặt trăng', 'sinh nhật Thuỷ thủ Mặt trăng, 30/6', 'solar 06-30'),
		day('tanabata', 'Điều ước trên cành trúc', 'Tanabata, 7/7', 'solar 07-07'),
		day('one-piece', 'Kho báu cuối cùng', 'One Piece Day, 22/7', 'solar 07-22'),
		day('cirno', 'Thiên tài số ⑨', 'Ngày Cirno, 9/9', 'solar 09-09'),
		day('naruto', 'Ngày làng Lá', 'sinh nhật Naruto, 10/10', 'solar 10-10'),
		day('pocky', 'Que bánh hai đầu', 'Ngày Pocky, 11/11', 'solar 11-11'),
		day('gojo', 'Vô lượng không xứ', 'sinh nhật Gojo, 7/12', 'solar 12-07'),
		day('nya', 'Nya nya nya', 'Ngày Mèo kiểu Nhật, 22/2', 'solar 02-22'),
		day('pokemon', 'Thu phục tất cả', 'Ngày Pokémon, 27/2', 'solar 02-27'),
		day('hina', 'Búp bê Hina', 'Hinamatsuri, 3/3', 'solar 03-03'),
		day('astro', 'Cậu bé tên lửa', 'sinh nhật Astro Boy, 7/4', 'solar 04-07'),
		['mua-anime', 'Mùa anime mới', on('trong tuần đầu tháng 1, 4, 7, 10'), 'custom', [1, 8, 30, 80, 200]],
		day('comiket', 'Xếp hàng Comiket', 'dịp Comiket, 29 đến 31/12', 'solar 12-29 12-30 12-31'),
		dish('sushi', 'Sushi băng chuyền', 'Ăn sushi, sashimi', 'sushi|sashimi'),
		dish('ramen', 'Thêm chashu', 'Ăn ramen', 'ramen|mì nhật|tsukemen'),
		dish('takoyaki', 'Bạch tuộc viên', 'Ăn takoyaki, okonomiyaki', 'takoyaki|okonomiyaki'),
		dish('com-nam', 'Onigiri giờ ra chơi', 'Ăn cơm nắm', 'onigiri|cơm nắm'),
		dish('matcha', 'Trà đạo', 'Uống matcha', 'matcha|trà xanh'),
		dish('mochi', 'Dẻo như mochi', 'Ăn mochi, bánh Nhật', 'mochi|dorayaki|taiyaki|dango|bánh cá'),
		dish('udon', 'Sợi to bằng ngón tay', 'Ăn udon, soba', 'udon|soba|yakisoba'),
		dish('bento', 'Bento người ấy làm', 'Ăn bento', 'bento|cơm hộp'),
		dish('ca-ri', 'Cà ri thứ Sáu', 'Ăn cà ri, katsu', 'cà ri|curry|katsu|tonkatsu'),
		dish(
			'izakaya',
			'Itadakimasu',
			'Đi quán Nhật, izakaya',
			'izakaya|yakitori|teppanyaki|quán nhật|đồ nhật|món nhật|nhật bản|bbq nhật'
		),
		dish('cosplay', 'Hoá thân', 'Đi lễ hội, chơi cosplay', 'cosplay|fes|festival|matsuri|lễ hội|triển lãm'),
		dish('manga', 'Kệ truyện tranh', 'Mua manga, truyện', 'manga|truyện|light novel'),
		dish('anime', 'Thức xem đến sáng', 'Xem anime', 'anime|ghibli|madoka|conan|shinkai|doraemon|gundam'),
		dish(
			'figure',
			'Ví mỏng vì figure',
			'Mua figure, đồ lưu niệm',
			'figure|gunpla|nendoroid|mô hình|merch|goods|lưu niệm|badge'
		),
		dish(
			'gacha-may',
			'Gắp gấu',
			'Chơi gacha, máy gắp',
			'gacha|gắp thú|gắp gấu|gigo|timezone|arcade|game center'
		),
		dish(
			'hoyo',
			'Bảo hiểm 90 roll',
			'Nạp hoặc mua game',
			'genshin|honkai|hsr|zzz|wuwa|blue archive|nạp game|nạp|cyberpunk|steam'
		)
	],
	numbers: [
		['so-68', 'Lộc phát', 'Có {n} bữa mà phần của bạn chứa số 68', 'digits 68'],
		['so-86', 'Phát lộc', 'Có {n} bữa mà phần của bạn chứa số 86', 'digits 86'],
		['so-39', 'Thần tài nhỏ', 'Có {n} bữa mà phần của bạn chứa số 39', 'digits 39'],
		['so-79', 'Thần tài lớn', 'Có {n} bữa mà phần của bạn chứa số 79', 'digits 79'],
		['so-88', 'Song phát', 'Có {n} bữa mà phần của bạn chứa số 88', 'digits 88'],
		['so-99', 'Trường cửu', 'Có {n} bữa mà phần của bạn chứa số 99', 'digits 99'],
		['so-36', 'Ba sáu phố phường', 'Có {n} bữa mà phần của bạn chứa số 36', 'digits 36'],
		['so-63', 'Sáu ba tỉnh thành', 'Có {n} bữa mà phần của bạn chứa số 63', 'digits 63'],
		['so-34', 'Ba tư tỉnh thành', 'Có {n} bữa mà phần của bạn chứa số 34', 'digits 34'],
		['so-54', 'Năm tư dân tộc', 'Có {n} bữa mà phần của bạn chứa số 54', 'digits 54'],
		['to-20', 'Tờ hai chục', 'Có {n} bữa đúng 20 nghìn', 'exact 20000'],
		['to-50', 'Tờ năm chục', 'Có {n} bữa đúng 50 nghìn', 'exact 50000'],
		['to-100', 'Tờ một trăm', 'Có {n} bữa đúng 100 nghìn', 'exact 100000'],
		['to-200', 'Tờ hai trăm', 'Có {n} bữa đúng 200 nghìn', 'exact 200000'],
		['to-500', 'Tờ polyme xanh', 'Có {n} bữa đúng 500 nghìn', 'exact 500000'],
		['tam-hoa', 'Tam hoa', 'Có {n} bữa mà phần của bạn có ba số giống nhau liền nhau', 'custom'],
		['sanh', 'Sảnh rồng', 'Có {n} bữa mà phần của bạn có ba số liên tiếp', 'custom'],
		['soi-guong', 'Soi gương', 'Có {n} bữa mà số tiền đọc xuôi ngược như nhau', 'custom']
	]
};

const parse = (rule: string): Rule => {
	const [kind] = rule.split(' ', 1);
	const rest = rule.slice(kind.length + 1);
	return { kind, values: rest ? rest.split(kind === 'words' ? '|' : ' ') : [] };
};
export const VIETNAM_ACHIEVEMENTS = Object.entries(rows).flatMap(([group, list]) =>
	list.map(([id, name, goal, rule, levels]) => {
		const parsed = parse(rule);
		return {
			id,
			group: group as AchievementGroup,
			name,
			goal,
			rule: parsed,
			levels: levels ?? LEVELS[parsed.kind]
		};
	})
);
