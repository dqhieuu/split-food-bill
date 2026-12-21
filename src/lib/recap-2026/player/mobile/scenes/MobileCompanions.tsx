import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Avatar } from '../../desktop/components/Avatar';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { easeOut, fadeUp, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MobilePaperBackground, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

export const MobileCompanions: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { topCompanions, totalCompanions, user, summary } = data;
	const maxShared = Math.max(1, topCompanions[0]?.sharedBills ?? 1);
	const footerIn = pop(frame, fps, 64, 16);

	return (
		<SceneFrame fadeIn={fadeIn}>
			<MobilePaperBackground />
			<MobileChrome data={data} tone="light" chapter="05" />

			<div style={{ position: 'absolute', left: MOBILE_PADDING, right: MOBILE_PADDING, top: 186 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 29,
						letterSpacing: '0.2em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 2, 16)
					}}
				>
					Bạn đồng bàn
				</div>
				<div
					style={{
						marginTop: 10,
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: 84,
						lineHeight: 1.18,
						letterSpacing: '-0.02em',
						color: colors.ink,
						...fadeUp(frame, 8, 24)
					}}
				>
					Ăn cùng ai nhiều nhất?
				</div>
				<div
					style={{
						marginTop: 16,
						fontFamily: fonts.sans,
						fontWeight: 500,
						fontSize: 36,
						color: colors.inkSoft,
						...fadeUp(frame, 16, 18)
					}}
				>
					{totalCompanions} người bạn đã chia bill cùng trong năm {data.meta.year}
				</div>
			</div>

			<div style={{ position: 'absolute', left: MOBILE_PADDING, right: MOBILE_PADDING, top: 440 }}>
				{topCompanions.length ? (
					topCompanions.map((companion, index) => {
						const appear = pop(frame, fps, 20 + index * 14, 16);
						const bar = easeOut(frame, 30 + index * 14, 30);
						return (
							<div
								key={companion.id}
								style={{
									position: 'relative',
									display: 'flex',
									alignItems: 'center',
									gap: 24,
									padding: '26px 28px',
									marginBottom: 22,
									borderRadius: 34,
									backgroundColor: colors.card,
									border: `2px solid ${colors.line}`,
									boxShadow: '0 12px 32px rgba(32, 56, 42, 0.07)',
									opacity: Math.min(1, appear),
									transform: `translateX(${(1 - appear) * -36}px)`
								}}
							>
								<Avatar
									initials={companion.initials}
									color={companion.color}
									size={118}
									ring="rgba(49,94,71,0.10)"
									ringWidth={5}
									fontSize={44}
								/>
								<div style={{ flex: 1, minWidth: 0 }}>
									<div
										style={{
											display: 'flex',
											alignItems: 'baseline',
											justifyContent: 'space-between',
											gap: 14
										}}
									>
										<span
											style={{
												fontFamily: fonts.sans,
												fontWeight: 700,
												fontSize: 42,
												lineHeight: 1.25,
												color: colors.ink,
												whiteSpace: 'nowrap',
												overflow: 'hidden',
												textOverflow: 'ellipsis'
											}}
										>
											{companion.name}
										</span>
										<span
											style={{
												fontFamily: fonts.sans,
												fontWeight: 600,
												fontSize: 30,
												color: colors.inkSoft,
												whiteSpace: 'nowrap'
											}}
										>
											<strong style={{ color: colors.green, fontSize: 44, fontWeight: 800 }}>
												{companion.sharedBills}
											</strong>{' '}
											bữa
										</span>
									</div>
									<div
										style={{
											marginTop: 14,
											height: 10,
											borderRadius: 5,
											backgroundColor: 'rgba(41, 54, 44, 0.08)',
											overflow: 'hidden'
										}}
									>
										<div
											style={{
												width: `${(companion.sharedBills / maxShared) * 100 * bar}%`,
												height: '100%',
												borderRadius: 5,
												backgroundColor: companion.color
											}}
										/>
									</div>
								</div>
							</div>
						);
					})
				) : (
					<div
						style={{
							padding: '48px 40px',
							borderRadius: 34,
							backgroundColor: colors.card,
							border: `2px solid ${colors.line}`,
							fontFamily: fonts.display,
							fontSize: 46,
							color: colors.inkSoft
						}}
					>
						Năm nay bạn chưa chia bill cùng ai.
					</div>
				)}
			</div>

			{topCompanions.length ? (
				<div
					style={{
						position: 'absolute',
						left: MOBILE_PADDING,
						right: MOBILE_PADDING,
						top: 1118,
						height: 430,
						borderRadius: 42,
						background: `linear-gradient(155deg, #2c5843 0%, ${colors.greenDeep} 55%, #173427 100%)`,
						boxShadow: '0 30px 70px rgba(26, 55, 40, 0.3)',
						padding: '42px 46px',
						display: 'flex',
						flexDirection: 'column',
						justifyContent: 'space-between',
						overflow: 'hidden',
						opacity: Math.min(1, footerIn),
						transform: `translateY(${(1 - footerIn) * 40}px)`
					}}
				>
					<div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
						<Avatar
							initials={user.initials}
							color={user.color}
							size={92}
							ring={colors.paper}
							ringWidth={5}
							fontSize={36}
						/>
						{topCompanions.map((companion, index) => (
							<div key={companion.id} style={{ marginLeft: index === 0 ? -18 : -24 }}>
								<Avatar
									initials={companion.initials}
									color={companion.color}
									size={92}
									ring={colors.greenDeep}
									ringWidth={5}
									fontSize={34}
								/>
							</div>
						))}
						<div
							style={{
								marginLeft: 22,
								fontFamily: fonts.sans,
								fontSize: 30,
								fontWeight: 500,
								color: 'rgba(247, 239, 224, 0.66)'
							}}
						>
							+{Math.max(0, totalCompanions - topCompanions.length)} người khác
						</div>
					</div>
					<div>
						<div
							style={{
								fontFamily: fonts.display,
								fontWeight: 600,
								fontSize: 58,
								lineHeight: 1.16,
								color: colors.cream
							}}
						>
							{topCompanions[0].name} là người đồng hành
						</div>
						<div
							style={{
								fontFamily: fonts.display,
								fontWeight: 600,
								fontSize: 58,
								lineHeight: 1.16,
								color: colors.goldBright
							}}
						>
							nhiều bữa nhất năm {data.meta.year}
						</div>
					</div>
					<div
						style={{
							fontFamily: fonts.sans,
							fontSize: 29,
							fontWeight: 500,
							color: 'rgba(247, 239, 224, 0.62)'
						}}
					>
						{summary.mealsJoined} bữa ăn · {totalCompanions} người bạn đồng bàn
					</div>
				</div>
			) : null}
		</SceneFrame>
	);
};
