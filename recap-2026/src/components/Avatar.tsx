import React from 'react';
import { fonts } from '../theme';

export const Avatar: React.FC<{
	initials: string;
	color: string;
	size: number;
	ring?: string;
	ringWidth?: number;
	textColor?: string;
	fontSize?: number;
	style?: React.CSSProperties;
}> = ({ initials, color, size, ring, ringWidth = 6, textColor = '#fff', fontSize, style }) => (
	<div
		style={{
			width: size,
			height: size,
			borderRadius: '50%',
			backgroundColor: color,
			color: textColor,
			display: 'flex',
			alignItems: 'center',
			justifyContent: 'center',
			fontFamily: fonts.sans,
			fontWeight: 700,
			fontSize: fontSize ?? Math.round(size * 0.36),
			letterSpacing: '0.02em',
			border: ring ? `${ringWidth}px solid ${ring}` : undefined,
			boxShadow: '0 8px 24px rgba(20, 35, 24, 0.18)',
			flexShrink: 0,
			textShadow: '0 1px 2px rgba(0,0,0,0.18)',
			...style
		}}
	>
		{initials}
	</div>
);
