import React from 'react';
import { Audio } from '@remotion/media';
import { Sequence } from 'remotion';
import { NARRATION_OFFSET_FRAMES, sceneStarts } from './desktop/timeline';
import type { NarrationClip } from './narration-client';

/** Plays the browser-synthesised chibi-runtime narration at each scene start. */
export const RecapNarration: React.FC<{ clips: NarrationClip[]; volume?: number }> = ({
	clips,
	volume = 0.84
}) => (
	<>
		{clips.map(({ scene, src }) => (
			<Sequence key={scene} from={sceneStarts[scene] + NARRATION_OFFSET_FRAMES}>
				<Audio src={src} volume={volume} />
			</Sequence>
		))}
	</>
);
