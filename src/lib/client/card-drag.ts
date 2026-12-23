/** A finger has to rest this long before a card comes loose, so a swipe still scrolls the page. */
const TOUCH_HOLD_MS = 220;
/** A resting fingertip wobbles; only going further than this counts as a swipe. */
const TOUCH_WOBBLE_PX = 10;
/** Moving less than this is still a click or a tap. */
const DRAG_START_PX = 6;
type Options = { enabled: boolean; onDrop: (hook: number) => void };
/** `held`: loose, but not moved yet. */
type Drag = { id: number; x: number; y: number; stage: 'waiting' | 'held' | 'dragging'; timer?: number };

/**
 * Lets a card be dragged onto any element marked `data-hook="<index>"`, other than the one it is already in. Taps and
 * clicks still work as before. A mouse drags at once, a finger after a short hold.
 */
export function cardDrag(node: HTMLElement, options: Options) {
	let current = options;
	let drag: Drag | null = null;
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

	function stop() {
		clearTimeout(drag?.timer);
		drag = null;
		mark(null);
		node.removeAttribute('data-held');
		node.removeAttribute('data-dragging');
		node.style.translate = '';
		window.removeEventListener('pointermove', move);
		window.removeEventListener('pointerup', end);
		window.removeEventListener('pointercancel', end);
	}
	function start(event: PointerEvent) {
		if (drag || !current.enabled || !event.isPrimary || event.button !== 0) return;
		const touch = event.pointerType === 'touch';
		drag = { id: event.pointerId, x: event.clientX, y: event.clientY, stage: touch ? 'waiting' : 'held' };
		if (touch)
			drag.timer = window.setTimeout(() => {
				if (!drag) return;
				drag.stage = 'held';
				node.setAttribute('data-held', '');
			}, TOUCH_HOLD_MS);
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', end);
		window.addEventListener('pointercancel', end);
	}
	function move(event: PointerEvent) {
		if (event.pointerId !== drag?.id) return;
		const x = event.clientX - drag.x;
		const y = event.clientY - drag.y;
		const distance = Math.hypot(x, y);
		if (drag.stage === 'waiting') {
			if (distance > TOUCH_WOBBLE_PX) stop();
			return;
		}
		if (drag.stage === 'held') {
			if (distance < DRAG_START_PX) return;
			drag.stage = 'dragging';
			node.setAttribute('data-dragging', '');
		}
		node.style.translate = `${x}px ${y}px`;
		mark(hookAt(event.clientX, event.clientY));
	}
	function end(event: PointerEvent) {
		if (event.pointerId !== drag?.id) return;
		const dragged = drag.stage === 'dragging';
		const hook = event.type === 'pointerup' ? over : null;
		stop();
		if (!dragged) return;
		// Letting go of a card is not a click on whatever lies under it.
		window.addEventListener('click', swallow, { capture: true });
		setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));
		if (hook) current.onDrop(Number(hook.dataset.hook));
	}
	function swallow(event: Event) {
		event.preventDefault();
		event.stopPropagation();
	}
	/** Once a card is loose the finger moves the card, not the page. */
	function holdPage(event: TouchEvent) {
		if (drag && drag.stage !== 'waiting' && event.cancelable) event.preventDefault();
	}
	/** The browser's own long-press menu and image dragging would take the card out of the finger. */
	function blockNative(event: Event) {
		if (event.type === 'dragstart' || drag) event.preventDefault();
	}
	node.addEventListener('pointerdown', start);
	node.addEventListener('touchmove', holdPage, { passive: false });
	node.addEventListener('dragstart', blockNative);
	node.addEventListener('contextmenu', blockNative);
	return {
		update(next: Options) {
			current = next;
			if (!next.enabled) stop();
		},
		destroy() {
			stop();
			node.removeEventListener('pointerdown', start);
			node.removeEventListener('touchmove', holdPage);
			node.removeEventListener('dragstart', blockNative);
			node.removeEventListener('contextmenu', blockNative);
		}
	};
}
