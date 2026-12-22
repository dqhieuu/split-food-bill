import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { CalendarIcon, ReceiptIcon } from '../components/Icons';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { easeOut, fadeUp, formatNumber, formatVnd, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

const GRID_CARD_TOP = 398;
const GRID_CARD_HEIGHT = 350;
const GRID_LEFT = 96;
const GRID_TOP = 62;
const CELL_GAP = 5;

function levelColor(count: number) {
	if (count >= 5) return colors.goldBright;
	if (count === 4) return '#c8d7a4';
	if (count === 3) return '#9cc09c';
	if (count === 2) return '#6a9878';
	if (count === 1) return '#426b52';
	return 'rgba(255, 249, 238, 0.075)';
}

function dateKeyToIndex(dateKey: string, startKey: string) {
	const start = Date.parse(`${startKey}T00:00:00Z`);
	const target = Date.parse(`${dateKey}T00:00:00Z`);
	return Math.round((target - start) / 86_400_000);
}

function toDdMm(dateKey: string) {
	const [, m, d] = dateKey.split('-');
	return `${d}/${m}`;
}

function truncate(text: string, length: number) {
	return text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;
}

export const Calendar: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { calendar, meta } = data;
	const year = meta.year;
	const startKey = calendar.startDate;
	const cutoffKey = calendar.cutoffDate;
	const totalDays = isLeapYear(year) ? 366 : 365;
	const firstDay = new Date(`${startKey}T00:00:00Z`).getUTCDay();
	const weekOffset = (firstDay + 6) % 7;
	const totalColumns = Math.ceil((totalDays + weekOffset) / 7);

	const innerWidth = 1700 - 88 - 58;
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
						'radial-gradient(1200px 720px at 80% 8%, rgba(233, 196, 106, 0.13), transparent 62%), radial-gradient(1000px 660px at 6% 96%, rgba(82, 144, 103, 0.26), transparent 66%), linear-gradient(160deg, #10261c 0%, #132b20 55%, #0e2119 100%)'
				}}
			/>
			<AbsoluteFill
				style={{
					backgroundImage: 'radial-gradient(rgba(247, 239, 224, 0.055) 1px, transparent 1px)',
					backgroundSize: '36px 36px',
					maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.6), rgba(0,0,0,0.08) 60%)',
					WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,0.6), rgba(0,0,0,0.08) 60%)'
				}}
			/>
			<div
				style={{
					position: 'absolute',
					right: -180,
					top: -240,
					width: 620,
					height: 620,
					borderRadius: '50%',
					border: '1.5px solid rgba(233, 196, 106, 0.14)'
				}}
			/>
			<div
				style={{
					position: 'absolute',
					right: -80,
					top: -140,
					width: 420,
					height: 420,
					borderRadius: '50%',
					border: '1.5px dashed rgba(233, 196, 106, 0.12)'
				}}
			/>
			<SceneChrome data={data} tone="dark" chapter="06" />

			{/* Big active-days stat */}
			<div style={{ position: 'absolute', left: 114, top: 136 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 23,
						letterSpacing: '0.22em',
						textTransform: 'uppercase',
						color: colors.goldBright,
						...fadeUp(frame, 2, 14)
					}}
				>
					Lịch ăn uống {year}
				</div>
				<div
					style={{
						display: 'flex',
						alignItems: 'center',
						gap: 26,
						marginTop: 4,
						...fadeUp(frame, 8, 26)
					}}
				>
					<AnimatedNumber
						value={calendar.activeDays}
						start={14}
						duration={32}
						format={formatNumber}
						style={{
							fontFamily: fonts.display,
							fontWeight: 800,
							fontSize: 156,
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
								fontSize: 66,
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
								fontSize: 27,
								fontWeight: 500,
								color: 'rgba(247, 239, 224, 0.62)'
							}}
						>
							bạn ngồi cùng bàn với hội
						</div>
					</div>
				</div>
			</div>

			{/* Top right stats */}
			<div style={{ position: 'absolute', left: 1150, top: 150, display: 'flex', gap: 20 }}>
				<div style={topStatCard(frame, 10)}>
					<div style={statLabel}>Chuỗi dài nhất</div>
					<div
						style={{
							fontFamily: fonts.display,
							fontWeight: 700,
							fontSize: 54,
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
				<div style={topStatCard(frame, 18)}>
					<div style={statLabel}>Thứ hay ăn nhất</div>
					<div
						style={{
							fontFamily: fonts.display,
							fontWeight: 700,
							fontSize: calendar.favoriteWeekday.label.length > 8 ? 42 : 52,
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
					left: 110,
					top: GRID_CARD_TOP,
					width: 1700,
					height: GRID_CARD_HEIGHT,
					borderRadius: 34,
					backgroundColor: 'rgba(255, 255, 255, 0.045)',
					border: '1.5px solid rgba(247, 239, 224, 0.09)',
					boxShadow: '0 24px 60px rgba(0, 0, 0, 0.22)',
					opacity: gridIn
				}}
			>
				{/* weekday labels */}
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
							left: 36,
							top: GRID_TOP + item.row * (cellSize + CELL_GAP) + cellSize / 2 - 11,
							width: 44,
							textAlign: 'right',
							fontFamily: fonts.sans,
							fontSize: 17,
							fontWeight: 600,
							color: 'rgba(247, 239, 224, 0.45)'
						}}
					>
						{item.label}
					</div>
				))}

				{/* month labels */}
				{monthColumns.map((item) => (
					<div
						key={item.month}
						style={{
							position: 'absolute',
							left: GRID_LEFT + item.column * (cellSize + CELL_GAP),
							top: 22,
							fontFamily: fonts.sans,
							fontSize: 18,
							fontWeight: 600,
							color: 'rgba(247, 239, 224, 0.48)'
						}}
					>
						T{item.month}
					</div>
				))}

				{/* day cells */}
				{Array.from({ length: totalDays }, (_, index) => {
					const date = addDays(startKey, index);
					const day = dayByDate.get(date);
					const inRange = index <= cutoffIndex;
					const column = Math.floor((index + weekOffset) / 7);
					const row = (index + weekOffset) % 7;
					const x = GRID_LEFT + column * (cellSize + CELL_GAP);
					const y = GRID_TOP + row * (cellSize + CELL_GAP);
					const isPeak = calendar.peakDay?.date === date;
					if (!inRange) {
						return (
							<div
								key={date}
								style={{
									position: 'absolute',
									left: x,
									top: y,
									width: cellSize,
									height: cellSize,
									borderRadius: 5,
									backgroundColor: 'rgba(247, 239, 224, 0.025)',
									opacity: gridIn
								}}
							/>
						);
					}
					const count = day?.count ?? 0;
					const scale = pop(frame, fps, 12 + column * 1.25, 13);
					return (
						<React.Fragment key={date}>
							<div
								style={{
									position: 'absolute',
									left: x,
									top: y,
									width: cellSize,
									height: cellSize,
									borderRadius: 5,
									backgroundColor: levelColor(count),
									transform: `scale(${0.3 + scale * 0.7})`,
									opacity: Math.min(1, scale),
									boxShadow: isPeak
										? `0 0 0 2px ${colors.goldBright}, 0 0 ${18 * peakGlow}px rgba(233, 196, 106, ${0.75 * peakGlow})`
										: count > 0
											? 'inset 0 0 0 1px rgba(255,255,255,0.06)'
											: undefined,
									zIndex: isPeak ? 2 : 1
								}}
							/>
						</React.Fragment>
					);
				})}

				{/* legend */}
				<div
					style={{
						position: 'absolute',
						left: GRID_LEFT,
						top: 280,
						display: 'flex',
						alignItems: 'center',
						gap: 10,
						fontFamily: fonts.sans,
						fontSize: 20,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.52)'
					}}
				>
					Mỗi ô là một ngày · càng sáng càng nhiều bữa
				</div>
				<div
					style={{
						position: 'absolute',
						right: 52,
						top: 274,
						display: 'flex',
						alignItems: 'center',
						gap: 7,
						fontFamily: fonts.sans,
						fontSize: 19,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.5)'
					}}
				>
					<span style={{ marginRight: 4 }}>Ít</span>
					{[0, 1, 2, 3, 4, 5].map((level) => (
						<span
							key={level}
							style={{
								width: 17,
								height: 17,
								borderRadius: 4,
								backgroundColor: levelColor(level),
								display: 'inline-block'
							}}
						/>
					))}
					<span style={{ marginLeft: 4 }}>Nhiều</span>
				</div>
			</div>

			{/* Bottom cards */}
			<div style={{ position: 'absolute', left: 110, top: 774, display: 'flex', gap: 24 }}>
				<div style={bottomCard(frame, 16)}>
					<div style={{ flex: 1, minWidth: 0 }}>
						<div style={statLabel}>Ngày ăn đậm nhất</div>
						<div
							style={{
								marginTop: 4,
								fontFamily: fonts.display,
								fontWeight: 700,
								fontSize: 62,
								lineHeight: 1.2,
								letterSpacing: '-0.02em',
								color: colors.goldBright,
								whiteSpace: 'nowrap'
							}}
						>
							{calendar.peakDay ? formatVnd(calendar.peakDay.amount) : '—'}
						</div>
						<div style={{ ...statSub, marginTop: 12 }}>
							{calendar.peakDay
								? `${calendar.peakDay.label} · ${calendar.peakDay.count} bữa trong ngày`
								: 'Chưa có dữ liệu ngày ăn'}
						</div>
					</div>
					<div style={bottomIcon}>
						<CalendarIcon size={36} color={colors.goldBright} strokeWidth={1.8} />
					</div>
				</div>
				<div style={bottomCard(frame, 24)}>
					<div style={{ flex: 1, minWidth: 0 }}>
						<div style={statLabel}>Phần ăn đắt nhất</div>
						<div
							style={{
								marginTop: 4,
								fontFamily: fonts.display,
								fontWeight: 700,
								fontSize: 62,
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
								marginTop: 12,
								whiteSpace: 'nowrap',
								overflow: 'hidden',
								textOverflow: 'ellipsis'
							}}
						>
							{calendar.biggestMeal
								? `${truncate(calendar.biggestMeal.name, 34)} · ${toDdMm(calendar.biggestMeal.date)}`
								: 'Chưa có dữ liệu bữa ăn'}
						</div>
					</div>
					<div style={bottomIcon}>
						<ReceiptIcon size={34} color={colors.goldBright} strokeWidth={1.8} />
					</div>
				</div>
			</div>
		</SceneFrame>
	);
};

function isLeapYear(year: number) {
	return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function addDays(startKey: string, days: number) {
	const date = new Date(`${startKey}T00:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

const statLabel: React.CSSProperties = {
	fontFamily: fonts.sans,
	fontWeight: 600,
	fontSize: 20,
	letterSpacing: '0.18em',
	textTransform: 'uppercase',
	color: colors.goldBright
};

const statSub: React.CSSProperties = {
	fontFamily: fonts.sans,
	fontWeight: 500,
	fontSize: 22,
	lineHeight: 1.35,
	color: 'rgba(247, 239, 224, 0.62)'
};

function topStatCard(frame: number, delay: number): React.CSSProperties {
	return {
		width: 320,
		height: 210,
		borderRadius: 28,
		backgroundColor: 'rgba(255, 255, 255, 0.055)',
		border: '1.5px solid rgba(247, 239, 224, 0.09)',
		padding: '26px 28px',
		...fadeUp(frame, delay, 26)
	};
}

function bottomCard(frame: number, delay: number): React.CSSProperties {
	return {
		width: 838,
		height: 222,
		borderRadius: 30,
		backgroundColor: 'rgba(255, 255, 255, 0.055)',
		border: '1.5px solid rgba(247, 239, 224, 0.09)',
		padding: '30px 36px',
		display: 'flex',
		alignItems: 'center',
		gap: 20,
		...fadeUp(frame, delay, 26)
	};
}

const bottomIcon: React.CSSProperties = {
	width: 70,
	height: 70,
	borderRadius: 22,
	backgroundColor: 'rgba(233, 196, 106, 0.14)',
	display: 'flex',
	alignItems: 'center',
	justifyContent: 'center',
	flexShrink: 0
};
