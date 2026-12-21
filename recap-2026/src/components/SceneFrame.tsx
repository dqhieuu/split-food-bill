import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { clamp } from '../motion';
import { SCENE_OVERLAP } from '../timeline';
import { colors } from '../theme';

/**
 * Opaque scene shell. Scenes are laid out with a small negative Series offset;
 * the incoming scene fades in on top of the previous one, so the overlap reads
 * as a soft cross-dissolve without ever dipping through the paper background.
 */
export const SceneFrame: React.FC<{
	fadeIn: boolean;
	background?: string;
	children: React.ReactNode;
}> = ({ fadeIn, background = colors.paper, children }) => {
	const frame = useCurrentFrame();
	const opacity = fadeIn ? interpolate(frame, [0, SCENE_OVERLAP], [0, 1], clamp) : 1;
	return (
		<AbsoluteFill style={{ backgroundColor: background, opacity, overflow: 'hidden' }}>
			{children}
		</AbsoluteFill>
	);
};
