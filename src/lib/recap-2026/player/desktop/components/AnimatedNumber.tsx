import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { clamp } from '../motion';

export const AnimatedNumber: React.FC<{
	value: number;
	start?: number;
	duration?: number;
	format?: (value: number) => string;
	style?: React.CSSProperties;
}> = ({ value, start = 0, duration = 35, format = (v) => String(Math.round(v)), style }) => {
	const frame = useCurrentFrame();
	const progress = interpolate(frame, [start, start + duration], [0, 1], {
		...clamp,
		easing: Easing.out(Easing.cubic)
	});
	return (
		<span style={{ fontVariantNumeric: 'tabular-nums', ...style }}>
			{format(Math.round(value * progress))}
		</span>
	);
};
