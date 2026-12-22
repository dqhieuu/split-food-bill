import React from 'react';
import { AbsoluteFill, Audio, Series, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { RecapData } from './schema';
import { Calendar } from './scenes/Calendar';
import { Companions } from './scenes/Companions';
import { Dishes } from './scenes/Dishes';
import { EndCard } from './scenes/EndCard';
import { Meals } from './scenes/Meals';
import { Monthly } from './scenes/Monthly';
import { Opening } from './scenes/Opening';
import { Persona } from './scenes/Persona';
import { Royal } from './scenes/Royal';
import { Spending } from './scenes/Spending';
import type { SceneProps } from './scenes/types';
import { colors } from './theme';
import { SCENE_OVERLAP, sceneDurations } from './timeline';

const SCENES: Array<{
	key: string;
	duration: number;
	Component: React.FC<SceneProps>;
}> = [
	{ key: 'opening', duration: sceneDurations.opening, Component: Opening },
	{ key: 'meals', duration: sceneDurations.meals, Component: Meals },
	{ key: 'spending', duration: sceneDurations.spending, Component: Spending },
	{ key: 'monthly', duration: sceneDurations.monthly, Component: Monthly },
	{ key: 'dishes', duration: sceneDurations.dishes, Component: Dishes },
	{ key: 'companions', duration: sceneDurations.companions, Component: Companions },
	{ key: 'calendar', duration: sceneDurations.calendar, Component: Calendar },
	{ key: 'royal', duration: sceneDurations.royal, Component: Royal },
	{ key: 'persona', duration: sceneDurations.persona, Component: Persona },
	{ key: 'end', duration: sceneDurations.end, Component: EndCard }
];

export const Recap: React.FC<RecapData> = (data) => {
	const frame = useCurrentFrame();
	const { durationInFrames } = useVideoConfig();
	const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));

	return (
		<AbsoluteFill style={{ backgroundColor: colors.paper }}>
			<Audio src={staticFile('soundtrack.wav')} volume={0.62} />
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

			{/* Thin season progress bar */}
			<div
				style={{
					position: 'absolute',
					top: 0,
					left: 0,
					right: 0,
					height: 6,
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
