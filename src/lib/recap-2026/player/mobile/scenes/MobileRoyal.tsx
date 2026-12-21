import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedNumber } from '../../desktop/components/AnimatedNumber';
import { Avatar } from '../../desktop/components/Avatar';
import { CrownIcon, ReceiptIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { clamp, fadeUp, formatVnd, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

export const MobileRoyal: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { payments, meta, user } = data;
	const titleSize = payments.title.length <= 8 ? 168 : payments.title.length <= 12 ? 124 : 92;
	const titleIn = interpolate(frame, [6, 34], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
	const cardIn = pop(frame, fps, 16, 17);
	const netLabel =
		payments.netBalance > 0
			? 'Hội đang nợ bạn'
			: payments.netBalance < 0
				? 'Bạn đang nợ hội'
				: 'Sòng phẳng, không nợ ai';
	const netAbs = Math.abs(payments.netBalance);
	const podium = payments.podium;

	return (
		<SceneFrame fadeIn={fadeIn} background={colors.royal}>
			<AbsoluteFill
				style={{
					background:
						'radial-gradient(820px 520px at 50% -6%, rgba(233, 196, 106, 0.20), transparent 64%), radial-gradient(700px 540px at 102% 104%, rgba(122, 42, 58, 0.42), transparent 62%), linear-gradient(180deg, #2b161e 0%, #241318 52%, #1a0d12 100%)'
				}}
			/>
			<svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0 }}>
				<path
					d="M 86 1920 L 86 760 Q 86 210 540 210 Q 994 210 994 760 L 994 1920"
					fill="none"
					stroke="rgba(233, 196, 106, 0.14)"
					strokeWidth={2.5}
				/>
				<path
					d="M 126 1920 L 126 780 Q 126 260 540 260 Q 954 260 954 780 L 954 1920"
					fill="none"
					stroke="rgba(233, 196, 106, 0.08)"
					strokeWidth={2}
					strokeDasharray="9 13"
				/>
				{[0, 1, 2, 3, 4, 5].map((index) => (
					<circle
						key={index}
						cx={120 + index * 168}
						cy={170 + (index % 2) * 46}
						r={index % 2 === 0 ? 4 : 3}
						fill={colors.goldBright}
						opacity={0.25 + 0.35 * Math.abs(Math.sin(frame / 26 + index * 1.7))}
					/>
				))}
			</svg>
			<MobileChrome data={data} tone="dark" chapter="07" />

			<div style={{ position: 'absolute', top: 166, left: 0, right: 0, textAlign: 'center' }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 28,
						letterSpacing: '0.2em',
						textTransform: 'uppercase',
						color: colors.goldBright,
						...fadeUp(frame, 2, 14)
					}}
				>
					Vị thế cuối năm · {meta.cutoffLabel}
				</div>
				<div
					style={{
						marginTop: 8,
						display: 'flex',
						alignItems: 'center',
						justifyContent: 'center',
						gap: 22,
						opacity: titleIn,
						transform: `scale(${0.9 + titleIn * 0.1}) translateY(${(1 - titleIn) * 18}px)`
					}}
				>
					<CrownIcon size={104} color={colors.goldBright} strokeWidth={1.6} />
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
						marginTop: 18,
						fontFamily: fonts.sans,
						fontSize: 35,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.64)',
						...fadeUp(frame, 16, 16)
					}}
				>
					#{payments.rank} / {payments.rankTotal} thành viên · {meta.groupName}
				</div>
			</div>

			{/* Personal ledger card */}
			<div
				style={{
					position: 'absolute',
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					top: 530,
					height: 530,
					borderRadius: 40,
					background: 'linear-gradient(180deg, rgba(233, 196, 106, 0.20), rgba(233, 196, 106, 0.055))',
					border: `3px solid ${colors.goldBright}`,
					boxShadow: '0 0 50px rgba(233, 196, 106, 0.2), 0 22px 50px rgba(0, 0, 0, 0.3)',
					padding: '36px 44px',
					opacity: Math.min(1, cardIn),
					transform: `translateY(${(1 - cardIn) * 44}px)`
				}}
			>
				<div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
					<div
						style={{
							width: 60,
							height: 60,
							borderRadius: 18,
							backgroundColor: 'rgba(233, 196, 106, 0.16)',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center'
						}}
					>
						<ReceiptIcon size={34} color={colors.goldBright} strokeWidth={1.8} />
					</div>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 700,
							fontSize: 27,
							letterSpacing: '0.17em',
							textTransform: 'uppercase',
							color: colors.goldBright
						}}
					>
						Sổ công nợ của bạn
					</span>
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: 24, marginTop: 22 }}>
					<Avatar
						initials={user.initials}
						color={user.color}
						size={128}
						ring="rgba(247, 239, 224, 0.22)"
						ringWidth={6}
						fontSize={48}
					/>
					<div style={{ minWidth: 0 }}>
						<div
							style={{
								fontFamily: fonts.sans,
								fontWeight: 700,
								fontSize: 46,
								lineHeight: 1.25,
								color: colors.cream
							}}
						>
							{user.name}
						</div>
						<div
							style={{
								marginTop: 4,
								fontFamily: fonts.sans,
								fontWeight: 600,
								fontSize: 32,
								lineHeight: 1.3,
								color: colors.goldBright
							}}
						>
							{payments.title} · #{payments.rank}
						</div>
					</div>
				</div>
				<div style={{ margin: '22px 0 18px', borderTop: '2px dashed rgba(233, 196, 106, 0.26)' }} />
				<div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
					<div>
						<div
							style={{
								fontFamily: fonts.sans,
								fontSize: 31,
								lineHeight: 1.35,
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
								fontSize: 82,
								lineHeight: 1.12,
								color: colors.goldBright,
								whiteSpace: 'nowrap'
							}}
						>
							<AnimatedNumber value={netAbs} start={28} duration={34} format={formatVnd} />
						</div>
					</div>
				</div>
				<div
					style={{
						marginTop: 16,
						fontFamily: fonts.sans,
						fontSize: 30,
						lineHeight: 1.35,
						fontWeight: 500,
						color: 'rgba(247, 239, 224, 0.68)'
					}}
				>
					QR trong năm:{' '}
					<strong style={{ color: colors.cream, fontWeight: 700 }}>
						{payments.count > 0
							? `${payments.count} lần · ${formatVnd(payments.total)}`
							: 'chưa có giao dịch'}
					</strong>
				</div>
			</div>

			{/* Podium list */}
			<div style={{ position: 'absolute', left: MOBILE_PADDING, right: MOBILE_PADDING, top: 1094 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 26,
						letterSpacing: '0.18em',
						textTransform: 'uppercase',
						color: colors.goldBright,
						marginBottom: 16,
						...fadeUp(frame, 26, 16)
					}}
				>
					Bảng xếp hạng hoàng gia
				</div>
				{podium.map((entry, index) => {
					const appear = pop(frame, fps, 30 + index * 7, 16);
					return (
						<div
							key={entry.id}
							style={{
								display: 'flex',
								alignItems: 'center',
								gap: 20,
								height: 140,
								padding: '0 26px',
								marginBottom: 14,
								borderRadius: 30,
								background: entry.isUser
									? 'linear-gradient(180deg, rgba(233, 196, 106, 0.20), rgba(233, 196, 106, 0.06))'
									: 'rgba(255, 255, 255, 0.05)',
								border: entry.isUser
									? `2.5px solid ${colors.goldBright}`
									: '2px solid rgba(233, 196, 106, 0.22)',
								opacity: Math.min(1, appear),
								transform: `translateY(${(1 - appear) * 30}px)`
							}}
						>
							<div style={{ width: 64, textAlign: 'center', flexShrink: 0 }}>
								{entry.rank === 1 ? (
									<CrownIcon size={44} color={colors.goldBright} strokeWidth={1.8} />
								) : (
									<span
										style={{
											fontFamily: fonts.display,
											fontWeight: 700,
											fontSize: 44,
											color: 'rgba(233, 196, 106, 0.8)'
										}}
									>
										#{entry.rank}
									</span>
								)}
							</div>
							<Avatar
								initials={entry.initials}
								color={entry.color}
								size={82}
								ring="rgba(247, 239, 224, 0.18)"
								ringWidth={4}
								fontSize={30}
							/>
							<div style={{ flex: 1, minWidth: 0 }}>
								<div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
									<span
										style={{
											fontFamily: fonts.sans,
											fontWeight: 700,
											fontSize: 36,
											lineHeight: 1.25,
											color: colors.cream,
											whiteSpace: 'nowrap',
											overflow: 'hidden',
											textOverflow: 'ellipsis'
										}}
									>
										{entry.name}
									</span>
									{entry.isUser ? (
										<span
											style={{
												padding: '4px 12px',
												borderRadius: 999,
												backgroundColor: colors.goldBright,
												color: '#2b1a10',
												fontFamily: fonts.sans,
												fontWeight: 800,
												fontSize: 21,
												letterSpacing: '0.08em'
											}}
										>
											BẠN
										</span>
									) : null}
								</div>
								<div
									style={{
										marginTop: 2,
										fontFamily: fonts.sans,
										fontWeight: 600,
										fontSize: 28,
										lineHeight: 1.3,
										color: colors.goldBright
									}}
								>
									{entry.title}
								</div>
							</div>
							<div style={{ textAlign: 'right', flexShrink: 0 }}>
								<div
									style={{
										fontFamily: fonts.display,
										fontWeight: 700,
										fontSize: 40,
										lineHeight: 1.15,
										color: colors.cream,
										whiteSpace: 'nowrap'
									}}
								>
									{formatVnd(Math.abs(entry.credit))}
								</div>
								<div
									style={{
										fontFamily: fonts.sans,
										fontSize: 23,
										lineHeight: 1.25,
										fontWeight: 500,
										color: 'rgba(247, 239, 224, 0.52)'
									}}
								>
									{entry.credit > 0 ? 'hội còn nợ' : entry.credit < 0 ? 'còn nợ hội' : 'sòng phẳng'}
								</div>
							</div>
						</div>
					);
				})}
				<div
					style={{
						marginTop: 12,
						textAlign: 'center',
						fontFamily: fonts.sans,
						fontSize: 25,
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
