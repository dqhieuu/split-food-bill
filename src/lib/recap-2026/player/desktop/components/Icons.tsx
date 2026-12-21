import React from 'react';
import { colors } from '../theme';

type IconProps = {
	size?: number;
	color?: string;
	strokeWidth?: number;
};

const base = (size: number) => ({
	width: size,
	height: size,
	viewBox: '0 0 24 24',
	fill: 'none',
	stroke: 'currentColor',
	strokeWidth: 2,
	strokeLinecap: 'round' as const,
	strokeLinejoin: 'round' as const
});

export const UtensilsIcon: React.FC<IconProps> = ({ size = 24, color = '#fff', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
		<path d="M7 2v20" />
		<path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
	</svg>
);

export const CrownIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M3 18h18" />
		<path d="M4 18 2.5 8l5.2 3.8L12 4l4.3 7.8L21.5 8 20 18" />
		<circle cx="12" cy="4" r="0.6" fill={color} />
	</svg>
);

export const MapPinIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
		<circle cx="12" cy="10" r="3" />
	</svg>
);

export const ReceiptIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M5 2v20l2-1.2L9 22l2-1.2L13 22l2-1.2L17 22l2-1.2V2l-2 1.2L15 2l-2 1.2L11 2 9 3.2 7 2Z" />
		<path d="M9 8h6" />
		<path d="M9 12h6" />
		<path d="M9 16h4" />
	</svg>
);

export const UsersIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
		<circle cx="9" cy="7" r="4" />
		<path d="M22 21v-2a4 4 0 0 0-3-3.87" />
		<path d="M16 3.13a4 4 0 0 1 0 7.75" />
	</svg>
);

export const CalendarIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<rect width="18" height="18" x="3" y="4" rx="2" />
		<path d="M16 2v4M8 2v4M3 10h18" />
	</svg>
);

export const SparkleIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M12 2.5 14.4 9.6 21.5 12l-7.1 2.4L12 21.5 9.6 14.4 2.5 12l7.1-2.4Z" />
	</svg>
);

export const BowlIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M3 11h18a9 9 0 0 1-18 0Z" />
		<path d="M8 7c0-1.5 1-2 1-3.5" />
		<path d="M12 7c0-1.5 1-2 1-3.5" />
		<path d="M16 7c0-1.5 1-2 1-3.5" />
	</svg>
);

export const ArrowRightIcon: React.FC<IconProps> = ({
	size = 24,
	color = 'currentColor',
	strokeWidth = 2
}) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M5 12h14" />
		<path d="m13 5 7 7-7 7" />
	</svg>
);

export const WalletIcon: React.FC<IconProps> = ({ size = 24, color = 'currentColor', strokeWidth = 2 }) => (
	<svg {...base(size)} stroke={color} strokeWidth={strokeWidth}>
		<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" />
		<path d="M16 13h.01" />
	</svg>
);

export const BrandMark: React.FC<{
	size: number;
	variant?: 'green' | 'cream' | 'outline';
	radius?: number;
}> = ({ size, variant = 'green', radius }) => {
	const bg = variant === 'green' ? colors.green : variant === 'cream' ? colors.cream : 'transparent';
	const fg = variant === 'cream' ? colors.greenDeep : variant === 'green' ? '#fff' : colors.green;
	return (
		<div
			style={{
				width: size,
				height: size,
				borderRadius: radius ?? Math.round(size * 0.28),
				backgroundColor: bg,
				border: variant === 'outline' ? `2px solid ${colors.green}` : undefined,
				display: 'flex',
				alignItems: 'center',
				justifyContent: 'center',
				flexShrink: 0,
				boxShadow: variant === 'green' ? '0 6px 18px rgba(49, 94, 71, 0.22)' : undefined
			}}
		>
			<UtensilsIcon size={Math.round(size * 0.6)} color={fg} strokeWidth={2.1} />
		</div>
	);
};
