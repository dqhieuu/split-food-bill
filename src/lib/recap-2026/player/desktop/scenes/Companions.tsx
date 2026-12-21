import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Avatar } from '../components/Avatar';
import { PaperBackground } from '../components/PaperBackground';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { easeOut, fadeUp, pop } from '../motion';

import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

const CENTER_X = 1392;
const CENTER_Y = 624;
const ORBIT_RADIUS = 250;
const ANGLES = [-90, 32, 148];

export const Companions: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { topCompanions, totalCompanions, user, summary } = data;
	const maxShared = Math.max(1, topCompanions[0]?.sharedBills ?? 1);
	const centerPop = pop(frame, fps, 10, 14);
	const orbitRotation = frame * 0.12;

	return (
		<SceneFrame fadeIn={fadeIn}>
			<PaperBackground accent="green" />
			<SceneChrome data={data} tone="light" chapter="05" />

			<div style={{ position: 'absolute', left: 114, top: 140 }}>
				<div
					style={{
						fontFamily: fonts.sans,
						fontWeight: 600,
						fontSize: 23,
						letterSpacing: '0.22em',
						textTransform: 'uppercase',
						color: colors.gold,
						...fadeUp(frame, 2, 16)
					}}
				>
					Bạn đồng bàn
				</div>
				<div
					style={{
						marginTop: 8,
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: 74,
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
						marginTop: 14,
						fontFamily: fonts.sans,
						fontWeight: 500,
						fontSize: 28,
						color: colors.inkSoft,
						...fadeUp(frame, 16, 18)
					}}
				>
					{totalCompanions} người bạn đã chia bill cùng trong năm {data.meta.year}
				</div>
			</div>

			{/* Left ranking */}
			<div style={{ position: 'absolute', left: 110, top: 452, width: 870 }}>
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
									padding: '22px 30px',
									marginBottom: 18,
									borderRadius: 28,
									backgroundColor: colors.card,
									border: `1px solid ${colors.line}`,
									boxShadow: '0 12px 32px rgba(32, 56, 42, 0.07)',
									opacity: Math.min(1, appear),
									transform: `translateX(${(1 - appear) * -36}px)`
								}}
							>
								<Avatar
									initials={companion.initials}
									color={companion.color}
									size={86}
									ring="rgba(49,94,71,0.10)"
									ringWidth={4}
								/>
								<div style={{ flex: 1, minWidth: 0 }}>
									<div
										style={{
											display: 'flex',
											alignItems: 'baseline',
											justifyContent: 'space-between',
											gap: 18
										}}
									>
										<span
											style={{
												fontFamily: fonts.sans,
												fontWeight: 700,
												fontSize: 36,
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
												fontSize: 25,
												color: colors.inkSoft,
												whiteSpace: 'nowrap'
											}}
										>
											<strong style={{ color: colors.green, fontSize: 34, fontWeight: 800 }}>
												{companion.sharedBills}
											</strong>{' '}
											bữa chung
										</span>
									</div>
									<div
										style={{
											marginTop: 12,
											height: 7,
											borderRadius: 4,
											backgroundColor: 'rgba(41, 54, 44, 0.08)',
											overflow: 'hidden'
										}}
									>
										<div
											style={{
												width: `${(companion.sharedBills / maxShared) * 100 * bar}%`,
												height: '100%',
												borderRadius: 4,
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
							borderRadius: 28,
							backgroundColor: colors.card,
							border: `1px solid ${colors.line}`,
							fontFamily: fonts.display,
							fontSize: 36,
							color: colors.inkSoft
						}}
					>
						Năm nay bạn chưa chia bill cùng ai.
					</div>
				)}
				{topCompanions.length ? (
					<div
						style={{
							marginTop: 10,
							fontFamily: fonts.sans,
							fontSize: 23,
							fontWeight: 500,
							color: colors.inkSoft,
							opacity: easeOut(frame, 70, 20)
						}}
					>
						… và {Math.max(0, totalCompanions - topCompanions.length)} người bạn khác cùng ngồi bàn trong năm
					</div>
				) : null}
			</div>

			{/* Right orbit */}
			<svg
				width={1920}
				height={1080}
				viewBox="0 0 1920 1080"
				style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
			>
				<circle
					cx={CENTER_X}
					cy={CENTER_Y}
					r={ORBIT_RADIUS}
					fill="none"
					stroke="rgba(49, 94, 71, 0.16)"
					strokeWidth={2}
					strokeDasharray="7 12"
					transform={`rotate(${orbitRotation} ${CENTER_X} ${CENTER_Y})`}
					opacity={easeOut(frame, 8, 22)}
				/>
				<circle
					cx={CENTER_X}
					cy={CENTER_Y}
					r={ORBIT_RADIUS + 44}
					fill="none"
					stroke="rgba(184, 138, 62, 0.14)"
					strokeWidth={1.5}
					opacity={easeOut(frame, 8, 22)}
				/>
				{topCompanions.map((companion, index) => {
					const angle = (ANGLES[index % ANGLES.length] * Math.PI) / 180;
					const x = CENTER_X + Math.cos(angle) * ORBIT_RADIUS;
					const y = CENTER_Y + Math.sin(angle) * ORBIT_RADIUS;
					const draw = easeOut(frame, 20 + index * 10, 22);
					const length = Math.hypot(x - CENTER_X, y - CENTER_Y);
					return (
						<line
							key={companion.id}
							x1={CENTER_X}
							y1={CENTER_Y}
							x2={x}
							y2={y}
							stroke={companion.color}
							strokeWidth={3}
							strokeLinecap="round"
							strokeDasharray={length}
							strokeDashoffset={length * (1 - draw)}
							opacity={0.45}
						/>
					);
				})}
			</svg>

			{/* Center user bubble */}
			<div
				style={{
					position: 'absolute',
					left: CENTER_X,
					top: CENTER_Y,
					transform: `translate(-50%, -50%) scale(${centerPop})`,
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					gap: 12,
					opacity: Math.min(1, centerPop)
				}}
			>
				<Avatar
					initials={user.initials}
					color={user.color}
					size={144}
					ring={colors.paper}
					ringWidth={8}
					fontSize={54}
				/>
				<div
					style={{
						padding: '6px 20px',
						borderRadius: 999,
						backgroundColor: colors.green,
						color: colors.cream,
						fontFamily: fonts.sans,
						fontWeight: 700,
						fontSize: 26
					}}
				>
					{user.name}
				</div>
				<div
					style={{
						fontFamily: fonts.sans,
						fontSize: 20,
						fontWeight: 500,
						color: colors.inkSoft
					}}
				>
					{summary.mealsJoined} bữa ăn
				</div>
			</div>

			{/* Companion bubbles */}
			{topCompanions.map((companion, index) => {
				const angle = (ANGLES[index % ANGLES.length] * Math.PI) / 180;
				const x = CENTER_X + Math.cos(angle) * ORBIT_RADIUS;
				const y = CENTER_Y + Math.sin(angle) * ORBIT_RADIUS;
				const appear = pop(frame, fps, 28 + index * 10, 13);
				const labelBelow = y >= CENTER_Y;
				return (
					<div
						key={companion.id}
						style={{
							position: 'absolute',
							left: x,
							top: y,
							transform: `translate(-50%, -50%) scale(${appear})`,
							opacity: Math.min(1, appear),
							display: 'flex',
							flexDirection: labelBelow ? 'column' : 'column-reverse',
							alignItems: 'center',
							gap: 10
						}}
					>
						<Avatar
							initials={companion.initials}
							color={companion.color}
							size={106}
							ring={colors.paper}
							ringWidth={7}
							fontSize={40}
						/>
						<div
							style={{
								padding: '8px 18px',
								borderRadius: 18,
								backgroundColor: colors.card,
								border: `1px solid ${colors.line}`,
								boxShadow: '0 8px 20px rgba(32, 56, 42, 0.08)',
								textAlign: 'center',
								maxWidth: 240
							}}
						>
							<div
								style={{
									fontFamily: fonts.sans,
									fontWeight: 700,
									fontSize: 24,
									lineHeight: 1.25,
									color: colors.ink,
									whiteSpace: 'nowrap',
									overflow: 'hidden',
									textOverflow: 'ellipsis',
									maxWidth: 204
								}}
							>
								{companion.name}
							</div>
							<div
								style={{
									fontFamily: fonts.sans,
									fontWeight: 600,
									fontSize: 20,
									color: colors.inkSoft,
									marginTop: 1
								}}
							>
								{companion.sharedBills} bữa chung
							</div>
						</div>
					</div>
				);
			})}
		</SceneFrame>
	);
};
