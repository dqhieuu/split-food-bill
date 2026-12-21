import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandMark, CrownIcon, ReceiptIcon, SparkleIcon, WalletIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { easeOut, fadeUp, formatNumber, formatVnd, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MobilePaperBackground, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

export const MobileEnd: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { meta, user, summary, payments, persona } = data;
	const markPop = pop(frame, fps, 4, 13);
	const rankText = `#${payments.rank} · ${payments.title}`;
	const rankSize = rankText.length <= 10 ? 58 : rankText.length <= 15 ? 46 : 36;

	const tiles = [
		{
			overline: 'Ăn uống',
			value: formatNumber(summary.mealsJoined),
			label: 'bữa ăn cùng hội',
			color: colors.green,
			size: 112,
			icon: <SparkleIcon size={34} color={colors.gold} strokeWidth={1.8} />
		},
		{
			overline: 'Chi tiêu',
			value: formatVnd(summary.totalShare),
			label: 'tiền phần của bạn',
			color: colors.green,
			size: 55,
			icon: <WalletIcon size={34} color={colors.gold} strokeWidth={1.8} />
		},
		{
			overline: 'Ứng trước',
			value: formatNumber(summary.organizedBills),
			label: 'hóa đơn đứng tên',
			color: colors.green,
			size: 112,
			icon: <ReceiptIcon size={34} color={colors.gold} strokeWidth={1.8} />
		},
		{
			overline: 'Hoàng gia',
			value: rankText,
			label: `vị thế cuối năm ${meta.year}`,
			color: '#8a6421',
			size: rankSize,
			icon: <CrownIcon size={34} color={colors.gold} strokeWidth={1.8} />
		}
	];

	return (
		<SceneFrame fadeIn={fadeIn}>
			<MobilePaperBackground warm />
			<MobileChrome data={data} tone="light" />

			<div
				style={{
					position: 'absolute',
					top: 178,
					left: '50%',
					transform: `translateX(-50%) scale(${markPop})`,
					opacity: Math.min(1, markPop)
				}}
			>
				<BrandMark size={104} variant="green" radius={30} />
			</div>

			<div
				style={{
					position: 'absolute',
					top: 320,
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					textAlign: 'center'
				}}
			>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 26,
						letterSpacing: '0.2em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 6, 14)
					}}
				>
					Cảm ơn bạn đã ăn cùng hội năm {meta.year}
				</div>
				<div
					style={{
						marginTop: 16,
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: 82,
						lineHeight: 1.2,
						letterSpacing: '-0.025em',
						color: colors.ink,
						...fadeUp(frame, 12, 26)
					}}
				>
					Hẹn gặp lại ở những bữa ăn năm {meta.year + 1}
				</div>
				<div
					style={{
						marginTop: 18,
						fontFamily: fonts.sans,
						fontWeight: 500,
						fontSize: 34,
						color: colors.inkSoft,
						...fadeUp(frame, 18, 16)
					}}
				>
					{user.name} · {meta.groupName} · {meta.cutoffLabel}
				</div>
			</div>

			<div
				style={{
					position: 'absolute',
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					top: 740,
					display: 'flex',
					flexWrap: 'wrap',
					gap: 22
				}}
			>
				{tiles.map((tile, index) => {
					const appear = pop(frame, fps, 24 + index * 8, 17);
					return (
						<div
							key={tile.overline}
							style={{
								width: (1080 - MOBILE_PADDING * 2 - 22) / 2,
								height: 292,
								borderRadius: 34,
								backgroundColor: colors.card,
								border: `2px solid ${colors.line}`,
								boxShadow: '0 16px 40px rgba(32, 56, 42, 0.08)',
								padding: '30px 32px 26px',
								display: 'flex',
								flexDirection: 'column',
								opacity: Math.min(1, appear),
								transform: `translateY(${(1 - appear) * 34}px)`
							}}
						>
							<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
								<span
									style={{
										fontFamily: fonts.sans,
										fontWeight: 600,
										fontSize: 25,
										letterSpacing: '0.16em',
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
									fontSize: 30,
									lineHeight: 1.3,
									color: colors.inkSoft
								}}
							>
								{tile.label}
							</div>
						</div>
					);
				})}
			</div>

			<div
				style={{
					position: 'absolute',
					top: 1396,
					left: 40,
					right: 40,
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
						padding: '16px 30px',
						borderRadius: 999,
						backgroundColor: colors.greenDeep,
						color: colors.cream,
						fontFamily: fonts.sans,
						fontWeight: 700,
						fontSize: 33,
						textAlign: 'center',
						boxShadow: '0 16px 36px rgba(31, 68, 51, 0.24)'
					}}
				>
					<CrownIcon size={34} color={colors.goldBright} strokeWidth={1.9} />
					{persona.title} {meta.year}
					<span style={{ opacity: 0.5, fontWeight: 500 }}>·</span>
					<span style={{ fontWeight: 500, opacity: 0.88 }}>{persona.subtitle}</span>
				</div>
			</div>

			<div
				style={{
					position: 'absolute',
					top: 1520,
					left: 70,
					right: 70,
					textAlign: 'center',
					fontFamily: fonts.sans,
					fontWeight: 500,
					fontSize: 28,
					lineHeight: 1.42,
					color: colors.inkSoft,
					opacity: easeOut(frame, 64, 22) * 0.9
				}}
			>
				Số liệu tính đến hết ngày {meta.cutoffLabel}
				<br />
				Nguồn: dữ liệu nhóm {meta.groupName} trên {meta.appName}
			</div>

			<div
				style={{
					position: 'absolute',
					bottom: 86,
					left: 0,
					right: 0,
					display: 'flex',
					justifyContent: 'center',
					alignItems: 'center',
					gap: 12,
					fontFamily: fonts.sans,
					fontWeight: 600,
					fontSize: 23,
					letterSpacing: '0.1em',
					textTransform: 'uppercase',
					color: colors.inkFaint,
					opacity: easeOut(frame, 70, 20)
				}}
			>
				<BrandMark size={36} variant="outline" radius={10} />
				{meta.appName} · Năm {meta.year} có gì? · Made with Remotion
			</div>
		</SceneFrame>
	);
};
