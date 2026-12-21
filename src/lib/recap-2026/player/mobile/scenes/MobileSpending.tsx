import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../../desktop/components/AnimatedNumber';
import { ReceiptIcon, WalletIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { fadeUp, formatVnd, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MobilePaperBackground, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

export const MobileSpending: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { summary, user, meta } = data;
	const cardPop = pop(frame, fps, 10, 16);
	const hasOrganized = summary.organizedBills > 0;

	return (
		<SceneFrame fadeIn={fadeIn}>
			<MobilePaperBackground warm />
			<MobileChrome data={data} tone="light" chapter="02" />

			<div style={{ position: 'absolute', left: MOBILE_PADDING, right: MOBILE_PADDING, top: 190 }}>
				<div
					style={{
						display: 'flex',
						alignItems: 'center',
						gap: 14,
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 29,
						letterSpacing: '0.2em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 4, 18)
					}}
				>
					<WalletIcon size={34} color={colors.gold} strokeWidth={1.9} />
					Tiền phần của bạn
				</div>
				<div
					style={{
						marginTop: 28,
						fontFamily: fonts.display,
						fontWeight: 800,
						fontSize: 124,
						lineHeight: 1.04,
						letterSpacing: '-0.035em',
						color: colors.green,
						whiteSpace: 'nowrap',
						...fadeUp(frame, 12, 30, 26)
					}}
				>
					<AnimatedNumber
						value={summary.totalShare}
						start={20}
						duration={40}
						format={(value) => formatVnd(value).replace(' ₫', '')}
					/>
					<span style={{ fontSize: 86, fontWeight: 700, marginLeft: 12, color: colors.ink }}>₫</span>
				</div>
				<p
					style={{
						margin: '26px 0 0',
						fontFamily: fonts.sans,
						fontSize: 42,
						fontWeight: 500,
						lineHeight: 1.32,
						color: colors.inkSoft,
						...fadeUp(frame, 32, 20)
					}}
				>
					chia đều qua{' '}
					<strong style={{ color: colors.ink, fontWeight: 700 }}>{summary.mealsJoined} bữa ăn</strong> cùng{' '}
					{meta.groupName}
				</p>
				<div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 30, ...fadeUp(frame, 44, 18) }}>
					<div style={pill}>≈ {formatVnd(summary.averagePerMeal)} / bữa</div>
					{summary.shareRank === 1 ? (
						<div
							style={{
								...pill,
								backgroundColor: '#fbf3e0',
								border: '2px solid rgba(184,138,62,0.32)',
								color: '#7d5a20',
								fontWeight: 700
							}}
						>
							#1 chi tiêu trong hội
						</div>
					) : (
						<div style={pill}>
							#{summary.shareRank} / {summary.shareRankTotal} chi tiêu
						</div>
					)}
				</div>
				<div
					style={{
						marginTop: 36,
						display: 'flex',
						alignItems: 'center',
						gap: 16,
						fontFamily: fonts.sans,
						fontSize: 31,
						fontWeight: 500,
						color: colors.inkSoft,
						...fadeUp(frame, 54, 16)
					}}
				>
					<span
						style={{
							width: 54,
							height: 54,
							borderRadius: '50%',
							backgroundColor: colors.green,
							color: '#fff',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							fontWeight: 700,
							fontSize: 25
						}}
					>
						{user.initials}
					</span>
					<span>
						{user.name} · {user.role}
					</span>
				</div>
			</div>

			{/* Organized bills card */}
			<div
				style={{
					position: 'absolute',
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					top: 850,
					height: 700,
					borderRadius: 46,
					background: `linear-gradient(155deg, #2c5843 0%, ${colors.greenDeep} 55%, #173427 100%)`,
					boxShadow: '0 34px 80px rgba(26, 55, 40, 0.34)',
					padding: '46px 48px 40px',
					overflow: 'hidden',
					opacity: Math.min(1, cardPop),
					transform: `translateY(${(1 - cardPop) * 46}px) scale(${0.94 + cardPop * 0.06})`
				}}
			>
				<div
					style={{
						position: 'absolute',
						right: -120,
						top: -140,
						width: 420,
						height: 420,
						borderRadius: '50%',
						border: '2px solid rgba(233, 196, 106, 0.16)'
					}}
				/>
				<div style={{ display: 'flex', alignItems: 'center', gap: 18, position: 'relative' }}>
					<div
						style={{
							width: 66,
							height: 66,
							borderRadius: 20,
							backgroundColor: 'rgba(233, 196, 106, 0.16)',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center'
						}}
					>
						<ReceiptIcon size={38} color={colors.goldBright} strokeWidth={1.9} />
					</div>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 700,
							fontSize: 29,
							letterSpacing: '0.16em',
							textTransform: 'uppercase',
							color: colors.goldBright
						}}
					>
						Bạn đứng ra trả tiền
					</span>
				</div>

				{hasOrganized ? (
					<>
						<div
							style={{
								display: 'flex',
								alignItems: 'baseline',
								gap: 20,
								marginTop: 22,
								position: 'relative'
							}}
						>
							<AnimatedNumber
								value={summary.organizedBills}
								start={28}
								duration={32}
								format={(value) => String(value)}
								style={{
									fontFamily: fonts.display,
									fontWeight: 800,
									fontSize: 230,
									lineHeight: 0.86,
									letterSpacing: '-0.04em',
									color: colors.cream
								}}
							/>
							<span
								style={{
									fontFamily: fonts.display,
									fontWeight: 500,
									fontSize: 58,
									color: 'rgba(247, 239, 224, 0.82)',
									paddingBottom: 26
								}}
							>
								hóa đơn
							</span>
						</div>
						<div style={{ height: 2, backgroundColor: 'rgba(247, 239, 224, 0.16)', margin: '20px 0 20px' }} />
						<div
							style={{
								fontFamily: fonts.sans,
								fontSize: 30,
								fontWeight: 500,
								lineHeight: 1.35,
								color: 'rgba(247, 239, 224, 0.62)'
							}}
						>
							Tổng giá trị bạn ứng trước cho cả hội
						</div>
						<div
							style={{
								marginTop: 10,
								fontFamily: fonts.display,
								fontWeight: 700,
								fontSize: 86,
								lineHeight: 1.12,
								letterSpacing: '-0.02em',
								color: colors.goldBright,
								whiteSpace: 'nowrap'
							}}
						>
							<AnimatedNumber value={summary.organizedTotal} start={36} duration={38} format={formatVnd} />
						</div>
						<div
							style={{
								marginTop: 20,
								fontFamily: fonts.sans,
								fontSize: 29,
								lineHeight: 1.35,
								fontWeight: 500,
								color: 'rgba(247, 239, 224, 0.7)',
								...fadeUp(frame, 74, 14)
							}}
						>
							{summary.organizedBills} / {summary.groupBills} hóa đơn của hội năm {meta.year} mang tên bạn
						</div>
					</>
				) : (
					<div
						style={{
							marginTop: 80,
							fontFamily: fonts.display,
							fontSize: 62,
							color: colors.cream,
							lineHeight: 1.2
						}}
					>
						Năm nay bạn chưa đứng tên hóa đơn nào.
					</div>
				)}
			</div>
		</SceneFrame>
	);
};

const pill: React.CSSProperties = {
	padding: '16px 28px',
	borderRadius: 999,
	backgroundColor: colors.greenSoft,
	fontFamily: fonts.sans,
	fontSize: 33,
	fontWeight: 600,
	color: colors.green
};
