import React from 'react';
import { fonts } from '../theme';
import { BrandMark } from './Icons';

export type ChromeTone = 'light' | 'dark' | 'royal';

export const SceneChrome: React.FC<{
	data: { meta: { appName: string; year: number }; user: { name: string } };
	tone: ChromeTone;
	chapter?: string;
}> = ({ data, tone, chapter }) => {
	const light = tone !== 'light';
	const ink = light ? 'rgba(255, 249, 238, 0.92)' : 'rgba(41, 54, 44, 0.9)';
	const muted = light ? 'rgba(255, 249, 238, 0.55)' : 'rgba(41, 54, 44, 0.48)';
	return (
		<>
			<div
				style={{
					position: 'absolute',
					top: 46,
					left: 76,
					display: 'flex',
					alignItems: 'center',
					gap: 16,
					zIndex: 20
				}}
			>
				<BrandMark size={42} variant={light ? 'cream' : 'green'} radius={12} />
				<span
					style={{
						fontFamily: fonts.sans,
						fontWeight: 700,
						fontSize: 26,
						letterSpacing: '-0.01em',
						color: ink
					}}
				>
					{data.meta.appName}
				</span>
			</div>
			<div
				style={{
					position: 'absolute',
					top: 52,
					right: 76,
					display: 'flex',
					alignItems: 'center',
					gap: 16,
					zIndex: 20,
					fontFamily: fonts.sans,
					fontWeight: 600,
					fontSize: 20,
					letterSpacing: '0.16em',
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
