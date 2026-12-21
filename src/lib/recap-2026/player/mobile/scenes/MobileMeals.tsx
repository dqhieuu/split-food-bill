import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../../desktop/components/AnimatedNumber';
import { CrownIcon, SparkleIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { easeOut, fadeUp, formatNumber, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MobilePaperBackground, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

const PLATE_COLORS = ['#315e47', '#8fae96', '#b88a3e', '#bd7e57', '#6a83a8', '#ad6e86'];

export const MobileMeals: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { summary, meta } = data;
	const meals = summary.mealsJoined;
	const shown = Math.min(meals, 99);
	const cols = Math.max(1, Math.ceil(Math.sqrt(shown * 1.7)));
	const rows = Math.ceil(shown / cols);
	const cardIn = easeOut(frame, 4, 26);
	const gridWidth = 952 - 88;
	const gridHeight = 500;
	const gap = 12;
	const cellSize = Math.max(
		30,
		Math.min(
			72,
			Math.floor((gridWidth - (cols - 1) * gap) / cols),
			Math.floor((gridHeight - (rows - 1) * gap) / rows)
		)
	);

	return (
		<SceneFrame fadeIn={fadeIn}>
			<MobilePaperBackground />
			<MobileChrome data={data} tone="light" chapter="01" />

			<div style={{ position: 'absolute', left: MOBILE_PADDING, top: 190, right: MOBILE_PADDING }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 29,
						letterSpacing: '0.2em',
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
						gap: 22,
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
							fontSize: 340,
							lineHeight: 0.9,
							letterSpacing: '-0.045em',
							color: colors.green
						}}
					/>
					<span
						style={{
							fontFamily: fonts.display,
							fontWeight: 600,
							fontSize: 86,
							color: colors.ink,
							paddingBottom: 28
						}}
					>
						bữa ăn
					</span>
				</div>
				<p
					style={{
						margin: '10px 0 0',
						fontFamily: fonts.sans,
						fontSize: 42,
						fontWeight: 500,
						lineHeight: 1.32,
						color: colors.inkSoft,
						...fadeUp(frame, 30, 20)
					}}
				>
					cùng <strong style={{ color: colors.ink, fontWeight: 700 }}>{meta.groupName}</strong> trong năm{' '}
					{meta.year}
				</p>
				<div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 28, ...fadeUp(frame, 44, 18) }}>
					{summary.mealsRank === 1 ? (
						<div
							style={{
								display: 'inline-flex',
								alignItems: 'center',
								gap: 12,
								padding: '16px 28px',
								borderRadius: 999,
								backgroundColor: '#fbf3e0',
								border: '2px solid rgba(184, 138, 62, 0.35)',
								fontFamily: fonts.sans,
								fontSize: 32,
								fontWeight: 700,
								color: '#7d5a20'
							}}
						>
							<CrownIcon size={30} color={colors.gold} strokeWidth={2.1} />
							Nhiều nhất hội
						</div>
					) : (
						<div style={softBadge}>
							#{summary.mealsRank} / {summary.mealsRankTotal} thành viên chăm ăn
						</div>
					)}
					<div style={softBadge}>{summary.activeDays} ngày có mặt</div>
				</div>
			</div>

			{/* Plate wall */}
			<div
				style={{
					position: 'absolute',
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					top: 900,
					height: 668,
					borderRadius: 46,
					backgroundColor: colors.card,
					border: `2px solid ${colors.line}`,
					boxShadow: '0 26px 70px rgba(32, 56, 42, 0.10)',
					padding: '42px 44px 36px',
					opacity: cardIn,
					transform: `translateY(${(1 - cardIn) * 50}px)`
				}}
			>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 600,
							fontSize: 27,
							letterSpacing: '0.16em',
							textTransform: 'uppercase',
							color: colors.inkSoft
						}}
					>
						{meals} bữa ăn · mỗi đĩa một lần
					</span>
					<SparkleIcon size={32} color={colors.gold} strokeWidth={1.8} />
				</div>
				<div
					style={{
						display: 'grid',
						gridTemplateColumns: `repeat(${cols}, ${cellSize}px)`,
						gap,
						justifyContent: 'center',
						alignContent: 'center',
						height: gridHeight,
						marginTop: 16
					}}
				>
					{Array.from({ length: shown }, (_, index) => {
						const scale = pop(frame, fps, 16 + index * 1.05, 13);
						const color = PLATE_COLORS[index % PLATE_COLORS.length];
						const highlight = summary.mealsRank === 1 && index % 11 === 5;
						return (
							<div
								key={index}
								style={{
									width: cellSize,
									height: cellSize,
									borderRadius: '50%',
									border: `3px solid ${highlight ? colors.gold : color}`,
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
										backgroundColor: highlight ? colors.goldBright : color,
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
						marginTop: 18,
						fontFamily: fonts.sans,
						fontSize: 28,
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

const softBadge: React.CSSProperties = {
	display: 'inline-flex',
	alignItems: 'center',
	padding: '16px 28px',
	borderRadius: 999,
	backgroundColor: colors.greenSoft,
	fontFamily: fonts.sans,
	fontSize: 32,
	fontWeight: 600,
	color: colors.green
};
