import { DragGesture } from '@use-gesture/vanilla';

/** Touch has to hold this long before a card comes loose, so a swipe still scrolls the page. */
const TOUCH_HOLD_MS = 220;
type Options = { enabled: boolean; onDrop: (hook: number) => void };

/**
 * Lets a card be dragged onto any element marked `data-hook="<index>"`, other than the one it is already in. Taps and
 * clicks still work as before.
 */
export function cardDrag(node: HTMLElement, options: Options) {
	let current = options;
	let over: HTMLElement | null = null;

	function mark(next: HTMLElement | null) {
		if (over === next) return;
		over?.removeAttribute('data-drop');
		next?.setAttribute('data-drop', '');
		over = next;
	}
	/** Hooks on the page behind an open dialog are out of reach. */
	const dialogOf = (element: Element) => element.closest('[role="dialog"]');
	const hookAt = (x: number, y: number) =>
		document
			.elementsFromPoint(x, y)
			.map((element) => element.closest<HTMLElement>('[data-hook]'))
			.find((hook) => hook && !hook.contains(node) && dialogOf(hook) === dialogOf(node)) ?? null;
	function reset() {
		mark(null);
		node.removeAttribute('data-dragging');
		node.style.translate = '';
	}
	function blockWhileDragging(event: Event) {
		if (event.type === 'dragstart' || node.hasAttribute('data-dragging')) event.preventDefault();
	}
	node.addEventListener('dragstart', blockWhileDragging);
	node.addEventListener('contextmenu', blockWhileDragging);

	const config = {
		threshold: 6,
		filterTaps: true,
		preventScroll: TOUCH_HOLD_MS,
		preventScrollAxis: 'xy' as const,
		pointer: { touch: true, keys: false },
		eventOptions: { passive: false }
	};
	const gesture = new DragGesture(
		node,
		({ intentional, tap, last, canceled, movement: [x, y], xy }) => {
			if (!intentional || tap) return reset();
			if (!last) {
				node.setAttribute('data-dragging', '');
				node.style.translate = `${x}px ${y}px`;
				mark(hookAt(xy[0], xy[1]));
				return;
			}
			const hook = canceled ? null : over;
			reset();
			if (hook) current.onDrop(Number(hook.dataset.hook));
		},
		{ ...config, enabled: options.enabled }
	);
	return {
		update(next: Options) {
			current = next;
			gesture.setConfig({ ...config, enabled: next.enabled });
		},
		destroy() {
			gesture.destroy();
			reset();
			node.removeEventListener('dragstart', blockWhileDragging);
			node.removeEventListener('contextmenu', blockWhileDragging);
		}
	};
}
