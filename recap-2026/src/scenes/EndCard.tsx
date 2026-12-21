import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandMark, CrownIcon, ReceiptIcon, SparkleIcon, WalletIcon } from '../components/Icons';
import { PaperBackground } from '../components/PaperBackground';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { easeOut, fadeUp, formatNumber, formatVnd, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

export const EndCard: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { meta, user, summary, payments, persona } = data;
	const markPop = pop(frame, fps, 4, 13);
	const rankText = `#${payments.rank} · ${payments.title}`;
	const rankSize = rankText.length <= 10 ? 60 : rankText.length <= 15 ? 48 : 38;

	const tiles = [
		{
			overline: 'Ăn uống',
			value: formatNumber(summary.mealsJoined),
			label: 'bữa ăn cùng hội',
			color: colors.green,
			size: 96,
			icon: <SparkleIcon size={28} color={colors.gold} strokeWidth={1.8} />
		},
		{
			overline: 'Chi tiêu',
			value: formatVnd(summary.totalShare),
			label: 'tiền phần của bạn',
			color: colors.green,
			size: 49,
			icon: <WalletIcon size={28} color={colors.gold} strokeWidth={1.8} />
		},
		{
			overline: 'Ứng trước',
			value: formatNumber(summary.organizedBills),
			label: 'hóa đơn đứng tên',
			color: colors.green,
			size: 96,
			icon: <ReceiptIcon size={28} color={colors.gold} strokeWidth={1.8} />
		},
		{
			overline: 'Hoàng gia',
			value: rankText,
			label: `vị thế cuối năm ${meta.year}`,
			color: '#8a6421',
			size: rankSize,
			icon: <CrownIcon size={28} color={colors.gold} strokeWidth={1.8} />
		}
	];

	return (
		<SceneFrame fadeIn={fadeIn}>
			<PaperBackground warm accent="mixed" />
			<SceneChrome data={data} tone="light" />

			<div
				style={{
					position: 'absolute',
					top: 136,
					left: '50%',
					transform: `translateX(-50%) scale(${markPop})`,
					opacity: Math.min(1, markPop)
				}}
			>
				<BrandMark size={88} variant="green" radius={26} />
			</div>

			<div
				style={{
					position: 'absolute',
					top: 248,
					left: 0,
					right: 0,
					textAlign: 'center',
					fontFamily: fonts.sans,
					fontWeight: 600,
					fontSize: 22,
					letterSpacing: '0.24em',
					textTransform: 'uppercase',
					color: colors.gold,
					...fadeUp(frame, 6, 14)
				}}
			>
				Cảm ơn bạn đã ăn cùng hội năm {meta.year}
			</div>

			<div
				style={{
					position: 'absolute',
					top: 282,
					left: 0,
					right: 0,
					textAlign: 'center',
					fontFamily: fonts.display,
					fontWeight: 700,
					fontSize: 74,
					lineHeight: 1.18,
					letterSpacing: '-0.025em',
					color: colors.ink,
					...fadeUp(frame, 12, 26)
				}}
			>
				Hẹn gặp lại ở những bữa ăn năm {meta.year + 1}
			</div>

			<div
				style={{
					position: 'absolute',
					top: 398,
					left: 0,
					right: 0,
					textAlign: 'center',
					fontFamily: fonts.sans,
					fontWeight: 500,
					fontSize: 27,
					color: colors.inkSoft,
					...fadeUp(frame, 18, 16)
				}}
			>
				{user.name} · {meta.groupName} · {meta.cutoffLabel}
			</div>

			{/* Summary tiles */}
			<div
				style={{
					position: 'absolute',
					left: 110,
					top: 474,
					width: 1700,
					display: 'flex',
					gap: 24
				}}
			>
				{tiles.map((tile, index) => {
					const appear = pop(frame, fps, 24 + index * 8, 17);
					return (
						<div
							key={tile.overline}
							style={{
								width: 407,
								height: 228,
								borderRadius: 30,
								backgroundColor: colors.card,
								border: `1px solid ${colors.line}`,
								boxShadow: '0 16px 40px rgba(32, 56, 42, 0.08)',
								padding: '26px 30px 24px',
								display: 'flex',
								flexDirection: 'column',
								opacity: Math.min(1, appear),
								transform: `translateY(${(1 - appear) * 34}px)`
							}}
						>
							<div
								style={{
									display: 'flex',
									alignItems: 'center',
									justifyContent: 'space-between'
								}}
							>
								<span
									style={{
										fontFamily: fonts.sans,
										fontWeight: 600,
										fontSize: 19,
										letterSpacing: '0.18em',
										textTransform: 'uppercase',
										color: colors.inkSoft
									}}
								>
									{tile.overline}
								</span>
								{tile.icon}
							</div>
							<div
								style={{
									flex: 1,
									display: 'flex',
									alignItems: 'center',
									fontFamily: fonts.display,
									fontWeight: 800,
									fontSize: tile.size,
									lineHeight: 1,
									letterSpacing: '-0.025em',
									color: tile.color,
									whiteSpace: 'nowrap'
								}}
							>
								{tile.value}
							</div>
							<div
								style={{
									fontFamily: fonts.sans,
									fontWeight: 500,
									fontSize: 22,
									color: colors.inkSoft
								}}
							>
								{tile.label}
							</div>
						</div>
					);
				})}
			</div>

			{/* Persona pill */}
			<div
				style={{
					position: 'absolute',
					top: 758,
					left: 0,
					right: 0,
					display: 'flex',
					justifyContent: 'center',
					...fadeUp(frame, 56, 18)
				}}
			>
				<div
					style={{
						display: 'flex',
						alignItems: 'center',
						gap: 14,
						padding: '15px 34px',
						borderRadius: 999,
						backgroundColor: colors.greenDeep,
						color: colors.cream,
						fontFamily: fonts.sans,
						fontWeight: 700,
						fontSize: 29,
						boxShadow: '0 16px 36px rgba(31, 68, 51, 0.24)'
					}}
				>
					<CrownIcon size={28} color={colors.goldBright} strokeWidth={1.9} />
					{persona.title} {meta.year}
					<span style={{ opacity: 0.5, fontWeight: 500 }}>·</span>
					<span style={{ fontWeight: 500, opacity: 0.85 }}>{persona.subtitle}</span>
				</div>
			</div>

			<div
				style={{
					position: 'absolute',
					top: 846,
					left: 0,
					right: 0,
					textAlign: 'center',
					fontFamily: fonts.sans,
					fontWeight: 500,
					fontSize: 22,
					color: colors.inkSoft,
					opacity: easeOut(frame, 64, 22) * 0.9
				}}
			>
				Số liệu tính đến hết ngày {meta.cutoffLabel} · Nguồn: dữ liệu nhóm {meta.groupName} trên{' '}
				{meta.appName}
			</div>

			<div
				style={{
					position: 'absolute',
					bottom: 44,
					left: 0,
					right: 0,
					display: 'flex',
					justifyContent: 'center',
					alignItems: 'center',
					gap: 12,
					fontFamily: fonts.sans,
					fontWeight: 600,
					fontSize: 19,
					letterSpacing: '0.12em',
					textTransform: 'uppercase',
					color: colors.inkFaint,
					opacity: easeOut(frame, 70, 20)
				}}
			>
				<BrandMark size={30} variant="outline" radius={9} />
				{meta.appName} · Năm {meta.year} có gì? · Made with Remotion
			</div>
		</SceneFrame>
	);
};
