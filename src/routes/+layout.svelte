<script lang="ts">
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import { updated } from '$app/state';
	import '../app.css';
	let { children } = $props();
	let refreshing = false;
	$effect(() => {
		if (!browser || !updated.current || refreshing) return;
		refreshing = true;
		void refreshForNewVersion();
	});
	async function refreshForNewVersion() {
		if ('serviceWorker' in navigator) {
			try {
				const registration = await navigator.serviceWorker.getRegistration();
				if (registration) {
					const previousController = navigator.serviceWorker.controller;
					let finishControllerWait = () => {};
					const controllerChanged = new Promise<void>((resolve) => {
						if (!previousController) {
							resolve();
							return;
						}
						const timeout = setTimeout(finish, 10_000);
						function finish() {
							clearTimeout(timeout);
							navigator.serviceWorker.removeEventListener('controllerchange', finish);
							resolve();
						}
						finishControllerWait = finish;
						navigator.serviceWorker.addEventListener('controllerchange', finish);
					});
					await registration.update().catch(() => {});
					await controllerChanged;
					finishControllerWait();
					if (previousController && navigator.serviceWorker.controller === previousController) {
						const keys = await caches.keys().catch(() => []);
						await Promise.all(keys.map((key) => caches.delete(key).catch(() => false)));
					}
				}
			} catch {
				/* Reload even if service worker coordination is unavailable. */
			}
		}
		location.reload();
	}
	onMount(() => {
		const mobile = matchMedia('(max-width: 48rem)');
		const preventGestureZoom = (event: Event) => {
			if (mobile.matches) event.preventDefault();
		};
		const preventPinchZoom = (event: TouchEvent) => {
			if (mobile.matches && event.touches.length > 1) event.preventDefault();
		};
		// Safari can ignore viewport scaling limits; retain single-finger page/table scrolling.
		document.addEventListener('gesturestart', preventGestureZoom, { passive: false });
		document.addEventListener('gesturechange', preventGestureZoom, { passive: false });
		document.addEventListener('touchstart', preventPinchZoom, { passive: false });
		document.addEventListener('touchmove', preventPinchZoom, { passive: false });
		return () => {
			document.removeEventListener('gesturestart', preventGestureZoom);
			document.removeEventListener('gesturechange', preventGestureZoom);
			document.removeEventListener('touchstart', preventPinchZoom);
			document.removeEventListener('touchmove', preventPinchZoom);
		};
	});
</script>

<div data-sveltekit-replacestate>
	{@render children()}
</div>
