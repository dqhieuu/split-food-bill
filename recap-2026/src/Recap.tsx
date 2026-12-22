import React from 'react';
import { AbsoluteFill, Audio, Sequence, Series, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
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
import { SCENE_OVERLAP, sceneDurations, sceneStarts } from './timeline';

const NARRATION: Array<{ scene: keyof typeof sceneDurations; file: string }> = [
	{ scene: 'opening', file: '01-opening.mp3' },
	{ scene: 'meals', file: '02-meals.mp3' },
	{ scene: 'spending', file: '03-spending.mp3' },
	{ scene: 'monthly', file: '04-monthly.mp3' },
	{ scene: 'dishes', file: '05-dishes.mp3' },
	{ scene: 'companions', file: '06-companions.mp3' },
	{ scene: 'calendar', file: '07-calendar.mp3' },
	{ scene: 'royal', file: '08-royal.mp3' },
	{ scene: 'persona', file: '09-persona.mp3' },
	{ scene: 'end', file: '10-end.mp3' }
];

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
			<Audio src={staticFile('soundtrack.wav')} volume={0.52} />
			{NARRATION.map(({ scene, file }) => (
				<Sequence key={scene} from={sceneStarts[scene] + 11}>
					<Audio src={staticFile(`voice/${file}`)} volume={0.84} />
				</Sequence>
			))}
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
