import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { BrandMark, SparkleIcon, UtensilsIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { clamp, easeOut, fadeUp, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MobilePaperBackground } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

export const MobileOpening: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { meta, user } = data;
	const name = user.name;
	const nameSize = name.length <= 4 ? 300 : name.length <= 8 ? 220 : name.length <= 14 ? 156 : 112;
	const ringIn = easeOut(frame, 4, 36);
	const nameReveal = interpolate(frame, [14, 52], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
	const lineWidth = easeOut(frame, 26, 26) * 190;
	const orbit = frame * 0.28;
	const [startY, startM, startD] = meta.windowStart.split('-');
	const [endY, endM, endD] = meta.cutoffDate.split('-');

	return (
		<SceneFrame fadeIn={fadeIn}>
			<MobilePaperBackground />
			<MobileChrome data={data} tone="light" />

			{/* Plate rings */}
			<div
				style={{
					position: 'absolute',
					left: '50%',
					top: 900,
					width: 860,
					height: 860,
					marginLeft: -430,
					marginTop: -430,
					borderRadius: '50%',
					border: '3px solid rgba(49, 94, 71, 0.10)',
					transform: `scale(${0.88 + ringIn * 0.12})`,
					opacity: ringIn
				}}
			/>
			<div
				style={{
					position: 'absolute',
					left: '50%',
					top: 900,
					width: 720,
					height: 720,
					marginLeft: -360,
					marginTop: -360,
					borderRadius: '50%',
					border: '2px dashed rgba(184, 138, 62, 0.28)',
					transform: `scale(${0.9 + ringIn * 0.1}) rotate(${orbit}deg)`,
					opacity: ringIn
				}}
			/>
			{[
				{ angle: -70, icon: 'sparkle' },
				{ angle: 20, icon: 'utensils' },
				{ angle: 110, icon: 'sparkle' },
				{ angle: 200, icon: 'utensils' }
			].map((item, index) => {
				const radians = ((item.angle + orbit * 0.35) * Math.PI) / 180;
				const radius = 360;
				return (
					<div
						key={index}
						style={{
							position: 'absolute',
							left: 540 + Math.cos(radians) * radius - 27,
							top: 900 + Math.sin(radians) * radius - 27,
							width: 54,
							height: 54,
							borderRadius: '50%',
							backgroundColor: colors.paper,
							border: '2px solid rgba(184, 138, 62, 0.35)',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							opacity: ringIn * 0.9
						}}
					>
						{item.icon === 'sparkle' ? (
							<SparkleIcon size={26} color={colors.gold} strokeWidth={1.8} />
						) : (
							<UtensilsIcon size={25} color={colors.green} strokeWidth={1.9} />
						)}
					</div>
				);
			})}

			{/* Watermark year */}
			<div
				style={{
					position: 'absolute',
					left: 0,
					right: 0,
					top: 790,
					textAlign: 'center',
					fontFamily: fonts.display,
					fontWeight: 800,
					fontSize: 380,
					lineHeight: 1,
					letterSpacing: '-0.05em',
					color: 'rgba(49, 94, 71, 0.065)'
				}}
			>
				{meta.year}
			</div>

			<div style={{ position: 'absolute', left: 0, right: 0, top: 320, textAlign: 'center' }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 29,
						letterSpacing: '0.24em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 6, 18)
					}}
				>
					Một năm ăn uống của
				</div>
				<div
					style={{
						marginTop: 44,
						fontFamily: fonts.display,
						fontWeight: 800,
						fontSize: nameSize,
						lineHeight: 0.98,
						letterSpacing: '-0.035em',
						color: colors.green,
						overflow: 'hidden',
						paddingBottom: 26
					}}
				>
					<div style={{ transform: `translateY(${(1 - nameReveal) * 110}%)`, opacity: nameReveal }}>
						{name}
					</div>
				</div>
				<div
					style={{
						width: lineWidth,
						height: 4,
						borderRadius: 2,
						background: `linear-gradient(90deg, transparent, ${colors.gold}, transparent)`,
						margin: '-14px auto 0'
					}}
				/>
				<div
					style={{
						marginTop: 44,
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						gap: 18,
						...fadeUp(frame, 34, 22)
					}}
				>
					<BrandMark size={58} variant="green" radius={17} />
					<span style={{ fontFamily: fonts.display, fontWeight: 600, fontSize: 58, color: colors.ink }}>
						{meta.groupName}
					</span>
				</div>
				<div
					style={{
						marginTop: 28,
						fontFamily: fonts.sans,
						fontSize: 33,
						fontWeight: 500,
						color: colors.inkSoft,
						...fadeUp(frame, 46, 18)
					}}
				>
					{startD}/{startM} – {endD}/{endM}/{endY}
				</div>
				<div
					style={{
						marginTop: 14,
						fontFamily: fonts.sans,
						fontSize: 31,
						fontWeight: 500,
						color: colors.inkSoft,
						...fadeUp(frame, 52, 18)
					}}
				>
					{meta.memberCount} thành viên · {meta.groupBills} hóa đơn
				</div>
			</div>

			<div
				style={{
					position: 'absolute',
					bottom: 120,
					left: 0,
					right: 0,
					display: 'flex',
					justifyContent: 'center',
					opacity: Math.min(1, pop(frame, 30, 60, 18)),
					transform: `translateY(${(1 - easeOut(frame, 60, 16)) * 16}px)`
				}}
			>
				<div
					style={{
						display: 'flex',
						alignItems: 'center',
						gap: 14,
						padding: '18px 34px',
						borderRadius: 999,
						backgroundColor: 'rgba(255, 254, 250, 0.86)',
						border: '2px solid rgba(49, 94, 71, 0.14)',
						fontFamily: fonts.sans,
						fontSize: 30,
						fontWeight: 600,
						color: colors.green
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
					Tính đến hết ngày {meta.cutoffLabel}
				</div>
			</div>
		</SceneFrame>
	);
};
