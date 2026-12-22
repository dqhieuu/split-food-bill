import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { MapPinIcon } from '../components/Icons';
import { PaperBackground } from '../components/PaperBackground';
import { SceneChrome } from '../components/SceneChrome';
import { SceneFrame } from '../components/SceneFrame';
import { easeOut, fadeUp, formatVnd, pop } from '../motion';
import { colors, fonts } from '../theme';
import type { SceneProps } from './types';

function dishNameSize(name: string) {
	if (name.length <= 20) return 44;
	if (name.length <= 30) return 38;
	return 32;
}

function placeNameSize(name: string) {
	if (name.length <= 11) return 72;
	if (name.length <= 18) return 56;
	return 42;
}

export const Dishes: React.FC<SceneProps> = ({ data, fadeIn }) => {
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
			<PaperBackground warm accent="gold" />
			<SceneChrome data={data} tone="light" chapter="04" />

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
					Món ruột & điểm quen
				</div>
				<div
					style={{
						marginTop: 8,
						fontFamily: fonts.display,
						fontWeight: 700,
						fontSize: headline.length > 26 ? 58 : 74,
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
						marginTop: 14,
						fontFamily: fonts.sans,
						fontWeight: 500,
						fontSize: 27,
						color: colors.inkSoft,
						...fadeUp(frame, 16, 18)
					}}
				>
					Những món bạn gọi nhiều nhất qua {summary.mealsJoined} bữa ăn
				</div>
			</div>

			{/* Top dishes */}
			<div style={{ position: 'absolute', left: 110, top: 344, width: 1100 }}>
				{topDishes.length ? (
					topDishes.map((dish, index) => {
						const appear = pop(frame, fps, 18 + index * 13, 17);
						const barGrow = easeOut(frame, 28 + index * 13, 30);
						return (
							<div
								key={dish.name}
								style={{
									position: 'relative',
									height: 172,
									marginBottom: 20,
									borderRadius: 30,
									backgroundColor: colors.card,
									border: `1px solid ${colors.line}`,
									boxShadow: '0 14px 36px rgba(32, 56, 42, 0.07)',
									display: 'flex',
									alignItems: 'center',
									padding: '0 38px 0 34px',
									opacity: Math.min(1, appear),
									transform: `translateY(${(1 - appear) * 36}px)`
								}}
							>
								<div
									style={{
										width: 92,
										fontFamily: fonts.display,
										fontWeight: 700,
										fontSize: 50,
										color: index === 0 ? colors.gold : 'rgba(41, 54, 44, 0.28)',
										letterSpacing: '-0.02em',
										flexShrink: 0
									}}
								>
									0{index + 1}
								</div>
								<div style={{ flex: 1, minWidth: 0, paddingRight: 26 }}>
									<div
										style={{
											fontFamily: fonts.display,
											fontWeight: 600,
											fontSize: dishNameSize(dish.name),
											lineHeight: 1.2,
											paddingBottom: 4,
											color: colors.ink,
											letterSpacing: '-0.01em',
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
											fontSize: 23,
											fontWeight: 500,
											color: colors.inkSoft
										}}
									>
										{dish.count} lần · {formatVnd(dish.total)} tổng chi
									</div>
									<div
										style={{
											marginTop: 14,
											height: 6,
											borderRadius: 3,
											backgroundColor: 'rgba(41, 54, 44, 0.08)',
											overflow: 'hidden'
										}}
									>
										<div
											style={{
												width: `${(dish.count / maxCount) * 100 * barGrow}%`,
												height: '100%',
												borderRadius: 3,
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
											fontSize: 72,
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
											fontSize: 21,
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
					left: 1250,
					top: 344,
					width: 560,
					height: 556,
					borderRadius: 38,
					backgroundColor: '#f4ecdc',
					border: '1px solid #e7d9be',
					boxShadow: '0 20px 50px rgba(122, 92, 42, 0.10)',
					padding: '40px 44px',
					overflow: 'hidden',
					opacity: Math.min(1, cardIn),
					transform: `translateY(${(1 - cardIn) * 40}px) scale(${0.95 + cardIn * 0.05})`
				}}
			>
				<div
					style={{
						position: 'absolute',
						right: -24,
						bottom: -30,
						opacity: 0.08
					}}
				>
					<MapPinIcon size={210} color={colors.greenDeep} strokeWidth={1.3} />
				</div>

				<div style={{ display: 'flex', alignItems: 'center', gap: 14, position: 'relative' }}>
					<div
						style={{
							width: 52,
							height: 52,
							borderRadius: 16,
							backgroundColor: '#ead9b4',
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center'
						}}
					>
						<MapPinIcon size={28} color="#7d5a20" strokeWidth={2} />
					</div>
					<span
						style={{
							fontFamily: fonts.sans,
							fontWeight: 700,
							fontSize: 22,
							letterSpacing: '0.18em',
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
								marginTop: 34,
								fontFamily: fonts.display,
								fontWeight: 800,
								fontSize: placeNameSize(topPlace.name),
								lineHeight: 1.18,
								paddingBottom: 6,
								letterSpacing: '-0.02em',
								color: colors.ink,
								position: 'relative'
							}}
						>
							{topPlace.name}
						</div>
						<div
							style={{
								display: 'inline-flex',
								alignItems: 'baseline',
								gap: 10,
								marginTop: 16,
								padding: '10px 22px',
								borderRadius: 999,
								backgroundColor: colors.green,
								color: colors.cream,
								fontFamily: fonts.sans,
								fontWeight: 700,
								fontSize: 26,
								position: 'relative'
							}}
						>
							{topPlace.count} lần ghé
						</div>

						<div
							style={{
								marginTop: 32,
								borderTop: '2px dashed rgba(138, 100, 33, 0.28)',
								paddingTop: 22,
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
											padding: '12px 0'
										}}
									>
										<div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
											<span
												style={{
													width: 8,
													height: 8,
													borderRadius: '50%',
													backgroundColor: colors.gold,
													flexShrink: 0
												}}
											/>
											<span
												style={{
													fontFamily: fonts.sans,
													fontWeight: 600,
													fontSize: 27,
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
												fontSize: 25,
												color: '#8a6421',
												flexShrink: 0
											}}
										>
											×{place.count}
										</span>
									</div>
								))
							) : (
								<div
									style={{
										fontFamily: fonts.sans,
										fontSize: 24,
										color: colors.inkSoft,
										lineHeight: 1.4
									}}
								>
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
							fontSize: 44,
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
	height: 220,
	borderRadius: 30,
	backgroundColor: colors.card,
	border: `1px solid ${colors.line}`,
	display: 'flex',
	alignItems: 'center',
	justifyContent: 'center',
	fontFamily: fonts.display,
	fontSize: 38,
	color: colors.inkSoft
};
