import React from 'react';
import { Composition } from 'remotion';
import recapJson from './data/recap.json';
import { Recap } from './Recap';
import { recapSchema, type RecapData } from './schema';
import { FPS, TOTAL_DURATION, VIDEO_HEIGHT, VIDEO_WIDTH } from './timeline';

export const RemotionRoot: React.FC = () => {
	return (
		<Composition
			id="Recap2026"
			component={Recap}
			durationInFrames={TOTAL_DURATION}
			fps={FPS}
			width={VIDEO_WIDTH}
			height={VIDEO_HEIGHT}
			schema={recapSchema}
			defaultProps={recapJson as unknown as RecapData}
		/>
	);
};
