import type { CardKey } from '$lib/domain/farm/types';
import { parseKey } from '$lib/domain/farm/cards';
import { MAX_LEVEL } from '$lib/domain/farm/config';
import { ERAS } from '$lib/domain/farm/levels';
import { isColored } from '$lib/domain/gacha';

/** Drawn by scripts/farm-art/build.mjs: one file per era, so only the scene on show is fetched. */
export const sceneFile = (era: number): string => `/farm/era-${era}.svg`;
export const ITEMS_FILE = '/farm/items.svg';
export const WEAR_FILE = '/farm/wear.svg';
export const WALLS_FILE = '/farm/walls.svg';

/** The cut-out of a dog, or '' for a card that is not known. */
export function dogPicture(key: CardKey): string {
	const printing = parseKey(key);
	return printing ? `/gacha/${printing.card.id}${isColored(printing.finish) ? '-color' : ''}.webp` : '';
}

export const eraAt = (level: number): number => ERAS.findLast(({ from }) => level >= from)?.id ?? 1;
/** The scene to show: the chosen one, or the newest when nothing valid was chosen. */
export const shownEra = (level: number, chosen: number | null): number => {
	const newest = eraAt(level);
	return chosen && chosen >= 1 && chosen <= newest ? chosen : newest;
};

/** Where a prop stands from back to front, when that is not simply its level. */
const DEPTH: Record<number, number> = { 45: 40.5, 47: 39, 54: 50.5, 63: 66.5 };
const depth = (level: number) => DEPTH[level] ?? level;
/** Levels of the props on show, back to front. */
export function propsAt(level: number, era: number): number[] {
	const from = ERAS[era - 1].from;
	const to = Math.min(level, (ERAS[era]?.from ?? MAX_LEVEL + 1) - 1);
	return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i).sort(
		(a, b) => depth(a) - depth(b)
	);
}
/** Props with a light of their own at night. */
export const LIT = new Set([4, 9, 16, 24, 25, 35, 38, 41, 42, 48, 50, 51, 53, 54, 57, 59, 60, 61, 66, 67]);

/**
 * Where the head and the feet are in each cut-out, in percent of the picture: middle of the head, top, neck, bottom.
 * Most pictures leave a wide empty edge, and a hat has to find the head.
 */
const BODY =
	'beagle-diep-vien 59 23 54 86;bulldog-tai-tho 58 13 80 92;bully-hoang-mang 52 15 86 92;chihuahua-le-luoi 60 23 72 85;corgi-cuoi 56 22 78 86;cuc-bong 57 18 80 89;cun-ao-hoodie 48 13 50 93;cun-ban-hoa 31 30 70 80;cun-bazooka 51 27 50 83;cun-bep-ma 69 24 72 85;cun-biker 32 28 48 82;cun-chim 28 30 50 79;cun-cui-mat 53 13 66 93;cun-dang-tay 50 28 48 82;cun-gay-bong-chay 52 22 54 89;cun-giam-doc 56 13 52 93;cun-gian-xao 55 19 80 88;cun-giang-ho 58 16 54 90;cun-giao-pizza 58 13 50 93;cun-hoc-bai 38 21 52 86;cun-khan-tam 57 13 46 93;cun-khoc-nhe 42 13 54 92;cun-kinh-trai-tim 54 13 60 93;cun-linh-gac 52 27 48 82;cun-lo-au 52 15 66 91;cun-mu-ech 61 13 54 92;cun-mu-mi-ly 48 13 52 93;cun-mu-tho 53 13 82 93;cun-mu-trum-mat 55 13 82 93;cun-mui-to 56 13 80 93;cun-ngo-nghieng 50 24 68 85;cun-ngoi-sai 51 13 50 93;cun-nhin-xuong-doi 50 19 78 89;cun-ninja 40 13 50 93;cun-no-dieu 55 13 52 92;cun-nup-cua 60 14 70 92;cun-rapper 54 14 52 92;cun-ronin 60 20 48 87;cun-samurai 40 24 54 84;cun-sao-bien 50 27 52 82;cun-sinh-ton 50 26 64 83;cun-thi-0-diem 40 25 56 84;cun-tien-buom 46 13 54 93;cun-trum-khan 50 28 60 81;cun-van-phong 53 13 58 93;cun-vong-tim 46 13 54 93;cun-vua-su-tu 40 28 56 81;doberman-phi-cong 60 13 56 93;doge-ca-map 52 18 66 89;doge-dao-mo 40 17 50 90;doge-kinh-ngau 52 17 78 89;doge-mu-chong-chong 50 13 68 93;doge-nang-tho 56 15 54 91;doge-nghi-ngo 49 24 74 84;doge-nha-toan-hoc 52 25 66 83;doge-so-sinh 51 13 54 89;doge-sut-sui 46 21 74 87;doge-tieng-gam 47 25 78 84;golden-cuoi-to 51 13 78 93;golden-kinh-ram 57 13 74 93;husky-luom 52 13 72 93;mat-banh-mi 55 13 82 92;mui-xuyen-banh-mi 53 13 82 93;nu-cuoi-vinh-cuu 53 22 76 86;pit-cuoi-mim 50 20 76 88;poodle-tu-suong 49 13 52 93;pug-cuoi-ngoac 50 14 78 92;quoc-vuong-cun 49 13 54 93;samoyed-tri-thuc 51 13 76 93;shiba-bat-cheo 48 13 46 93;shiba-kinh-trang 55 20 78 88;shiba-nhech-mep 50 23 70 85;thien-cau-an-trang 50 25 60 83;cun-tuyet 53 27 56 84;pug-hop-qua 52 14 59 91;cho-claus 50 14 66 90;cheems-loc 35 31 50 88;christmausage 37 35 60 75;cheemsdoru 63 21 56 86;cheems-ket-ong-khoi 45 38 60 90;santa-cuoi-cheems 32 42 62 90;cheems-strong-santa 57 14 42 91;satan-gia-santa 45 21 62 85;cheems-cuoi-cheems-loc 56 14 44 90';
type Body = { head: number; top: number; neck: number; feet: number };
const bodies = new Map(
	BODY.split(';').map((row): [string, Body] => {
		const [id, head, top, neck, feet] = row.split(' ');
		return [id, { head: +head, top: +top, neck: +neck, feet: +feet }];
	})
);
export const bodyOf = (cardId: string): Body =>
	bodies.get(cardId) ?? { head: 50, top: 18, neck: 60, feet: 88 };

/** A steady number in [0, 1) from a text, so a dog keeps its own pace between visits. */
export function pace(text: string): number {
	let hash = 2166136261;
	for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
	return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32;
}

export type Place = {
	/** Middle of the dog and the ground under its feet, in percent of the scene. */
	x: number;
	y: number;
	/** Width of the picture in percent of the scene. */
	size: number;
	/** How far it strolls, in percent of its own width. */
	go: number;
	/** Seconds for one stroll there and back, and how far into it the dog already is. */
	time: number;
	late: number;
	/** 0 is the row at the back. */
	row: number;
};
/** The yard in percent of the scene; the gate and its guards own what is to the right of it. */
const YARD = { left: 1.5, right: 79.5, back: 67.5, front: 98 };

/**
 * Rows from back to front, each spread over the whole yard and shifted half a seat from the next. A dog strolls only
 * inside its own seat, so whatever the pace neighbours never walk into each other.
 */
export function placeDogs(keys: CardKey[]): Place[] {
	const count = keys.length;
	const rows = count <= 3 ? 1 : count <= 8 ? 2 : count <= 14 ? 3 : 4;
	const base = 20.5 / (1 + count * 0.05);
	return keys.map((key, index) => {
		const row = index % rows;
		const seat = Math.floor(index / rows);
		const seats = Math.ceil((count - row) / rows);
		const deep = rows === 1 ? 0.6 : row / (rows - 1);
		const size = base * (0.9 + deep * 0.18);
		// the pictures leave a sixth of their width empty
		const wide = size * 0.86;
		const room = YARD.right - YARD.left - wide;
		const spots = seats - 0.5;
		const share = Math.max(0, Math.min(0.55, (room - wide * spots) / (room + wide)));
		const gap = room / (spots + share);
		const stroll = gap * share;
		const near = YARD.left + wide / 2 + gap * (seat + (row % 2 ? 0.5 : 0));
		const [a, b, c] = [pace(key), pace(`${key}b`), pace(`${key}c`)];
		const back = b < 0.5;
		const time = 10 + stroll * 0.4 + a * 8;
		return {
			x: back ? near + stroll : near,
			y: YARD.back + (YARD.front - YARD.back) * (rows === 2 ? 0.2 + deep * 0.75 : deep),
			size,
			go: ((back ? -stroll : stroll) / size) * 100,
			time,
			late: c * time,
			row
		};
	});
}

/** The guards stand on both sides of the gate and never leave. */
export const GUARD_PLACES: Place[] = [
	{ x: 85.5, y: 77, size: 12.5, go: 0, time: 0, late: 0, row: 2 },
	{ x: 94, y: 80, size: 12.5, go: 0, time: 0, late: 0, row: 2 }
];
