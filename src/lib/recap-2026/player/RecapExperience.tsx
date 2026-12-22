import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Audio } from '@remotion/media';
import { Player } from '@remotion/player';
import { AbsoluteFill } from 'remotion';
import type { RecapData } from '../types';
import { DesktopRecap } from './desktop/DesktopRecap';
import { colors } from './desktop/theme';
import { FPS, TOTAL_DURATION, VIDEO_HEIGHT, VIDEO_WIDTH } from './desktop/timeline';
import { MOBILE_HEIGHT, MOBILE_WIDTH, MobileRecap } from './mobile/MobileRecap';
import { RecapNarration } from './Narration';
import { generateNarrationClips, type NarrationClip } from './narration-client';

type HostProps = {
	data: RecapData;
	audioSrc: string;
	narration: NarrationClip[];
};

const DesktopHost: React.FC<HostProps> = ({ data, audioSrc, narration }) => (
	<AbsoluteFill style={{ backgroundColor: colors.paper }}>
		<Audio src={audioSrc} volume={0.52} />
		<RecapNarration clips={narration} volume={0.84} />
		<DesktopRecap {...data} />
	</AbsoluteFill>
);

const MobileHost: React.FC<HostProps> = ({ data, audioSrc, narration }) => (
	<AbsoluteFill style={{ backgroundColor: colors.paper }}>
		<Audio src={audioSrc} volume={0.52} />
		<RecapNarration clips={narration} volume={0.84} />
		<MobileRecap {...data} />
	</AbsoluteFill>
);

function useIsMobile() {
	const [isMobile, setIsMobile] = useState(() => {
		if (typeof window === 'undefined') return false;
		return window.matchMedia('(max-width: 48rem)').matches;
	});
	useEffect(() => {
		const query = window.matchMedia('(max-width: 48rem)');
		const update = () => setIsMobile(query.matches);
		update();
		query.addEventListener('change', update);
		return () => query.removeEventListener('change', update);
	}, []);
	return isMobile;
}

function useFittedSize(isMobile: boolean) {
	const containerRef = useRef<HTMLDivElement>(null);
	const [size, setSize] = useState({ width: 0, height: 0 });
	useEffect(() => {
		const element = containerRef.current;
		if (!element) return;
		const aspect = isMobile ? MOBILE_WIDTH / MOBILE_HEIGHT : VIDEO_WIDTH / VIDEO_HEIGHT;
		const update = () => {
			const rect = element.getBoundingClientRect();
			if (rect.width <= 0 || rect.height <= 0) return;
			let width = rect.width;
			let height = width / aspect;
			if (height > rect.height) {
				height = rect.height;
				width = height * aspect;
			}
			setSize((previous) => {
				const next = { width: Math.floor(width), height: Math.floor(height) };
				return previous.width === next.width && previous.height === next.height ? previous : next;
			});
		};
		update();
		const observer = new ResizeObserver(update);
		observer.observe(element);
		window.addEventListener('resize', update);
		return () => {
			observer.disconnect();
			window.removeEventListener('resize', update);
		};
	}, [isMobile]);
	return { containerRef, size };
}

export const RecapExperience: React.FC<{ data: RecapData; audioSrc: string }> = ({ data, audioSrc }) => {
	const isMobile = useIsMobile();
	const { containerRef, size } = useFittedSize(isMobile);
	const [narration, setNarration] = useState<NarrationClip[] | null>(null);

	useEffect(() => {
		let cancelled = false;
		setNarration(null);
		generateNarrationClips(data)
			.then((clips) => {
				if (!cancelled) setNarration(clips);
			})
			.catch((error) => {
				console.warn('Recap narration unavailable; playing music only.', error);
				if (!cancelled) setNarration([]);
			});
		return () => {
			cancelled = true;
		};
	}, [data]);

	const active = useMemo(
		() =>
			isMobile
				? {
						Host: MobileHost,
						width: MOBILE_WIDTH,
						height: MOBILE_HEIGHT
					}
				: {
						Host: DesktopHost,
						width: VIDEO_WIDTH,
						height: VIDEO_HEIGHT
					},
		[isMobile]
	);

	const hostProps = useMemo<HostProps>(
		() => ({ data, audioSrc, narration: narration ?? [] }),
		[data, audioSrc, narration]
	);

	const ready = narration !== null && size.width > 0 && size.height > 0;

	return (
		<div
			style={{
				display: 'flex',
				width: '100%',
				height: '100%',
				minHeight: 0,
				backgroundColor: '#0b1711',
				fontFamily: "'Inter Variable', system-ui, sans-serif"
			}}
		>
			<div
				ref={containerRef}
				style={{
					flex: 1,
					minWidth: 0,
					minHeight: 0,
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'center',
					backgroundColor: '#08120d',
					overflow: 'hidden'
				}}
			>
				{ready ? (
					<div style={{ width: size.width, height: size.height, position: 'relative' }}>
						<Player
							component={active.Host}
							inputProps={hostProps}
							durationInFrames={TOTAL_DURATION}
							fps={FPS}
							compositionWidth={active.width}
							compositionHeight={active.height}
							style={{ width: '100%', height: '100%' }}
							controls
							autoPlay
							loop={false}
							clickToPlay
							doubleClickToFullscreen
							allowFullscreen
							spaceKeyToPlayOrPause
							initiallyMuted={false}
							numberOfSharedAudioTags={0}
						/>
					</div>
				) : (
					<div
						style={{
							display: 'flex',
							flexDirection: 'column',
							alignItems: 'center',
							gap: 6,
							padding: 24,
							textAlign: 'center',
							color: 'rgba(247, 239, 224, 0.68)',
							fontSize: 14
						}}
					>
						{narration === null ? (
							<>
								<span style={{ fontSize: 15, fontWeight: 600, color: '#f2d58a' }}>
									Đang chuẩn bị giọng đọc tiếng Nhật…
								</span>
								<span style={{ fontSize: 12 }}>Lần đầu có thể mất vài giây để tải giọng đọc.</span>
							</>
						) : (
							<span>Đang chuẩn bị video…</span>
						)}
					</div>
				)}
			</div>
		</div>
	);
};
