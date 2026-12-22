import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { MapPinIcon } from '../../desktop/components/Icons';
import { SceneFrame } from '../../desktop/components/SceneFrame';
import { easeOut, fadeUp, formatVnd, pop } from '../../desktop/motion';
import { colors, fonts } from '../../desktop/theme';
import { MobileChrome, MobilePaperBackground, MOBILE_PADDING } from '../MobileChrome';
import type { SceneProps } from '../../desktop/scenes/types';

function dishNameSize(name: string) {
	if (name.length <= 20) return 48;
	if (name.length <= 30) return 42;
	return 36;
}

export const MobileDishes: React.FC<SceneProps> = ({ data, fadeIn }) => {
	const frame = useCurrentFrame();
	const { fps } = useVideoConfig();
	const { topDishes, topPlaces, user, summary } = data;
	const maxCount = Math.max(1, topDishes[0]?.count ?? 1);
	const cardIn = pop(frame, fps, 20, 16);
	const topPlace = topPlaces[0];
	const otherPlaces = topPlaces.slice(1);
	const headline = `Món ruột của ${user.name}`;

	return (
		<SceneFrame fadeIn={fadeIn}>
			<MobilePaperBackground warm />
			<MobileChrome data={data} tone="light" chapter="04" />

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
					Món ruột & điểm quen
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
					{headline}
				</div>
				<div
					style={{
						marginTop: 16,
						fontFamily: fonts.sans,
						fontWeight: 500,
						fontSize: 35,
						color: colors.inkSoft,
						...fadeUp(frame, 16, 18)
					}}
				>
					Những món bạn gọi nhiều nhất qua {summary.mealsJoined} bữa ăn
				</div>
			</div>

			{/* Dish cards */}
			<div style={{ position: 'absolute', left: MOBILE_PADDING, right: MOBILE_PADDING, top: 425 }}>
				{topDishes.length ? (
					topDishes.map((dish, index) => {
						const appear = pop(frame, fps, 18 + index * 13, 17);
						const barGrow = easeOut(frame, 28 + index * 13, 30);
						return (
							<div
								key={dish.name}
								style={{
									position: 'relative',
									height: 200,
									marginBottom: 20,
									borderRadius: 34,
									backgroundColor: colors.card,
									border: `2px solid ${colors.line}`,
									boxShadow: '0 14px 36px rgba(32, 56, 42, 0.07)',
									display: 'flex',
									alignItems: 'center',
									padding: '0 32px',
									opacity: Math.min(1, appear),
									transform: `translateY(${(1 - appear) * 36}px)`
								}}
							>
								<div
									style={{
										width: 84,
										fontFamily: fonts.display,
										fontWeight: 700,
										fontSize: 54,
										color: index === 0 ? colors.gold : 'rgba(41, 54, 44, 0.28)',
										flexShrink: 0
									}}
								>
									0{index + 1}
								</div>
								<div style={{ flex: 1, minWidth: 0, paddingRight: 18 }}>
									<div
										style={{
											fontFamily: fonts.display,
											fontWeight: 600,
											fontSize: dishNameSize(dish.name),
											lineHeight: 1.2,
											paddingBottom: 4,
											color: colors.ink,
											whiteSpace: 'nowrap',
											overflow: 'hidden',
											textOverflow: 'ellipsis'
										}}
									>
										{dish.name}
									</div>
									<div
										style={{
											marginTop: 4,
											fontFamily: fonts.sans,
											fontSize: 29,
											fontWeight: 500,
											color: colors.inkSoft
										}}
									>
										{dish.count} lần · {formatVnd(dish.total)} tổng chi
									</div>
									<div
										style={{
											marginTop: 14,
											height: 8,
											borderRadius: 4,
											backgroundColor: 'rgba(41, 54, 44, 0.08)',
											overflow: 'hidden'
										}}
									>
										<div
											style={{
												width: `${(dish.count / maxCount) * 100 * barGrow}%`,
												height: '100%',
												borderRadius: 4,
												background:
													index === 0
														? `linear-gradient(90deg, ${colors.gold}, ${colors.goldBright})`
														: `linear-gradient(90deg, ${colors.green}, #5b8e6f)`
											}}
										/>
									</div>
								</div>
								<div style={{ textAlign: 'right', flexShrink: 0 }}>
									<div
										style={{
											fontFamily: fonts.display,
											fontWeight: 700,
											fontSize: 78,
											lineHeight: 1,
											color: index === 0 ? colors.gold : colors.green
										}}
									>
										{dish.count}
									</div>
									<div
										style={{
											fontFamily: fonts.sans,
											fontWeight: 600,
											fontSize: 24,
											lineHeight: 1.3,
											letterSpacing: '0.08em',
											textTransform: 'uppercase',
											color: colors.inkSoft,
											marginTop: 4
										}}
									>
										lần
									</div>
								</div>
							</div>
						);
					})
				) : (
					<div style={emptyCard}>Chưa đủ dữ liệu món ăn cho năm nay.</div>
				)}
			</div>

			{/* Places card */}
			<div
				style={{
					position: 'absolute',
					left: MOBILE_PADDING,
					right: MOBILE_PADDING,
					top: 1134,
					height: 590,
					borderRadius: 42,
					backgroundColor: '#f4ecdc',
					border: '2px solid #e7d9be',
					boxShadow: '0 20px 50px rgba(122, 92, 42, 0.10)',
					padding: '42px 46px',
					overflow: 'hidden',
					opacity: Math.min(1, cardIn),
					transform: `translateY(${(1 - cardIn) * 40}px) scale(${0.95 + cardIn * 0.05})`
				}}
			>
				<div style={{ position: 'absolute', right: -30, bottom: -36, opacity: 0.08 }}>
					<MapPinIcon size={280} color={colors.greenDeep} strokeWidth={1.3} />
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: 16, position: 'relative' }}>
					<div
						style={{
							width: 62,
							height: 62,
							borderRadius: 18,
							backgroundColor: '#ead9b4',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center'
						}}
					>
						<MapPinIcon size={34} color="#7d5a20" strokeWidth={2} />
					</div>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 700,
							fontSize: 28,
							letterSpacing: '0.16em',
							textTransform: 'uppercase',
							color: '#8a6421'
						}}
					>
						Điểm hẹn quen
					</span>
				</div>

				{topPlace ? (
					<>
						<div
							style={{
								display: 'flex',
								alignItems: 'flex-end',
								justifyContent: 'space-between',
								gap: 20,
								marginTop: 28,
								position: 'relative'
							}}
						>
							<div
								style={{
									fontFamily: fonts.display,
									fontWeight: 800,
									fontSize: topPlace.name.length <= 11 ? 96 : 64,
									lineHeight: 1.18,
									paddingBottom: 6,
									letterSpacing: '-0.02em',
									color: colors.ink,
									minWidth: 0,
									overflow: 'hidden',
									textOverflow: 'ellipsis',
									whiteSpace: 'nowrap'
								}}
							>
								{topPlace.name}
							</div>
						</div>
						<div
							style={{
								display: 'inline-flex',
								alignItems: 'baseline',
								gap: 10,
								marginTop: 16,
								padding: '12px 26px',
								borderRadius: 999,
								backgroundColor: colors.green,
								color: colors.cream,
								fontFamily: fonts.sans,
								fontWeight: 700,
								fontSize: 34,
								position: 'relative'
							}}
						>
							{topPlace.count} lần ghé
						</div>
						<div
							style={{
								marginTop: 28,
								borderTop: '2px dashed rgba(138, 100, 33, 0.28)',
								paddingTop: 18,
								position: 'relative'
							}}
						>
							{otherPlaces.length ? (
								otherPlaces.map((place) => (
									<div
										key={place.name}
										style={{
											display: 'flex',
											alignItems: 'center',
											justifyContent: 'space-between',
											gap: 16,
											padding: '10px 0'
										}}
									>
										<div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
											<span
												style={{
													width: 11,
													height: 11,
													borderRadius: '50%',
													backgroundColor: colors.gold,
													flexShrink: 0
												}}
											/>
											<span
												style={{
													fontFamily: fonts.sans,
													fontWeight: 600,
													fontSize: 36,
													lineHeight: 1.4,
													paddingBottom: 3,
													color: colors.ink,
													whiteSpace: 'nowrap',
													overflow: 'hidden',
													textOverflow: 'ellipsis'
												}}
											>
												{place.name}
											</span>
										</div>
										<span
											style={{
												fontFamily: fonts.sans,
												fontWeight: 700,
												fontSize: 33,
												color: '#8a6421',
												flexShrink: 0
											}}
										>
											×{place.count}
										</span>
									</div>
								))
							) : (
								<div style={{ fontFamily: fonts.sans, fontSize: 32, color: colors.inkSoft, lineHeight: 1.4 }}>
									Một điểm hẹn duy nhất đã đủ làm nên quán ruột năm nay.
								</div>
							)}
						</div>
					</>
				) : (
					<div
						style={{
							marginTop: 60,
							fontFamily: fonts.display,
							fontSize: 56,
							lineHeight: 1.2,
							color: colors.ink
						}}
					>
						Chưa đủ dữ liệu điểm hẹn quen thuộc.
					</div>
				)}
			</div>
		</SceneFrame>
	);
};

const emptyCard: React.CSSProperties = {
	height: 240,
	borderRadius: 34,
	backgroundColor: colors.card,
	border: `2px solid ${colors.line}`,
	display: 'flex',
	alignItems: 'center',
	justifyContent: 'center',
	fontFamily: fonts.display,
	fontSize: 46,
	color: colors.inkSoft
};
