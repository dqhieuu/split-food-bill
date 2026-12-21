import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { PaperBackground } from '../components/PaperBackground';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { compactVnd, easeOut, fadeUp, formatVnd, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

const CARD_LEFT = 110;
const CARD_TOP = 378;
const CARD_WIDTH = 1700;
const CARD_HEIGHT = 578;
const PLOT_LEFT = 118;
const PLOT_RIGHT = CARD_WIDTH - 54;
const BASELINE_Y = CARD_HEIGHT - 82;
const PLOT_HEIGHT = 356;

export const Monthly: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { monthly, peakMonth, meta } = data;
	const cardIn = easeOut(frame, 4, 26);
	const hasData = peakMonth.share > 0;
	const niceMax = Math.max(1_000_000, Math.ceil(peakMonth.share / 1_000_000) * 1_000_000);
	const plotWidth = PLOT_RIGHT - PLOT_LEFT;
	const colWidth = plotWidth / 12;
	const gridSteps = [1, 2, 3, 4].map((step) => (niceMax / 4) * step);

	return (
		<SceneFrame fadeIn={fadeIn}>
			<PaperBackground accent="green" />
			<SceneChrome data={data} tone="light" chapter="03" />

			<div style={{ position: 'absolute', left: 114, top: 142 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 23,
						letterSpacing: '0.22em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 2, 16)
					}}
				>
					Nhịp ăn theo tháng
				</div>
				<div
					style={{
						marginTop: 8,
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: 74,
						lineHeight: 1.18,
						letterSpacing: '-0.02em',
						color: colors.ink,
						...fadeUp(frame, 8, 24)
					}}
				>
					{hasData ? `Tháng ${peakMonth.month} ăn đậm nhất` : 'Chưa có tháng nào ăn uống'}
				</div>
				{hasData ? (
					<div
						style={{
							marginTop: 14,
							display: 'flex',
							alignItems: 'baseline',
							gap: 14,
							fontFamily: fonts.sans,
							fontSize: 29,
							fontWeight: 500,
							color: colors.inkSoft,
							...fadeUp(frame, 16, 18)
						}}
					>
						<span style={{ color: colors.green, fontWeight: 700 }}>{formatVnd(peakMonth.share)}</span>
						<span style={{ opacity: 0.45 }}>·</span>
						<span>
							<strong style={{ color: colors.ink, fontWeight: 700 }}>{peakMonth.meals} bữa</strong> trong
							tháng
						</span>
					</div>
				) : null}
			</div>

			<div
				style={{
					position: 'absolute',
					right: 114,
					top: 168,
					textAlign: 'right',
					...fadeUp(frame, 18, 18)
				}}
			>
				<div
					style={{
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: 70,
						lineHeight: 1,
						color: colors.green
					}}
				>
					{meta.activeMonths} tháng
				</div>
				<div
					style={{
						marginTop: 6,
						fontFamily: fonts.sans,
						fontSize: 23,
						fontWeight: 500,
						color: colors.inkSoft
					}}
				>
					{meta.firstActiveMonth && meta.lastActiveMonth
						? `${meta.firstActiveMonth.label} → ${meta.lastActiveMonth.label} · ${meta.year}`
						: meta.year}
				</div>
			</div>

			{/* Chart card */}
			<div
				style={{
					position: 'absolute',
					left: CARD_LEFT,
					top: CARD_TOP,
					width: CARD_WIDTH,
					height: CARD_HEIGHT,
					borderRadius: 38,
					backgroundColor: colors.card,
					border: `1px solid ${colors.line}`,
					boxShadow: '0 24px 64px rgba(32, 56, 42, 0.09)',
					opacity: cardIn,
					transform: `translateY(${(1 - cardIn) * 40}px)`
				}}
			>
				<div
					style={{
						position: 'absolute',
						left: 56,
						top: 34,
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 21,
						letterSpacing: '0.16em',
						textTransform: 'uppercase',
						color: colors.inkSoft
					}}
				>
					Chi tiêu của bạn theo tháng
				</div>
				<div
					style={{
						position: 'absolute',
						right: 56,
						top: 33,
						display: 'flex',
						alignItems: 'center',
						gap: 10,
						fontFamily: fonts.sans,
						fontWeight: 500,
						fontSize: 21,
						color: colors.inkSoft
					}}
				>
					<span
						style={{
							width: 9,
							height: 9,
							borderRadius: '50%',
							backgroundColor: colors.gold,
							display: 'inline-block'
						}}
					/>
					Tính đến hết {meta.cutoffLabel}
				</div>

				{/* gridlines + y labels */}
				{gridSteps.map((value) => {
					const ratio = value / niceMax;
					const y = BASELINE_Y - ratio * PLOT_HEIGHT;
					return (
						<React.Fragment key={value}>
							<div
								style={{
									position: 'absolute',
									left: PLOT_LEFT - 8,
									right: 54,
									top: y,
									height: 0,
									borderTop: '1.5px dashed rgba(41, 54, 44, 0.10)',
									opacity: cardIn
								}}
							/>
							<div
								style={{
									position: 'absolute',
									left: 38,
									width: 66,
									top: y - 13,
									textAlign: 'right',
									fontFamily: fonts.sans,
									fontSize: 19,
									fontWeight: 500,
									color: colors.inkFaint
								}}
							>
								{compactVnd(value)}
							</div>
						</React.Fragment>
					);
				})}
				<div
					style={{
						position: 'absolute',
						left: PLOT_LEFT - 8,
						right: 54,
						top: BASELINE_Y,
						height: 2,
						backgroundColor: 'rgba(41, 54, 44, 0.16)'
					}}
				/>

				{/* bars */}
				{monthly.map((month, index) => {
					const center = PLOT_LEFT + colWidth * (index + 0.5);
					const barWidth = 72;
					const grow = pop(frame, fps, 16 + index * 3.2, 16);
					const isPeak = hasData && month.month === peakMonth.month && month.share > 0;
					const barHeight = month.share > 0 ? Math.max(10, (month.share / niceMax) * PLOT_HEIGHT) : 6;
					const isActive = month.share > 0 || month.meals > 0;
					const ratio = month.share / niceMax;
					return (
						<React.Fragment key={month.month}>
							{/* bar */}
							<div
								style={{
									position: 'absolute',
									left: center - barWidth / 2,
									top: BASELINE_Y - barHeight,
									width: barWidth,
									height: barHeight,
									borderRadius: isActive ? '16px 16px 5px 5px' : 4,
									background: isPeak
										? `linear-gradient(180deg, ${colors.goldBright} 0%, ${colors.gold} 100%)`
										: isActive
											? `linear-gradient(180deg, #4d7d63 0%, ${colors.green} 100%)`
											: 'rgba(41, 54, 44, 0.09)',
									boxShadow: isPeak
										? '0 12px 30px rgba(184, 138, 62, 0.32)'
										: isActive
											? '0 10px 24px rgba(49, 94, 71, 0.18)'
											: undefined,
									transformOrigin: 'bottom center',
									transform: `scaleY(${grow})`,
									opacity: Math.min(1, grow)
								}}
							/>
							{/* value label */}
							{isPeak && grow > 0.05 ? (
								<div
									style={{
										position: 'absolute',
										left: center,
										top: BASELINE_Y - ratio * PLOT_HEIGHT - 54,
										transform: `translateX(-50%) translateY(${(1 - grow) * 12}px)`,
										opacity: Math.min(1, grow),
										padding: '8px 22px',
										borderRadius: 999,
										backgroundColor: '#fbf3e0',
										border: '1.5px solid rgba(184, 138, 62, 0.45)',
										boxShadow: '0 8px 22px rgba(184, 138, 62, 0.18)',
										fontFamily: fonts.sans,
										fontWeight: 700,
										fontSize: 24,
										color: '#7d5a20',
										whiteSpace: 'nowrap'
									}}
								>
									{formatVnd(month.share)}
								</div>
							) : isActive && grow > 0.05 ? (
								<div
									style={{
										position: 'absolute',
										left: center,
										top: BASELINE_Y - ratio * PLOT_HEIGHT - 34,
										transform: 'translateX(-50%)',
										opacity: Math.min(1, grow) * 0.85,
										fontFamily: fonts.sans,
										fontWeight: 600,
										fontSize: 21,
										color: colors.inkSoft,
										whiteSpace: 'nowrap'
									}}
								>
									{compactVnd(month.share)}
								</div>
							) : null}
							{/* month label */}
							<div
								style={{
									position: 'absolute',
									left: center - 40,
									width: 80,
									top: BASELINE_Y + 16,
									textAlign: 'center',
									fontFamily: fonts.sans,
									fontSize: 23,
									fontWeight: isActive ? 700 : 500,
									color: isPeak ? '#8a6421' : isActive ? colors.ink : colors.inkFaint
								}}
							>
								{month.label}
							</div>
							{isActive ? (
								<div
									style={{
										position: 'absolute',
										left: center - 50,
										width: 100,
										top: BASELINE_Y + 46,
										textAlign: 'center',
										fontFamily: fonts.sans,
										fontSize: 18,
										fontWeight: 500,
										color: colors.inkFaint
									}}
								>
									{month.meals} bữa
								</div>
							) : null}
						</React.Fragment>
					);
				})}
			</div>
		</SceneFrame>
	);
};
