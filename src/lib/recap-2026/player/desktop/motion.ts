import { Easing, interpolate, spring } from 'remotion';

export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export function easeOut(frame: number, start: number, duration: number) {
	return interpolate(frame, [start, start + duration], [0, 1], {
		...clamp,
		easing: Easing.out(Easing.cubic)
	});
}

export function easeInOut(frame: number, start: number, duration: number) {
	return interpolate(frame, [start, start + duration], [0, 1], {
		...clamp,
		easing: Easing.inOut(Easing.cubic)
	});
}

/** Springy pop from 0 → 1 that stays at 0 before `delay`. */
export function pop(frame: number, fps: number, delay: number, damping = 14) {
	if (frame <= delay) return 0;
	return spring({
		frame: frame - delay,
		fps,
		config: { damping, stiffness: 130, mass: 0.7 }
	});
}

export function fadeUp(frame: number, start: number, distance = 34, duration = 22) {
	const progress = easeOut(frame, start, duration);
	return {
		opacity: progress,
		transform: `translateY(${(1 - progress) * distance}px)`
	};
}

export function scaleIn(frame: number, start: number, duration = 20, from = 0.92) {
	const progress = easeOut(frame, start, duration);
	return {
		opacity: progress,
		transform: `scale(${from + (1 - from) * progress})`
	};
}

export function formatVnd(value: number) {
	const rounded = Math.round(value);
	const sign = rounded < 0 ? '-' : '';
	const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	return `${sign}${digits} ₫`;
}

export function formatNumber(value: number) {
	const rounded = Math.round(value);
	const sign = rounded < 0 ? '-' : '';
	return `${sign}${String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

export function compactVnd(value: number) {
	if (value >= 1_000_000) {
		const millions = value / 1_000_000;
		const formatted = millions
			.toFixed(millions >= 10 ? 1 : 2)
			.replace('.', ',')
			.replace(/,0+$/, '');
		return `${formatted} tr`;
	}
	if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
	return String(Math.round(value));
}
