import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../../desktop/components/AnimatedNumber';
import { CalendarIcon, ReceiptIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { easeOut, fadeUp, formatNumber, formatVnd, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

const CARD_TOP = 834;
const CARD_LEFT = 48;
const CARD_WIDTH = 984;
const CARD_HEIGHT = 420;
const GRID_LEFT = 86;
const GRID_TOP = 62;
const CELL_GAP = 4;

function levelColor(count: number) {
	if (count >= 5) return colors.goldBright;
	if (count === 4) return '#c8d7a4';
	if (count === 3) return '#9cc09c';
	if (count === 2) return '#6a9878';
	if (count === 1) return '#426b52';
	return 'rgba(255, 249, 238, 0.075)';
}

function dateKeyToIndex(dateKey: string, startKey: string) {
	return Math.round((Date.parse(`${dateKey}T00:00:00Z`) - Date.parse(`${startKey}T00:00:00Z`)) / 86_400_000);
}

function toDdMm(dateKey: string) {
	const [, m, d] = dateKey.split('-');
	return `${d}/${m}`;
}

function truncate(text: string, length: number) {
	return text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;
}

function isLeapYear(year: number) {
	return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function addDays(startKey: string, days: number) {
	const date = new Date(`${startKey}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

export const MobileCalendar: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { calendar, meta } = data;
	const year = meta.year;
	const startKey = calendar.startDate;
	const cutoffKey = calendar.cutoffDate;
	const totalDays = isLeapYear(year) ? 366 : 365;
	const weekOffset = (new Date(`${startKey}T00:00:00Z`).getUTCDay() + 6) % 7;
	const totalColumns = Math.ceil((totalDays + weekOffset) / 7);
	const innerWidth = CARD_WIDTH - 64 - 52;
	const cellSize = Math.floor((innerWidth - (totalColumns - 1) * CELL_GAP) / totalColumns);
	const dayByDate = new Map(calendar.days.map((day) => [day.date, day]));
	const cutoffIndex = dateKeyToIndex(cutoffKey, startKey);
	const monthColumns: Array<{ month: number; column: number }> = [];
	for (let month = 1; month <= 12; month++) {
		const key = `${year}-${String(month).padStart(2, '0')}-01`;
		const index = dateKeyToIndex(key, startKey);
		monthColumns.push({ month, column: Math.floor((index + weekOffset) / 7) });
	}
	const gridIn = easeOut(frame, 4, 22);
	const peakIndex = calendar.peakDay ? dateKeyToIndex(calendar.peakDay.date, startKey) : -1;
	const peakColumn = peakIndex >= 0 ? Math.floor((peakIndex + weekOffset) / 7) : 0;
	const peakGlow = easeOut(frame, 16 + peakColumn * 1.25 + 10, 26);

	return (
		<SceneFrame fadeIn={fadeIn} background={colors.greenDark}>
			<AbsoluteFill
				style={{
					background:
						'radial-gradient(900px 620px at 84% 6%, rgba(233, 196, 106, 0.13), transparent 62%), radial-gradient(900px 620px at 4% 98%, rgba(82, 144, 103, 0.26), transparent 66%), linear-gradient(160deg, #10261c 0%, #132b20 55%, #0e2119 100%)'
				}}
			/>
			<MobileChrome data={data} tone="dark" chapter="06" />

			<div style={{ position: 'absolute', left: MOBILE_PADDING, right: MOBILE_PADDING, top: 166 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 29,
						letterSpacing: '0.2em',
						textTransform: 'uppercase',
						color: colors.goldBright,
						...fadeUp(frame, 2, 14)
					}}
				>
					Lịch ăn uống {year}
				</div>
				<div
					style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 6, ...fadeUp(frame, 8, 26) }}
				>
					<AnimatedNumber
						value={calendar.activeDays}
						start={14}
						duration={32}
						format={formatNumber}
						style={{
							fontFamily: fonts.display,
							fontWeight: 800,
							fontSize: 240,
							lineHeight: 0.92,
							letterSpacing: '-0.04em',
							color: colors.cream
						}}
					/>
					<div>
						<div
							style={{
								fontFamily: fonts.display,
								fontWeight: 600,
								fontSize: 86,
								lineHeight: 1.25,
								color: colors.cream
							}}
						>
							ngày
						</div>
						<div
							style={{
								marginTop: 12,
								fontFamily: fonts.sans,
								fontSize: 35,
								fontWeight: 500,
								color: 'rgba(247, 239, 224, 0.62)'
							}}
						>
							bạn ngồi cùng bàn với hội
						</div>
					</div>
				</div>
			</div>

			{/* Top stats */}
			<div
				style={{
					position: 'absolute',
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					top: 562,
					display: 'flex',
					gap: 20
				}}
			>
				<div style={{ ...statCard, ...fadeUp(frame, 10, 24) }}>
					<div style={statLabel}>Chuỗi dài nhất</div>
					<div
						style={{
							fontFamily: fonts.display,
							fontWeight: 700,
							fontSize: 66,
							lineHeight: 1.3,
							color: colors.goldBright,
							marginTop: 4
						}}
					>
						{calendar.longestStreak > 0 ? `${calendar.longestStreak} ngày` : '—'}
					</div>
					<div style={{ ...statSub, marginTop: 8 }}>
						{calendar.longestStreakRange
							? `${toDdMm(calendar.longestStreakRange.start)} → ${toDdMm(calendar.longestStreakRange.end)}`
							: 'Chưa có chuỗi ăn liên tiếp'}
					</div>
				</div>
				<div style={{ ...statCard, ...fadeUp(frame, 18, 24) }}>
					<div style={statLabel}>Thứ hay ăn nhất</div>
					<div
						style={{
							fontFamily: fonts.display,
							fontWeight: 700,
							fontSize: 60,
							lineHeight: 1.3,
							color: colors.cream,
							marginTop: 4
						}}
					>
						{calendar.favoriteWeekday.label}
					</div>
					<div style={{ ...statSub, marginTop: 8 }}>
						{calendar.weekdayCounts[calendar.favoriteWeekday.index]} bữa trong năm
					</div>
				</div>
			</div>

			{/* Heatmap card */}
			<div
				style={{
					position: 'absolute',
					left: CARD_LEFT,
					top: CARD_TOP,
					width: CARD_WIDTH,
					height: CARD_HEIGHT,
					borderRadius: 38,
					backgroundColor: 'rgba(255, 255, 255, 0.045)',
					border: '2px solid rgba(247, 239, 224, 0.09)',
					boxShadow: '0 24px 60px rgba(0, 0, 0, 0.22)',
					opacity: gridIn
				}}
			>
				{[
					{ row: 0, label: 'T2' },
					{ row: 2, label: 'T4' },
					{ row: 4, label: 'T6' },
					{ row: 6, label: 'CN' }
				].map((item) => (
					<div
						key={item.label}
						style={{
							position: 'absolute',
							left: 28,
							top: GRID_TOP + item.row * (cellSize + CELL_GAP) + cellSize / 2 - 12,
							width: 42,
							textAlign: 'right',
							fontFamily: fonts.sans,
							fontSize: 20,
							fontWeight: 600,
							color: 'rgba(247, 239, 224, 0.45)'
						}}
					>
						{item.label}
					</div>
				))}
				{monthColumns.map((item) => (
					<div
						key={item.month}
						style={{
							position: 'absolute',
							left: GRID_LEFT + item.column * (cellSize + CELL_GAP),
							top: 24,
							fontFamily: fonts.sans,
							fontSize: 21,
							fontWeight: 600,
							color: 'rgba(247, 239, 224, 0.48)'
						}}
					>
						T{item.month}
					</div>
				))}
				{Array.from({ length: totalDays }, (_, index) => {
					const date = addDays(startKey, index);
					const day = dayByDate.get(date);
					const inRange = index <= cutoffIndex;
					const column = Math.floor((index + weekOffset) / 7);
					const row = (index + weekOffset) % 7;
					const x = GRID_LEFT + column * (cellSize + CELL_GAP);
					const y = GRID_TOP + row * (cellSize + CELL_GAP);
					const isPeak = calendar.peakDay?.date === date;
					if (!inRange)
						return (
							<div
								key={date}
								style={{
									position: 'absolute',
									left: x,
									top: y,
									width: cellSize,
									height: cellSize,
									borderRadius: 4,
									backgroundColor: 'rgba(247, 239, 224, 0.025)'
								}}
							/>
						);
					const count = day?.count ?? 0;
					const scale = pop(frame, fps, 12 + column * 1.25, 13);
					return (
						<div
							key={date}
							style={{
								position: 'absolute',
								left: x,
								top: y,
								width: cellSize,
								height: cellSize,
								borderRadius: 4,
								backgroundColor: levelColor(count),
								transform: `scale(${0.3 + scale * 0.7})`,
								opacity: Math.min(1, scale),
								boxShadow: isPeak
									? `0 0 0 2px ${colors.goldBright}, 0 0 ${16 * peakGlow}px rgba(233, 196, 106, ${0.75 * peakGlow})`
									: undefined,
								zIndex: isPeak ? 2 : 1
							}}
						/>
					);
				})}
				<div
					style={{
						position: 'absolute',
						left: 40,
						top: 262,
						fontFamily: fonts.sans,
						fontSize: 27,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.55)'
					}}
				>
					Mỗi ô là một ngày · càng sáng càng nhiều bữa
				</div>
				<div
					style={{
						position: 'absolute',
						left: 40,
						top: 322,
						display: 'flex',
						alignItems: 'center',
						gap: 9,
						fontFamily: fonts.sans,
						fontSize: 24,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.5)'
					}}
				>
					<span style={{ marginRight: 4 }}>Ít</span>
					{[0, 1, 2, 3, 4, 5].map((level) => (
						<span
							key={level}
							style={{
								width: 24,
								height: 24,
								borderRadius: 5,
								backgroundColor: levelColor(level),
								display: 'inline-block'
							}}
						/>
					))}
					<span style={{ marginLeft: 4 }}>Nhiều</span>
					<span style={{ marginLeft: 'auto', marginRight: 8, fontSize: 25 }}>
						Tính đến hết {meta.cutoffLabel}
					</span>
				</div>
			</div>

			{/* Bottom cards */}
			<div
				style={{
					position: 'absolute',
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					top: 1272,
					display: 'flex',
					flexDirection: 'column',
					gap: 22
				}}
			>
				<div style={{ ...bottomCard, ...fadeUp(frame, 16, 24) }}>
					<div style={{ flex: 1, minWidth: 0 }}>
						<div style={statLabel}>Ngày ăn đậm nhất</div>
						<div
							style={{
								marginTop: 4,
								fontFamily: fonts.display,
								fontWeight: 700,
								fontSize: 74,
								lineHeight: 1.2,
								letterSpacing: '-0.02em',
								color: colors.goldBright,
								whiteSpace: 'nowrap'
							}}
						>
							{calendar.peakDay ? formatVnd(calendar.peakDay.amount) : '—'}
						</div>
						<div style={{ ...statSub, marginTop: 10, fontSize: 29 }}>
							{calendar.peakDay
								? `${calendar.peakDay.label} · ${calendar.peakDay.count} bữa trong ngày`
								: 'Chưa có dữ liệu ngày ăn'}
						</div>
					</div>
					<div style={bottomIcon}>
						<CalendarIcon size={46} color={colors.goldBright} strokeWidth={1.8} />
					</div>
				</div>
				<div style={{ ...bottomCard, ...fadeUp(frame, 24, 24) }}>
					<div style={{ flex: 1, minWidth: 0 }}>
						<div style={statLabel}>Phần ăn đắt nhất</div>
						<div
							style={{
								marginTop: 4,
								fontFamily: fonts.display,
								fontWeight: 700,
								fontSize: 74,
								lineHeight: 1.2,
								letterSpacing: '-0.02em',
								color: colors.cream,
								whiteSpace: 'nowrap'
							}}
						>
							{calendar.biggestMeal ? formatVnd(calendar.biggestMeal.amount) : '—'}
						</div>
						<div
							style={{
								...statSub,
								marginTop: 10,
								fontSize: 29,
								whiteSpace: 'nowrap',
								overflow: 'hidden',
								textOverflow: 'ellipsis'
							}}
						>
							{calendar.biggestMeal
								? `${truncate(calendar.biggestMeal.name, 32)} · ${toDdMm(calendar.biggestMeal.date)}`
								: 'Chưa có dữ liệu bữa ăn'}
						</div>
					</div>
					<div style={bottomIcon}>
						<ReceiptIcon size={44} color={colors.goldBright} strokeWidth={1.8} />
					</div>
				</div>
			</div>
		</SceneFrame>
	);
};

const statLabel: React.CSSProperties = {
	fontFamily: fonts.sans,
	fontWeight: 600,
	fontSize: 24,
	lineHeight: 1.3,
	letterSpacing: '0.15em',
	textTransform: 'uppercase',
	color: colors.goldBright
};

const statSub: React.CSSProperties = {
	fontFamily: fonts.sans,
	fontWeight: 500,
	fontSize: 27,
	lineHeight: 1.38,
	color: 'rgba(247, 239, 224, 0.62)'
};

const statCard: React.CSSProperties = {
	flex: 1,
	height: 256,
	borderRadius: 32,
	backgroundColor: 'rgba(255, 255, 255, 0.055)',
	border: '2px solid rgba(247, 239, 224, 0.09)',
	padding: '24px 30px'
};

const bottomCard: React.CSSProperties = {
	height: 268,
	borderRadius: 34,
	backgroundColor: 'rgba(255, 255, 255, 0.055)',
	border: '2px solid rgba(247, 239, 224, 0.09)',
	padding: '30px 36px',
	display: 'flex',
	alignItems: 'center',
	gap: 20
};

const bottomIcon: React.CSSProperties = {
	width: 88,
	height: 88,
	borderRadius: 26,
	backgroundColor: 'rgba(233, 196, 106, 0.14)',
	display: 'flex',
	alignItems: 'center',
	justifyContent: 'center',
	flexShrink: 0
};
