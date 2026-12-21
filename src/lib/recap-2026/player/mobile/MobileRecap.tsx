import React from 'react';
import { AbsoluteFill, Series, useCurrentFrame, useVideoConfig } from 'remotion';
import type { RecapData } from '../../types';
import { colors } from '../desktop/theme';
import { SCENE_OVERLAP, sceneDurations } from '../desktop/timeline';
import type { SceneProps } from '../desktop/scenes/types';
import { MobileCalendar } from './scenes/MobileCalendar';
import { MobileCompanions } from './scenes/MobileCompanions';
import { MobileDishes } from './scenes/MobileDishes';
import { MobileEnd } from './scenes/MobileEnd';
import { MobileMeals } from './scenes/MobileMeals';
import { MobileMonthly } from './scenes/MobileMonthly';
import { MobileOpening } from './scenes/MobileOpening';
import { MobilePersona } from './scenes/MobilePersona';
import { MobileRoyal } from './scenes/MobileRoyal';
import { MobileSpending } from './scenes/MobileSpending';

export const MOBILE_WIDTH = 1080;
export const MOBILE_HEIGHT = 1920;

const SCENES: Array<{
	key: string;
	duration: number;
	Component: React.FC<SceneProps>;
}> = [
	{ key: 'opening', duration: sceneDurations.opening, Component: MobileOpening },
	{ key: 'meals', duration: sceneDurations.meals, Component: MobileMeals },
	{ key: 'spending', duration: sceneDurations.spending, Component: MobileSpending },
	{ key: 'monthly', duration: sceneDurations.monthly, Component: MobileMonthly },
	{ key: 'dishes', duration: sceneDurations.dishes, Component: MobileDishes },
	{ key: 'companions', duration: sceneDurations.companions, Component: MobileCompanions },
	{ key: 'calendar', duration: sceneDurations.calendar, Component: MobileCalendar },
	{ key: 'royal', duration: sceneDurations.royal, Component: MobileRoyal },
	{ key: 'persona', duration: sceneDurations.persona, Component: MobilePersona },
	{ key: 'end', duration: sceneDurations.end, Component: MobileEnd }
];

export const MobileRecap: React.FC<RecapData> = (data) => {
	const frame = useCurrentFrame();
	const { durationInFrames } = useVideoConfig();
	const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));

	return (
		<AbsoluteFill style={{ backgroundColor: colors.paper }}>
			<Series>
				{SCENES.map((scene, index) => {
					const Component = scene.Component;
					return (
						<Series.Sequence
							key={scene.key}
							durationInFrames={scene.duration}
							offset={index === 0 ? 0 : -SCENE_OVERLAP}
						>
							<Component data={data} fadeIn={index > 0} />
						</Series.Sequence>
					);
				})}
			</Series>

			<div
				style={{
					position: 'absolute',
					top: 0,
					left: 0,
					right: 0,
					height: 8,
					backgroundColor: 'rgba(128, 128, 128, 0.14)',
					zIndex: 100
				}}
			>
				<div
					style={{
						height: '100%',
						width: `${progress * 100}%`,
						background: `linear-gradient(90deg, ${colors.green}, ${colors.goldBright})`
					}}
				/>
			</div>
		</AbsoluteFill>
	);
};
