import React from 'react';
import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { BowlIcon, CrownIcon, ReceiptIcon, SparkleIcon } from '../components/Icons';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { clamp, easeOut, fadeUp, formatVnd, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

const CONFETTI_COLORS = [colors.goldBright, colors.cream, '#9cc09c', colors.gold, colors.terracotta, '#fff'];
const PARTICLE_COUNT = 34;

export const Persona: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { persona, summary, payments, user, meta } = data;
	const isFeastKing = persona.id === 'feast-king';
	const titleSize = persona.title.length <= 11 ? 164 : persona.title.length <= 15 ? 126 : 98;

	const medallionPop = pop(frame, fps, 4, 13);
	const titlePop = pop(frame, fps, 10, 14);
	const ringSpin = frame * 0.5;
	const burst = easeOut(frame, 12, 48);

	return (
		<SceneFrame fadeIn={fadeIn} background="#122d20">
			<AbsoluteFill
				style={{
					background:
						'radial-gradient(900px 560px at 50% 36%, rgba(233, 196, 106, 0.16), transparent 62%), radial-gradient(900px 700px at 12% 100%, rgba(74, 139, 99, 0.34), transparent 64%), linear-gradient(160deg, #193c2c 0%, #10291e 55%, #0b1e16 100%)'
				}}
			/>
			{/* Rotating sunburst */}
			<div
				style={{
					position: 'absolute',
					left: 960 - 1300,
					top: 540 - 1300,
					width: 2600,
					height: 2600,
					background:
						'repeating-conic-gradient(from 0deg at 50% 50%, rgba(233, 196, 106, 0.13) 0deg 4deg, rgba(233, 196, 106, 0) 4deg 15deg)',
					transform: `rotate(${frame * 0.1}deg)`,
					maskImage: 'radial-gradient(circle, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 36%, transparent 64%)',
					WebkitMaskImage:
						'radial-gradient(circle, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 36%, transparent 64%)'
				}}
			/>

			{/* Confetti burst */}
			<AbsoluteFill style={{ pointerEvents: 'none' }}>
				{Array.from({ length: PARTICLE_COUNT }, (_, index) => {
					const angle = (index / PARTICLE_COUNT) * Math.PI * 2 + (random(`angle-${index}`) - 0.5) * 0.35;
					const distance = 280 + random(`dist-${index}`) * 560;
					const x = 960 + Math.cos(angle) * distance * burst;
					const y = 520 + Math.sin(angle) * distance * 0.72 * burst + 110 * burst * burst;
					const size = 8 + random(`size-${index}`) * 16;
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

			<SceneChrome data={data} tone="dark" chapter="08" />

			<div
				style={{
					position: 'absolute',
					top: 172,
					left: 0,
					right: 0,
					textAlign: 'center',
					fontFamily: fonts.sans,
					fontWeight: 600,
					fontSize: 23,
					letterSpacing: '0.26em',
					textTransform: 'uppercase',
					color: colors.goldBright,
					...fadeUp(frame, 2, 14)
				}}
			>
				Hành tinh ẩm thực {meta.year} của bạn
			</div>

			{/* Medallion */}
			<div
				style={{
					position: 'absolute',
					top: 256,
					left: '50%',
					transform: 'translateX(-50%)',
					width: 230,
					height: 230,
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
						border: '2.5px dashed rgba(233, 196, 106, 0.55)',
						transform: `rotate(${ringSpin}deg)`
					}}
				/>
				<div
					style={{
						width: 166,
						height: 166,
						borderRadius: '50%',
						background: 'radial-gradient(circle at 38% 30%, #3a6c51 0%, #1d4432 58%, #133023 100%)',
						border: `4px solid ${colors.goldBright}`,
						boxShadow: '0 0 56px rgba(233, 196, 106, 0.32), inset 0 0 28px rgba(0, 0, 0, 0.28)',
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						transform: `scale(${medallionPop})`,
						opacity: Math.min(1, medallionPop)
					}}
				>
					{isFeastKing ? (
						<CrownIcon size={88} color={colors.goldBright} strokeWidth={1.6} />
					) : (
						<BowlIcon size={84} color={colors.goldBright} strokeWidth={1.7} />
					)}
				</div>
			</div>

			{/* Title */}
			<div
				style={{
					position: 'absolute',
					top: 508,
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
						lineHeight: 1.2,
						letterSpacing: '-0.03em',
						background: 'linear-gradient(180deg, #fff8e6 0%, #f2d58a 50%, #d2a14b 100%)',
						WebkitBackgroundClip: 'text',
						backgroundClip: 'text',
						color: 'transparent',
						paddingLeft: 14,
						paddingRight: 14
					}}
				>
					{persona.title}
				</span>
			</div>

			<div
				style={{
					position: 'absolute',
					top: 726,
					left: 0,
					right: 0,
					textAlign: 'center',
					fontFamily: fonts.display,
					fontWeight: 500,
					fontSize: 42,
					color: 'rgba(247, 239, 224, 0.9)',
					...fadeUp(frame, 20, 18)
				}}
			>
				{persona.subtitle}
			</div>
			<div
				style={{
					position: 'absolute',
					top: 796,
					left: 0,
					right: 0,
					display: 'flex',
					justifyContent: 'center',
					...fadeUp(frame, 26, 16)
				}}
			>
				<div
					style={{
						maxWidth: 1240,
						textAlign: 'center',
						fontFamily: fonts.sans,
						fontSize: 28,
						fontWeight: 500,
						lineHeight: 1.4,
						color: 'rgba(247, 239, 224, 0.68)'
					}}
				>
					{persona.description}
				</div>
			</div>

			{/* Chips */}
			<div
				style={{
					position: 'absolute',
					top: 882,
					left: 0,
					right: 0,
					display: 'flex',
					justifyContent: 'center',
					gap: 16
				}}
			>
				{[
					{
						icon: <CrownIcon size={24} color={colors.goldBright} strokeWidth={1.9} />,
						text: `#${payments.rank} ${payments.title}`
					},
					{
						icon: <ReceiptIcon size={24} color={colors.goldBright} strokeWidth={1.9} />,
						text: `${summary.mealsJoined} bữa ăn`
					},
					{
						icon: <SparkleIcon size={24} color={colors.goldBright} strokeWidth={1.9} />,
						text: `${formatVnd(summary.totalShare)} phần ăn`
					}
				].map((chip, index) => (
					<div
						key={chip.text}
						style={{
							display: 'flex',
							alignItems: 'center',
							gap: 10,
							padding: '13px 24px',
							borderRadius: 999,
							backgroundColor: 'rgba(255, 255, 255, 0.07)',
							border: '1.5px solid rgba(233, 196, 106, 0.32)',
							fontFamily: fonts.sans,
							fontWeight: 600,
							fontSize: 24,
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
