import React from 'react';
import { AbsoluteFill } from 'remotion';
import { BrandMark } from '../desktop/components/Icons';
import { colors, fonts } from '../desktop/theme';
import type { RecapData } from '../../types';

export const MOBILE_PADDING = 56;

export const MobileChrome: React.FC<{
	data: RecapData;
	tone: 'light' | 'dark';
	chapter?: string;
}> = ({ data, tone, chapter }) => {
	const light = tone !== 'light';
	const ink = light ? 'rgba(255, 249, 238, 0.92)' : 'rgba(41, 54, 44, 0.9)';
	const muted = light ? 'rgba(255, 249, 238, 0.58)' : 'rgba(41, 54, 44, 0.5)';
	return (
		<>
			<div
				style={{
					position: 'absolute',
					top: 64,
					left: MOBILE_PADDING,
					display: 'flex',
					alignItems: 'center',
					gap: 18,
					zIndex: 20
				}}
			>
				<BrandMark size={56} variant={light ? 'cream' : 'green'} radius={16} />
				<span style={{ fontFamily: fonts.sans, fontWeight: 700, fontSize: 34, color: ink }}>
					{data.meta.appName}
				</span>
			</div>
			<div
				style={{
					position: 'absolute',
					top: 74,
					right: MOBILE_PADDING,
					display: 'flex',
					alignItems: 'center',
					gap: 14,
					zIndex: 20,
					fontFamily: fonts.sans,
					fontWeight: 600,
					fontSize: 24,
					letterSpacing: '0.14em',
					color: muted,
					textTransform: 'uppercase'
				}}
			>
				{chapter ? <span style={{ color: light ? '#e9c46a' : '#b88a3e' }}>{chapter}</span> : null}
				{chapter ? <span style={{ opacity: 0.45 }}>·</span> : null}
				<span>Năm {data.meta.year} có gì?</span>
			</div>
		</>
	);
};

export const MobilePaperBackground: React.FC<{ warm?: boolean }> = ({ warm = false }) => {
	return (
		<AbsoluteFill style={{ backgroundColor: warm ? '#f6f0e3' : colors.paper, overflow: 'hidden' }}>
			<AbsoluteFill
				style={{
					background:
						'radial-gradient(circle at 88% 4%, rgba(49, 94, 71, 0.13), transparent 36%), radial-gradient(circle at 4% 96%, rgba(184, 138, 62, 0.14), transparent 36%)'
				}}
			/>
			<div
				style={{
					position: 'absolute',
					right: -220,
					top: -180,
					width: 620,
					height: 620,
					borderRadius: '50%',
					border: '3px solid rgba(49, 94, 71, 0.08)'
				}}
			/>
			<div
				style={{
					position: 'absolute',
					right: -90,
					top: -40,
					width: 360,
					height: 360,
					borderRadius: '50%',
					border: '2px dashed rgba(49, 94, 71, 0.10)'
				}}
			/>
		</AbsoluteFill>
	);
};
