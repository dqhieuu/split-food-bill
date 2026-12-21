import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { CrownIcon, SparkleIcon } from '../components/Icons';
import { PaperBackground } from '../components/PaperBackground';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { easeOut, fadeUp, formatNumber, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

const PLATE_COLORS = ['#315e47', '#8fae96', '#b88a3e', '#bd7e57', '#6a83a8', '#ad6e86'];

export const Meals: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { summary, user, meta } = data;
	const meals = summary.mealsJoined;
	const shown = Math.min(meals, 120);
	const cols = Math.max(1, Math.ceil(Math.sqrt(shown * 1.7)));
	const rows = Math.ceil(shown / cols);
	const cardIn = easeOut(frame, 4, 26);

	const gridInnerWidth = 748;
	const gridInnerHeight = 400;
	const gap = 14;
	const cellSize = Math.max(
		28,
		Math.min(
			64,
			Math.floor((gridInnerWidth - (cols - 1) * gap) / cols),
			Math.floor((gridInnerHeight - (rows - 1) * gap) / rows)
		)
	);

	return (
		<SceneFrame fadeIn={fadeIn}>
			<PaperBackground accent="green" />
			<SceneChrome data={data} tone="light" chapter="01" />

			{/* Left: giant count */}
			<div style={{ position: 'absolute', left: 116, top: 196, width: 760 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 23,
						letterSpacing: '0.22em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 4, 18)
					}}
				>
					Bạn đã ngồi cùng bàn
				</div>

				<div
					style={{
						display: 'flex',
						alignItems: 'baseline',
						gap: 26,
						marginTop: 6,
						...fadeUp(frame, 10, 30, 26)
					}}
				>
					<AnimatedNumber
						value={meals}
						start={16}
						duration={36}
						format={formatNumber}
						style={{
							fontFamily: fonts.display,
							fontWeight: 800,
							fontSize: 330,
							lineHeight: 0.9,
							letterSpacing: '-0.045em',
							color: colors.green
						}}
					/>
					<span
						style={{
							fontFamily: fonts.display,
							fontWeight: 600,
							fontSize: 82,
							lineHeight: 1,
							color: colors.ink,
							letterSpacing: '-0.02em',
							paddingBottom: 34
						}}
					>
						bữa ăn
					</span>
				</div>

				<p
					style={{
						margin: '18px 0 0',
						fontFamily: fonts.sans,
						fontSize: 35,
						fontWeight: 500,
						lineHeight: 1.35,
						color: colors.inkSoft,
						maxWidth: 690,
						...fadeUp(frame, 30, 20)
					}}
				>
					cùng <strong style={{ color: colors.ink, fontWeight: 700 }}>{meta.groupName}</strong> trong năm{' '}
					{meta.year}
				</p>

				<div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 36, ...fadeUp(frame, 44, 18) }}>
					{summary.mealsRank === 1 ? (
						<div style={rankBadge}>
							<CrownIcon size={24} color={colors.gold} strokeWidth={2.1} />
							<span>Nhiều nhất hội</span>
						</div>
					) : (
						<div style={softBadge}>
							#{summary.mealsRank} / {summary.mealsRankTotal} thành viên chăm ăn
						</div>
					)}
					<div style={softBadge}>{summary.activeDays} ngày có mặt</div>
				</div>
			</div>

			{/* Right: plate wall */}
			<div
				style={{
					position: 'absolute',
					left: 944,
					top: 196,
					width: 860,
					height: 644,
					borderRadius: 42,
					backgroundColor: colors.card,
					border: `1px solid ${colors.line}`,
					boxShadow: '0 26px 70px rgba(32, 56, 42, 0.10)',
					padding: '42px 50px 36px',
					opacity: cardIn,
					transform: `translateX(${(1 - cardIn) * 60}px)`
				}}
			>
				<div
					style={{
						display: 'flex',
						justifyContent: 'space-between',
						alignItems: 'center',
						marginBottom: 26
					}}
				>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 600,
							fontSize: 21,
							letterSpacing: '0.18em',
							textTransform: 'uppercase',
							color: colors.inkSoft
						}}
					>
						{meals} bữa ăn · mỗi đĩa một lần
					</span>
					<SparkleIcon size={26} color={colors.gold} strokeWidth={1.8} />
				</div>

				<div
					style={{
						display: 'grid',
						gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
						gap,
						justifyContent: 'center',
						alignContent: 'center',
						height: gridInnerHeight
					}}
				>
					{Array.from({ length: shown }, (_, index) => {
						const scale = pop(frame, fps, 16 + index * 1.05, 13);
						const color = PLATE_COLORS[index % PLATE_COLORS.length];
						const isHighlight = summary.mealsRank === 1 && index % 11 === 5;
						return (
							<div
								key={index}
								style={{
									width: cellSize,
									height: cellSize,
									borderRadius: '50%',
									border: `2.5px solid ${isHighlight ? colors.gold : color}`,
									backgroundColor: 'rgba(250, 249, 246, 0.9)',
									display: 'flex',
									alignItems: 'center',
									justifyContent: 'center',
									transform: `scale(${scale})`,
									opacity: Math.min(1, scale)
								}}
							>
								<div
									style={{
										width: cellSize * 0.36,
										height: cellSize * 0.36,
										borderRadius: '50%',
										backgroundColor: isHighlight ? colors.goldBright : color,
										opacity: 0.85
									}}
								/>
							</div>
						);
					})}
				</div>

				<div
					style={{
						textAlign: 'center',
						marginTop: 14,
						fontFamily: fonts.sans,
						fontSize: 22,
						fontWeight: 500,
						color: colors.inkSoft,
						opacity: easeOut(frame, 88, 20)
					}}
				>
					Cứ vài ngày, lại có một chiếc đĩa mới được xếp lên bàn
				</div>
			</div>
		</SceneFrame>
	);
};

const rankBadge: React.CSSProperties = {
	display: 'inline-flex',
	alignItems: 'center',
	gap: 10,
	padding: '13px 24px',
	borderRadius: 999,
	backgroundColor: '#fbf3e0',
	border: '1px solid rgba(184, 138, 62, 0.35)',
	fontFamily: fonts.sans,
	fontSize: 25,
	fontWeight: 700,
	color: '#7d5a20'
};

const softBadge: React.CSSProperties = {
	display: 'inline-flex',
	alignItems: 'center',
	gap: 10,
	padding: '13px 24px',
	borderRadius: 999,
	backgroundColor: colors.greenSoft,
	fontFamily: fonts.sans,
	fontSize: 25,
	fontWeight: 600,
	color: colors.green
};
