import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { Avatar } from '../components/Avatar';
import { CrownIcon, ReceiptIcon } from '../components/Icons';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { clamp, easeOut, fadeUp, formatVnd, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

const CARD_WIDTH = 332;
const CARD_GAP = 22;
const CARD_HEIGHTS: Record<number, number> = { 1: 442, 2: 406, 3: 358 };

export const Royal: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { payments, meta, user } = data;
	const hasPodium = payments.podium.length > 0;
	const rankOne = payments.podium.find((entry) => entry.rank === 1);
	const displayOrder = [
		payments.podium.find((entry) => entry.rank === 2),
		rankOne,
		payments.podium.find((entry) => entry.rank === 3)
	].filter(Boolean) as typeof payments.podium;

	const titleSize = payments.title.length <= 8 ? 122 : payments.title.length <= 12 ? 96 : 74;
	const titleIn = interpolate(frame, [6, 34], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
	const netLabel =
		payments.netBalance > 0
			? 'Hội đang nợ bạn'
			: payments.netBalance < 0
				? 'Bạn đang nợ hội'
				: 'Sòng phẳng, không nợ ai';
	const netAbs = Math.abs(payments.netBalance);
	const rightIn = pop(frame, fps, 20, 18);

	return (
		<SceneFrame fadeIn={fadeIn} background={colors.royal}>
			<AbsoluteFill
				style={{
					background:
						'radial-gradient(980px 560px at 50% -8%, rgba(233, 196, 106, 0.20), transparent 64%), radial-gradient(760px 540px at 102% 104%, rgba(122, 42, 58, 0.42), transparent 62%), linear-gradient(180deg, #2b161e 0%, #241318 52%, #1a0d12 100%)'
				}}
			/>
			{/* ornamental arches */}
			<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', inset: 0 }}>
				<path
					d="M 230 1080 L 230 470 Q 230 96 960 96 Q 1690 96 1690 470 L 1690 1080"
					fill="none"
					stroke="rgba(233, 196, 106, 0.14)"
					strokeWidth={2}
				/>
				<path
					d="M 282 1080 L 282 486 Q 282 148 960 148 Q 1638 148 1638 486 L 1638 1080"
					fill="none"
					stroke="rgba(233, 196, 106, 0.08)"
					strokeWidth={1.5}
					strokeDasharray="8 12"
				/>
				{[0, 1, 2, 3, 4, 5, 6, 7].map((index) => {
					const x = 176 + index * 224;
					const twinkle = 0.25 + 0.35 * Math.abs(Math.sin(frame / 26 + index * 1.7));
					return (
						<circle
							key={index}
							cx={x}
							cy={86 + (index % 3) * 26}
							r={index % 2 === 0 ? 4 : 2.5}
							fill={colors.goldBright}
							opacity={twinkle}
						/>
					);
				})}
			</svg>
			<SceneChrome data={data} tone="dark" chapter="07" />

			{/* Centered title */}
			<div
				style={{
					position: 'absolute',
					top: 128,
					left: 0,
					right: 0,
					textAlign: 'center'
				}}
			>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 22,
						letterSpacing: '0.24em',
						textTransform: 'uppercase',
						color: colors.goldBright,
						...fadeUp(frame, 2, 14)
					}}
				>
					Vị thế cuối năm · {meta.cutoffLabel}
				</div>
				<div
					style={{
						marginTop: 4,
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						gap: 26,
						opacity: titleIn,
						transform: `scale(${0.9 + titleIn * 0.1}) translateY(${(1 - titleIn) * 18}px)`
					}}
				>
					<CrownIcon size={82} color={colors.goldBright} strokeWidth={1.6} />
					<span
						style={{
							fontFamily: fonts.display,
							fontWeight: 900,
							fontSize: titleSize,
							lineHeight: 1.25,
							letterSpacing: '-0.025em',
							background: 'linear-gradient(180deg, #fff4d6 0%, #e9c46a 52%, #c2913f 100%)',
							WebkitBackgroundClip: 'text',
							backgroundClip: 'text',
							color: 'transparent'
						}}
					>
						{payments.title}
					</span>
				</div>
				<div
					style={{
						marginTop: 16,
						fontFamily: fonts.sans,
						fontSize: 27,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.64)',
						...fadeUp(frame, 16, 16)
					}}
				>
					#{payments.rank} / {payments.rankTotal} thành viên · {meta.groupName}
				</div>
			</div>

			{/* Podium */}
			<div style={{ position: 'absolute', left: 110, top: 454, width: 1040, height: 518 }}>
				{hasPodium ? (
					displayOrder.map((entry, index) => {
						const height = CARD_HEIGHTS[entry.rank] ?? 320;
						const order = { 2: 0, 1: 1, 3: 2 }[entry.rank] ?? index;
						const appear = pop(frame, fps, 20 + order * 7, 16);
						const isUser = entry.isUser;
						return (
							<div
								key={entry.id}
								style={{
									position: 'absolute',
									bottom: 0,
									left: index * (CARD_WIDTH + CARD_GAP),
									width: CARD_WIDTH,
									height,
									borderRadius: 28,
									background: isUser
										? 'linear-gradient(180deg, rgba(233, 196, 106, 0.20), rgba(233, 196, 106, 0.055))'
										: 'rgba(255, 255, 255, 0.05)',
									border: isUser
										? `2.5px solid ${colors.goldBright}`
										: '1.5px solid rgba(233, 196, 106, 0.24)',
									boxShadow: isUser
										? '0 0 44px rgba(233, 196, 106, 0.22), 0 22px 46px rgba(0, 0, 0, 0.32)'
										: '0 18px 40px rgba(0, 0, 0, 0.24)',
									padding: '24px 22px 22px',
									display: 'flex',
									flexDirection: 'column',
									alignItems: 'center',
									opacity: Math.min(1, appear),
									transform: `translateY(${(1 - appear) * 46}px)`
								}}
							>
								{isUser ? (
									<div
										style={{
											position: 'absolute',
											top: -19,
											padding: '7px 22px',
											borderRadius: 999,
											backgroundColor: colors.goldBright,
											color: '#2b1a10',
											fontFamily: fonts.sans,
											fontWeight: 800,
											fontSize: 20,
											letterSpacing: '0.14em'
										}}
									>
										BẠN
									</div>
								) : null}

								{entry.rank === 1 ? (
									<CrownIcon size={46} color={colors.goldBright} strokeWidth={1.8} />
								) : (
									<div
										style={{
											fontFamily: fonts.display,
											fontWeight: 700,
											fontSize: 40,
											lineHeight: 1.1,
											color: 'rgba(233, 196, 106, 0.8)'
										}}
									>
										#{entry.rank}
									</div>
								)}

								<div style={{ marginTop: 12 }}>
									<Avatar
										initials={entry.initials}
										color={entry.color}
										size={78}
										ring="rgba(247, 239, 224, 0.18)"
										ringWidth={5}
										fontSize={30}
									/>
								</div>
								<div
									style={{
										marginTop: 12,
										fontFamily: fonts.sans,
										fontWeight: 700,
										fontSize: entry.name.length > 13 ? 22 : 27,
										lineHeight: 1.25,
										color: colors.cream,
										maxWidth: '100%',
										whiteSpace: 'nowrap',
										overflow: 'hidden',
										textOverflow: 'ellipsis'
									}}
								>
									{entry.name}
								</div>
								<div
									style={{
										marginTop: 4,
										fontFamily: fonts.sans,
										fontWeight: 600,
										fontSize: 21,
										lineHeight: 1.3,
										color: colors.goldBright,
										letterSpacing: '0.02em'
									}}
								>
									{entry.title}
								</div>
								<div
									style={{
										marginTop: 12,
										fontFamily: fonts.display,
										fontWeight: 700,
										fontSize: entry.rank === 3 ? 32 : 36,
										lineHeight: 1.15,
										letterSpacing: '-0.01em',
										color: colors.cream,
										whiteSpace: 'nowrap'
									}}
								>
									{formatVnd(Math.abs(entry.credit))}
								</div>
								<div
									style={{
										marginTop: 7,
										fontFamily: fonts.sans,
										fontSize: 19,
										lineHeight: 1.25,
										fontWeight: 500,
										color: 'rgba(247, 239, 224, 0.52)'
									}}
								>
									{entry.credit > 0 ? 'hội còn nợ' : entry.credit < 0 ? 'còn nợ hội' : 'sòng phẳng'}
								</div>
							</div>
						);
					})
				) : (
					<div
						style={{
							...fadeUp(frame, 20, 20),
							fontFamily: fonts.display,
							fontSize: 40,
							color: colors.cream
						}}
					>
						Chưa có bảng xếp hạng cho năm nay.
					</div>
				)}
			</div>

			{/* Right payments card */}
			<div
				style={{
					position: 'absolute',
					left: 1180,
					top: 454,
					width: 630,
					height: 518,
					borderRadius: 34,
					backgroundColor: 'rgba(255, 255, 255, 0.055)',
					border: '1.5px solid rgba(233, 196, 106, 0.24)',
					boxShadow: '0 22px 50px rgba(0, 0, 0, 0.26)',
					padding: '38px 42px 32px',
					opacity: Math.min(1, rightIn),
					transform: `translateY(${(1 - rightIn) * 40}px)`
				}}
			>
				<div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
					<div
						style={{
							width: 52,
							height: 52,
							borderRadius: 16,
							backgroundColor: 'rgba(233, 196, 106, 0.15)',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center'
						}}
					>
						<ReceiptIcon size={28} color={colors.goldBright} strokeWidth={1.8} />
					</div>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 700,
							fontSize: 21,
							letterSpacing: '0.2em',
							textTransform: 'uppercase',
							color: colors.goldBright
						}}
					>
						Sổ công nợ của bạn
					</span>
				</div>

				<div
					style={{
						marginTop: 26,
						fontFamily: fonts.sans,
						fontSize: 25,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.64)'
					}}
				>
					{netLabel}
				</div>
				<div
					style={{
						marginTop: 4,
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: 64,
						lineHeight: 1.05,
						letterSpacing: '-0.02em',
						color: colors.goldBright,
						whiteSpace: 'nowrap'
					}}
				>
					<AnimatedNumber value={netAbs} start={28} duration={34} format={formatVnd} />
				</div>

				<div
					style={{
						margin: '24px 0 22px',
						borderTop: '1.5px dashed rgba(233, 196, 106, 0.26)'
					}}
				/>

				<div
					style={{
						fontFamily: fonts.sans,
						fontSize: 23,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.62)'
					}}
				>
					Đã chuyển khoản QR trong năm
				</div>
				<div
					style={{
						marginTop: 6,
						fontFamily: fonts.sans,
						fontWeight: 700,
						fontSize: 31,
						color: colors.cream,
						whiteSpace: 'nowrap'
					}}
				>
					{payments.count > 0
						? `${payments.count} lần · ${formatVnd(payments.total)}`
						: 'Chưa có giao dịch QR nào'}
				</div>

				<div
					style={{
						position: 'absolute',
						left: 42,
						bottom: 28,
						fontFamily: fonts.sans,
						fontSize: 20,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.42)'
					}}
				>
					{user.name} · tính trên toàn bộ sổ nợ đến hết {meta.cutoffLabel}
				</div>
			</div>
		</SceneFrame>
	);
};
