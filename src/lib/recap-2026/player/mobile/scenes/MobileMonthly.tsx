import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { compactVnd, easeOut, fadeUp, formatVnd, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MobilePaperBackground, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

const CARD_LEFT = 48;
const CARD_TOP = 566;
const CARD_WIDTH = 984;
const CARD_HEIGHT = 846;
const PLOT_LEFT = 116;
const PLOT_RIGHT = CARD_WIDTH - 44;
const BASELINE_Y = CARD_HEIGHT - 206;
const PLOT_HEIGHT = 470;

export const MobileMonthly: React.FC<SceneProps> = ({ data, fadeIn }) => {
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
			<MobilePaperBackground />
			<MobileChrome data={data} tone="light" chapter="03" />

			<div style={{ position: 'absolute', left: MOBILE_PADDING, right: MOBILE_PADDING, top: 190 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 29,
						letterSpacing: '0.2em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 2, 16)
					}}
				>
					Nhịp ăn theo tháng
				</div>
				<div
					style={{
						marginTop: 10,
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: 84,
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
							marginTop: 16,
							display: 'flex',
							alignItems: 'baseline',
							gap: 14,
							fontFamily: fonts.sans,
							fontSize: 37,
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
				<div
					style={{
						marginTop: 16,
						display: 'flex',
						alignItems: 'center',
						gap: 12,
						fontFamily: fonts.sans,
						fontSize: 30,
						fontWeight: 500,
						color: colors.inkSoft,
						...fadeUp(frame, 22, 16)
					}}
				>
					<span
						style={{
							width: 12,
							height: 12,
							borderRadius: '50%',
							backgroundColor: colors.gold,
							display: 'inline-block'
						}}
					/>
					{meta.activeMonths} tháng ăn uống
					{meta.firstActiveMonth && meta.lastActiveMonth
						? ` · ${meta.firstActiveMonth.label} → ${meta.lastActiveMonth.label} · ${meta.year}`
						: ''}
					· tính đến hết {meta.cutoffLabel}
				</div>
			</div>

			<div
				style={{
					position: 'absolute',
					left: CARD_LEFT,
					top: CARD_TOP,
					width: CARD_WIDTH,
					height: CARD_HEIGHT,
					borderRadius: 44,
					backgroundColor: colors.card,
					border: `2px solid ${colors.line}`,
					boxShadow: '0 24px 64px rgba(32, 56, 42, 0.09)',
					opacity: cardIn,
					transform: `translateY(${(1 - cardIn) * 40}px)`
				}}
			>
				<div
					style={{
						position: 'absolute',
						left: 48,
						top: 40,
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 27,
						letterSpacing: '0.14em',
						textTransform: 'uppercase',
						color: colors.inkSoft
					}}
				>
					Chi tiêu của bạn theo tháng
				</div>

				{gridSteps.map((value) => {
					const ratio = value / niceMax;
					const y = BASELINE_Y - ratio * PLOT_HEIGHT;
					return (
						<React.Fragment key={value}>
							<div
								style={{
									position: 'absolute',
									left: PLOT_LEFT - 8,
									right: 44,
									top: y,
									height: 0,
									borderTop: '2px dashed rgba(41, 54, 44, 0.10)',
									opacity: cardIn
								}}
							/>
							<div
								style={{
									position: 'absolute',
									left: 22,
									width: 78,
									top: y - 16,
									textAlign: 'right',
									fontFamily: fonts.sans,
									fontSize: 25,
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
						right: 44,
						top: BASELINE_Y,
						height: 2,
						backgroundColor: 'rgba(41, 54, 44, 0.16)'
					}}
				/>

				{monthly.map((month, index) => {
					const center = PLOT_LEFT + colWidth * (index + 0.5);
					const barWidth = 42;
					const grow = pop(frame, fps, 16 + index * 3.2, 16);
					const isPeak = hasData && month.month === peakMonth.month && month.share > 0;
					const barHeight = month.share > 0 ? Math.max(12, (month.share / niceMax) * PLOT_HEIGHT) : 8;
					const isActive = month.share > 0 || month.meals > 0;
					const ratio = month.share / niceMax;
					return (
						<React.Fragment key={month.month}>
							<div
								style={{
									position: 'absolute',
									left: center - barWidth / 2,
									top: BASELINE_Y - barHeight,
									width: barWidth,
									height: barHeight,
									borderRadius: isActive ? '14px 14px 5px 5px' : 4,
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
							{isPeak && grow > 0.05 ? (
								<div
									style={{
										position: 'absolute',
										left: center,
										top: BASELINE_Y - ratio * PLOT_HEIGHT - 66,
										transform: `translateX(-50%) translateY(${(1 - grow) * 12}px)`,
										opacity: Math.min(1, grow),
										padding: '10px 20px',
										borderRadius: 999,
										backgroundColor: '#fbf3e0',
										border: '2px solid rgba(184, 138, 62, 0.45)',
										fontFamily: fonts.sans,
										fontWeight: 700,
										fontSize: 29,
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
										top: BASELINE_Y - ratio * PLOT_HEIGHT - 42,
										transform: 'translateX(-50%)',
										opacity: Math.min(1, grow) * 0.85,
										fontFamily: fonts.sans,
										fontWeight: 600,
										fontSize: 25,
										color: colors.inkSoft,
										whiteSpace: 'nowrap'
									}}
								>
									{compactVnd(month.share)}
								</div>
							) : null}
							<div
								style={{
									position: 'absolute',
									left: center - 40,
									width: 80,
									top: BASELINE_Y + 18,
									textAlign: 'center',
									fontFamily: fonts.sans,
									fontSize: 28,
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
										top: BASELINE_Y + 54,
										textAlign: 'center',
										fontFamily: fonts.sans,
										fontSize: 19,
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
