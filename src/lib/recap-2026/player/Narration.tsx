import React from 'react';
import { Audio } from '@remotion/media';
import { Sequence } from 'remotion';
import { sceneStarts, type sceneDurations } from './desktop/timeline';

export const NARRATION_OFFSET_FRAMES = 11;

type NarrationScene = keyof typeof sceneDurations;

export const narrationFiles: Array<{ scene: NarrationScene; file: string }> = [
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

/** Japanese chibi-tts narration, one clip per recap scene/page. */
export const RecapNarration: React.FC<{ baseUrl: string; volume?: number }> = ({
	baseUrl,
	volume = 0.84
}) => (
	<>
		{narrationFiles.map(({ scene, file }) => (
			<Sequence key={scene} from={sceneStarts[scene] + NARRATION_OFFSET_FRAMES}>
				<Audio src={`${baseUrl}${file}`} volume={volume} />
			</Sequence>
		))}
	</>
);
