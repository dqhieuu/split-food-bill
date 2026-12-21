import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { RecapData } from '../types';
import { RecapExperience } from './RecapExperience';

export type RecapHandle = { unmount: () => void };

export function mountRecap(
	container: HTMLElement,
	options: { data: RecapData; audioSrc: string }
): RecapHandle {
	const root: Root = createRoot(container);
	root.render(<RecapExperience data={options.data} audioSrc={options.audioSrc} />);
	return {
		unmount: () => {
			root.unmount();
		}
	};
}
