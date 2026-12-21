import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { PaperBackground } from '../components/PaperBackground';
import { BrandMark, SparkleIcon, UtensilsIcon } from '../components/Icons';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { clamp, easeOut, fadeUp, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

export const Opening: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { meta, user } = data;
	const name = user.name;
	const nameSize = name.length <= 4 ? 290 : name.length <= 8 ? 220 : name.length <= 14 ? 160 : 118;

	const ringIn = easeOut(frame, 4, 36);
	const lineWidth = easeOut(frame, 26, 26) * 190;
	const nameReveal = interpolate(frame, [14, 52], [0, 1], {
		...clamp,
		easing: Easing.out(Easing.cubic)
	});
	const orbit = frame * 0.28;
	const watermarkScale = interpolate(frame, [0, 150], [1.08, 1], clamp);

	return (
		<SceneFrame fadeIn={fadeIn}>
			<PaperBackground accent="mixed" />
			<SceneChrome data={data} tone="light" />

			{/* Decorative plate rings */}
			<AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
				<div
					style={{
						position: 'absolute',
						top: 86,
						width: 860,
						height: 860,
						borderRadius: '50%',
						border: '2px solid rgba(49, 94, 71, 0.10)',
						transform: `scale(${0.88 + ringIn * 0.12})`,
						opacity: ringIn
					}}
				/>
				<div
					style={{
						position: 'absolute',
						top: 146,
						width: 740,
						height: 740,
						borderRadius: '50%',
						border: '1.5px dashed rgba(184, 138, 62, 0.28)',
						transform: `scale(${0.9 + ringIn * 0.1}) rotate(${orbit}deg)`,
						opacity: ringIn
					}}
				/>
				{/* orbiting icons on the dashed ring */}
				{[
					{ angle: -70, icon: 'sparkle' },
					{ angle: 20, icon: 'utensils' },
					{ angle: 110, icon: 'sparkle' },
					{ angle: 200, icon: 'utensils' }
				].map((item, index) => {
					const radians = ((item.angle + orbit * 0.35) * Math.PI) / 180;
					const radius = 370;
					return (
						<div
							key={index}
							style={{
								position: 'absolute',
								left: '50%',
								top: '50%',
								transform: `translate(${Math.cos(radians) * radius - 23}px, ${Math.sin(radians) * radius - 23}px)`,
								width: 46,
								height: 46,
								borderRadius: '50%',
								backgroundColor: colors.paper,
								border: '1px solid rgba(184, 138, 62, 0.35)',
								display: 'flex',
								alignItems: 'center',
								justifyContent: 'center',
								opacity: ringIn * 0.9
							}}
						>
							{item.icon === 'sparkle' ? (
								<SparkleIcon size={22} color={colors.gold} strokeWidth={1.8} />
							) : (
								<UtensilsIcon size={21} color={colors.green} strokeWidth={1.9} />
							)}
						</div>
					);
				})}
			</AbsoluteFill>

			{/* Giant watermark year */}
			<div
				style={{
					position: 'absolute',
					inset: 0,
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'center',
					paddingTop: 80,
					fontFamily: fonts.display,
					fontWeight: 800,
					fontSize: 470,
					lineHeight: 1,
					letterSpacing: '-0.05em',
					color: 'rgba(49, 94, 71, 0.065)',
					transform: `scale(${watermarkScale})`,
					userSelect: 'none'
				}}
			>
				{meta.year}
			</div>

			<AbsoluteFill style={{ alignItems: 'center', paddingTop: 150 }}>
				<div
					style={{
						display: 'flex',
						alignItems: 'center',
						gap: 14,
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 24,
						letterSpacing: '0.28em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 6, 18)
					}}
				>
					<span style={{ width: 44, height: 1.5, backgroundColor: 'rgba(184,138,62,0.55)' }} />
					Một năm ăn uống của
					<span style={{ width: 44, height: 1.5, backgroundColor: 'rgba(184,138,62,0.55)' }} />
				</div>

				<div
					style={{
						marginTop: 22,
						fontFamily: fonts.display,
						fontWeight: 800,
						fontSize: nameSize,
						lineHeight: 0.98,
						letterSpacing: '-0.035em',
						color: colors.green,
						overflow: 'hidden',
						paddingBottom: 22
					}}
				>
					<div
						style={{
							transform: `translateY(${(1 - nameReveal) * 110}%)`,
							opacity: nameReveal
						}}
					>
						{name}
					</div>
				</div>

				<div
					style={{
						width: lineWidth,
						height: 3,
						borderRadius: 2,
						background: `linear-gradient(90deg, transparent, ${colors.gold}, transparent)`,
						marginTop: -8
					}}
				/>

				<div
					style={{
						marginTop: 28,
						display: 'flex',
						alignItems: 'center',
						gap: 16,
						...fadeUp(frame, 34, 22)
					}}
				>
					<BrandMark size={48} variant="green" radius={14} />
					<span
						style={{
							fontFamily: fonts.display,
							fontWeight: 600,
							fontSize: 50,
							letterSpacing: '-0.01em',
							color: colors.ink
						}}
					>
						{meta.groupName}
					</span>
				</div>

				<div
					style={{
						marginTop: 24,
						display: 'flex',
						alignItems: 'center',
						gap: 16,
						fontFamily: fonts.sans,
						fontSize: 25,
						fontWeight: 500,
						color: colors.inkSoft,
						...fadeUp(frame, 46, 18)
					}}
				>
					<span>{formatDateRange(meta.windowStart, meta.cutoffDate)}</span>
					<span style={{ opacity: 0.4 }}>·</span>
					<span>{meta.memberCount} thành viên</span>
					<span style={{ opacity: 0.4 }}>·</span>
					<span>{meta.groupBills} hóa đơn</span>
				</div>
			</AbsoluteFill>

			<div
				style={{
					position: 'absolute',
					bottom: 54,
					left: 0,
					right: 0,
					display: 'flex',
					justifyContent: 'center',
					opacity: Math.min(1, pop(frame, fps, 60, 18)),
					transform: `translateY(${(1 - easeOut(frame, 60, 16)) * 14}px)`
				}}
			>
				<div
					style={{
						display: 'flex',
						alignItems: 'center',
						gap: 12,
						padding: '14px 28px',
						borderRadius: 999,
						backgroundColor: 'rgba(255, 254, 250, 0.82)',
						border: '1px solid rgba(49, 94, 71, 0.14)',
						boxShadow: '0 8px 28px rgba(32, 56, 42, 0.08)',
						fontFamily: fonts.sans,
						fontSize: 22,
						fontWeight: 600,
						color: colors.green,
						letterSpacing: '0.01em'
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
					Tính đến hết ngày {meta.cutoffLabel}
				</div>
			</div>
		</SceneFrame>
	);
};

function formatDateRange(start: string, end: string) {
	const [, sm, sd] = start.split('-');
	const [ey, em, ed] = end.split('-');
	return `${sd}/${sm} – ${ed}/${em}/${ey}`;
}
