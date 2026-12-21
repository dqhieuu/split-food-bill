import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { colors } from '../theme';

/**
 * Warm paper backdrop used by the light scenes. Large, very soft colour fields
 * keep the 16:9 frame alive without competing with the foreground typography.
 */
export const PaperBackground: React.FC<{ warm?: boolean; accent?: 'green' | 'gold' | 'mixed' }> = ({
	warm = false,
	accent = 'mixed'
}) => {
	const frame = useCurrentFrame();
	const drift = Math.sin(frame / 90) * 22;
	const drift2 = Math.cos(frame / 110) * 18;
	const base = warm ? '#f6f0e3' : colors.paper;
	const greenGlow = accent === 'gold' ? 'rgba(184, 138, 62, 0.10)' : 'rgba(49, 94, 71, 0.11)';
	const goldGlow = accent === 'green' ? 'rgba(49, 94, 71, 0.08)' : 'rgba(184, 138, 62, 0.12)';
	return (
		<AbsoluteFill style={{ backgroundColor: base, overflow: 'hidden' }}>
			<AbsoluteFill
				style={{
					background: `radial-gradient(circle at 86% 6%, ${greenGlow}, transparent 44%), radial-gradient(circle at 4% 96%, ${goldGlow}, transparent 42%)`
				}}
			/>
			<div
				style={{
					position: 'absolute',
					right: -170 + drift,
					top: -230 + drift2,
					width: 780,
					height: 780,
					borderRadius: '50%',
					border: '2px solid rgba(49, 94, 71, 0.08)'
				}}
			/>
			<div
				style={{
					position: 'absolute',
					right: -60 - drift,
					top: -120 - drift2,
					width: 560,
					height: 560,
					borderRadius: '50%',
					border: '1.5px dashed rgba(49, 94, 71, 0.11)'
				}}
			/>
			<div
				style={{
					position: 'absolute',
					left: -220 + drift2,
					bottom: -300 + drift,
					width: 640,
					height: 640,
					borderRadius: '50%',
					background: 'radial-gradient(circle, rgba(184, 138, 62, 0.10) 0%, rgba(184, 138, 62, 0) 68%)'
				}}
			/>
			<AbsoluteFill
				style={{
					backgroundImage: 'radial-gradient(rgba(41, 54, 44, 0.055) 1px, transparent 1px)',
					backgroundSize: '34px 34px',
					maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.55), rgba(0,0,0,0.1) 55%, rgba(0,0,0,0.35))',
					WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,0.55), rgba(0,0,0,0.1) 55%, rgba(0,0,0,0.35))'
				}}
			/>
		</AbsoluteFill>
	);
};
