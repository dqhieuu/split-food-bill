import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { ReceiptIcon, WalletIcon } from '../components/Icons';
import { PaperBackground } from '../components/PaperBackground';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { easeOut, fadeUp, formatVnd, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

export const Spending: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { summary, user } = data;
	const cardPop = pop(frame, fps, 10, 16);
	const hasOrganized = summary.organizedBills > 0;

	return (
		<SceneFrame fadeIn={fadeIn}>
			<PaperBackground warm accent="green" />
			<SceneChrome data={data} tone="light" chapter="02" />

			{/* Left: your share */}
			<div style={{ position: 'absolute', left: 114, top: 200, width: 900 }}>
				<div
					style={{
						display: 'flex',
						alignItems: 'center',
						gap: 12,
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 23,
						letterSpacing: '0.22em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 4, 18)
					}}
				>
					<WalletIcon size={28} color={colors.gold} strokeWidth={1.9} />
					Tiền phần của bạn
				</div>

				<div
					style={{
						marginTop: 34,
						fontFamily: fonts.display,
						fontWeight: 800,
						fontSize: 122,
						lineHeight: 1.02,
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
					<span style={{ fontSize: 82, fontWeight: 700, marginLeft: 14, color: colors.ink }}>₫</span>
				</div>

				<p
					style={{
						margin: '30px 0 0',
						fontFamily: fonts.sans,
						fontSize: 35,
						fontWeight: 500,
						lineHeight: 1.35,
						color: colors.inkSoft,
						maxWidth: 780,
						...fadeUp(frame, 34, 20)
					}}
				>
					chia đều qua{' '}
					<strong style={{ color: colors.ink, fontWeight: 700 }}>{summary.mealsJoined} bữa ăn</strong> cùng{' '}
					{data.meta.groupName}
				</p>

				<div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 38, ...fadeUp(frame, 48, 18) }}>
					<div
						style={{
							padding: '14px 26px',
							borderRadius: 999,
							backgroundColor: colors.greenSoft,
							fontFamily: fonts.sans,
							fontSize: 27,
							fontWeight: 600,
							color: colors.green
						}}
					>
						≈ {formatVnd(summary.averagePerMeal)} / bữa
					</div>
					{summary.shareRank === 1 ? (
						<div
							style={{
								padding: '14px 26px',
								borderRadius: 999,
								backgroundColor: '#fbf3e0',
								border: '1px solid rgba(184,138,62,0.32)',
								fontFamily: fonts.sans,
								fontSize: 27,
								fontWeight: 700,
								color: '#7d5a20'
							}}
						>
							#1 chi tiêu trong hội
						</div>
					) : (
						<div
							style={{
								padding: '14px 26px',
								borderRadius: 999,
								backgroundColor: colors.greenSoft,
								fontFamily: fonts.sans,
								fontSize: 27,
								fontWeight: 600,
								color: colors.green
							}}
						>
							#{summary.shareRank} / {summary.shareRankTotal} chi tiêu
						</div>
					)}
				</div>

				<div
					style={{
						marginTop: 54,
						display: 'flex',
						alignItems: 'center',
						gap: 16,
						fontFamily: fonts.sans,
						fontSize: 24,
						fontWeight: 500,
						color: colors.inkSoft,
						...fadeUp(frame, 62, 16)
					}}
				>
					<span
						style={{
							width: 42,
							height: 42,
							borderRadius: '50%',
							backgroundColor: colors.green,
							color: '#fff',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							fontWeight: 700,
							fontSize: 20
						}}
					>
						{user.initials}
					</span>
					<span>
						{user.name} · {user.role}
					</span>
				</div>
			</div>

			{/* Right: organized bills card */}
			<div
				style={{
					position: 'absolute',
					left: 1080,
					top: 184,
					width: 730,
					height: 712,
					borderRadius: 44,
					background: `linear-gradient(155deg, #2c5843 0%, ${colors.greenDeep} 55%, #173427 100%)`,
					boxShadow: '0 34px 80px rgba(26, 55, 40, 0.34)',
					padding: '50px 54px 44px',
					overflow: 'hidden',
					opacity: Math.min(1, cardPop),
					transform: `translateY(${(1 - cardPop) * 46}px) scale(${0.94 + cardPop * 0.06})`
				}}
			>
				{/* decorative rings */}
				<div
					style={{
						position: 'absolute',
						right: -130,
						top: -150,
						width: 420,
						height: 420,
						borderRadius: '50%',
						border: '2px solid rgba(233, 196, 106, 0.16)'
					}}
				/>
				<div
					style={{
						position: 'absolute',
						right: -60,
						top: -80,
						width: 280,
						height: 280,
						borderRadius: '50%',
						background: 'radial-gradient(circle, rgba(233,196,106,0.16), transparent 68%)'
					}}
				/>

				<div style={{ display: 'flex', alignItems: 'center', gap: 16, position: 'relative' }}>
					<div
						style={{
							width: 58,
							height: 58,
							borderRadius: 18,
							backgroundColor: 'rgba(233, 196, 106, 0.16)',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center'
						}}
					>
						<ReceiptIcon size={32} color={colors.goldBright} strokeWidth={1.9} />
					</div>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 700,
							fontSize: 22,
							letterSpacing: '0.2em',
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
								marginTop: 30,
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
									fontSize: 198,
									lineHeight: 0.88,
									letterSpacing: '-0.04em',
									color: colors.cream
								}}
							/>
							<span
								style={{
									fontFamily: fonts.display,
									fontWeight: 500,
									fontSize: 46,
									color: 'rgba(247, 239, 224, 0.82)',
									paddingBottom: 22
								}}
							>
								hóa đơn
							</span>
						</div>

						<div
							style={{ height: 1.5, backgroundColor: 'rgba(247, 239, 224, 0.16)', margin: '26px 0 24px' }}
						/>

						<div
							style={{
								fontFamily: fonts.sans,
								fontSize: 24,
								fontWeight: 500,
								lineHeight: 1.35,
								color: 'rgba(247, 239, 224, 0.62)',
								letterSpacing: '0.01em'
							}}
						>
							Tổng giá trị bạn ứng trước cho cả hội
						</div>
						<div
							style={{
								marginTop: 10,
								fontFamily: fonts.display,
								fontWeight: 700,
								fontSize: 68,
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
								marginTop: 24,
								display: 'flex',
								alignItems: 'center',
								gap: 12,
								fontFamily: fonts.sans,
								fontSize: 23,
								lineHeight: 1.35,
								fontWeight: 500,
								color: 'rgba(247, 239, 224, 0.7)',
								...fadeUp(frame, 74, 14)
							}}
						>
							<span
								style={{
									width: 8,
									height: 8,
									borderRadius: '50%',
									backgroundColor: colors.goldBright,
									opacity: 0.85
								}}
							/>
							{summary.organizedBills} / {summary.groupBills} hóa đơn của hội năm {data.meta.year} mang tên
							bạn
						</div>
					</>
				) : (
					<div
						style={{
							marginTop: 80,
							fontFamily: fonts.display,
							fontSize: 54,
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
