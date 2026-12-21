import React from 'react';
import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from 'remotion';
import { BowlIcon, CrownIcon, ReceiptIcon, SparkleIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { clamp, easeOut, fadeUp, formatVnd, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

const CONFETTI_COLORS = [colors.goldBright, colors.cream, '#9cc09c', colors.gold, colors.terracotta, '#fff'];
const PARTICLE_COUNT = 30;

export const MobilePersona: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { persona, summary, payments, meta } = data;
	const isFeastKing = persona.id === 'feast-king';
	const titleSize = persona.title.length <= 10 ? 176 : persona.title.length <= 14 ? 140 : 104;
	const medallionPop = pop(frame, fps, 4, 13);
	const titlePop = pop(frame, fps, 10, 14);
	const burst = easeOut(frame, 12, 48);

	return (
		<SceneFrame fadeIn={fadeIn} background="#122d20">
			<AbsoluteFill
				style={{
					background:
						'radial-gradient(760px 560px at 50% 38%, rgba(233, 196, 106, 0.2), transparent 64%), radial-gradient(900px 700px at 8% 100%, rgba(74, 139, 99, 0.36), transparent 66%), linear-gradient(160deg, #193c2c 0%, #10291e 55%, #0b1e16 100%)'
				}}
			/>
			<svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0 }}>
				{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((index) => {
					const angle = (index / 12) * Math.PI * 2 + frame * 0.003;
					const opacity = 0.05 + 0.035 * (index % 2);
					return (
						<path
							key={index}
							d={`M 540 760 L ${540 + Math.cos(angle - 0.07) * 1500} ${760 + Math.sin(angle - 0.07) * 1500} L ${540 + Math.cos(angle + 0.07) * 1500} ${760 + Math.sin(angle + 0.07) * 1500} Z`}
							fill={colors.goldBright}
							opacity={opacity}
						/>
					);
				})}
			</svg>

			{/* Confetti */}
			<AbsoluteFill style={{ pointerEvents: 'none' }}>
				{Array.from({ length: PARTICLE_COUNT }, (_, index) => {
					const angle = (index / PARTICLE_COUNT) * Math.PI * 2 + (random(`angle-${index}`) - 0.5) * 0.35;
					const distance = 280 + random(`dist-${index}`) * 620;
					const x = 540 + Math.cos(angle) * distance * burst;
					const y = 800 + Math.sin(angle) * distance * 0.82 * burst + 160 * burst * burst;
					const size = 10 + random(`size-${index}`) * 20;
					const opacity = interpolate(frame, [10, 20, 46, 86], [0, 1, 1, 0], clamp);
					const rotate = random(`rot-${index}`) * 360 + frame * (random(`spin-${index}`) - 0.5) * 5;
					const color = CONFETTI_COLORS[index % CONFETTI_COLORS.length];
					const isRect = index % 3 === 0;
					return (
						<div
							key={index}
							style={{
								position: 'absolute',
								left: x,
								top: y,
								width: isRect ? size * 0.7 : size,
								height: isRect ? size * 1.5 : size,
								borderRadius: isRect ? 3 : '50%',
								backgroundColor: color,
								opacity,
								transform: `rotate(${rotate}deg)`
							}}
						/>
					);
				})}
			</AbsoluteFill>

			<MobileChrome data={data} tone="dark" chapter="08" />

			<div
				style={{
					position: 'absolute',
					top: 208,
					left: 0,
					right: 0,
					textAlign: 'center',
					fontFamily: fonts.sans,
					fontWeight: 600,
					fontSize: 28,
					letterSpacing: '0.22em',
					textTransform: 'uppercase',
					color: colors.goldBright,
					...fadeUp(frame, 2, 14)
				}}
			>
				Hành tinh ẩm thực {meta.year} của bạn
			</div>

			<div
				style={{
					position: 'absolute',
					top: 300,
					left: '50%',
					transform: 'translateX(-50%)',
					width: 280,
					height: 280,
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'center'
				}}
			>
				<div
					style={{
						position: 'absolute',
						inset: 0,
						borderRadius: '50%',
						border: '3px dashed rgba(233, 196, 106, 0.55)',
						transform: `rotate(${frame * 0.5}deg)`
					}}
				/>
				<div
					style={{
						width: 204,
						height: 204,
						borderRadius: '50%',
						background: 'radial-gradient(circle at 38% 30%, #3a6c51 0%, #1d4432 58%, #133023 100%)',
						border: `5px solid ${colors.goldBright}`,
						boxShadow: '0 0 60px rgba(233, 196, 106, 0.32)',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						transform: `scale(${medallionPop})`,
						opacity: Math.min(1, medallionPop)
					}}
				>
					{isFeastKing ? (
						<CrownIcon size={112} color={colors.goldBright} strokeWidth={1.6} />
					) : (
						<BowlIcon size={108} color={colors.goldBright} strokeWidth={1.7} />
					)}
				</div>
			</div>

			<div
				style={{
					position: 'absolute',
					top: 636,
					left: 0,
					right: 0,
					textAlign: 'center',
					opacity: Math.min(1, titlePop),
					transform: `scale(${0.58 + titlePop * 0.42})`
				}}
			>
				<span
					style={{
						fontFamily: fonts.display,
						fontWeight: 900,
						fontSize: titleSize,
						lineHeight: 1.22,
						letterSpacing: '-0.03em',
						color: '#f2d58a',
						paddingLeft: 10,
						paddingRight: 10
					}}
				>
					{persona.title}
				</span>
			</div>

			<div
				style={{
					position: 'absolute',
					top: 904,
					left: 70,
					right: 70,
					textAlign: 'center',
					fontFamily: fonts.display,
					fontWeight: 500,
					fontSize: 54,
					color: 'rgba(247, 239, 224, 0.9)',
					...fadeUp(frame, 20, 18)
				}}
			>
				{persona.subtitle}
			</div>
			<div
				style={{
					position: 'absolute',
					top: 996,
					left: 70,
					right: 70,
					textAlign: 'center',
					fontFamily: fonts.sans,
					fontSize: 37,
					fontWeight: 500,
					lineHeight: 1.38,
					color: 'rgba(247, 239, 224, 0.7)',
					...fadeUp(frame, 26, 16)
				}}
			>
				{persona.description}
			</div>

			<div
				style={{
					position: 'absolute',
					top: 1188,
					left: 0,
					right: 0,
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					gap: 18
				}}
			>
				{[
					{
						icon: <CrownIcon size={34} color={colors.goldBright} strokeWidth={1.9} />,
						text: `#${payments.rank} ${payments.title}`
					},
					{
						icon: <ReceiptIcon size={34} color={colors.goldBright} strokeWidth={1.9} />,
						text: `${summary.mealsJoined} bữa ăn`
					},
					{
						icon: <SparkleIcon size={34} color={colors.goldBright} strokeWidth={1.9} />,
						text: `${formatVnd(summary.totalShare)} phần ăn`
					}
				].map((chip, index) => (
					<div
						key={chip.text}
						style={{
							display: 'flex',
							alignItems: 'center',
							gap: 14,
							padding: '17px 34px',
							borderRadius: 999,
							backgroundColor: 'rgba(255, 255, 255, 0.07)',
							border: '2px solid rgba(233, 196, 106, 0.32)',
							fontFamily: fonts.sans,
							fontWeight: 600,
							fontSize: 36,
							color: colors.cream,
							...fadeUp(frame, 32 + index * 5, 16)
						}}
					>
						{chip.icon}
						{chip.text}
					</div>
				))}
			</div>
		</SceneFrame>
	);
};
