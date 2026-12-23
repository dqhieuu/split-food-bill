<script lang="ts">
	/**
	 * Goes inside a show or a question. A key that was already down when it opened does nothing there, repeats included,
	 * until it is let go and pressed again.
	 */
	const PRESSES = ['Enter', ' ', 'Escape'];
	const down = new Set<string>();
	function drop(event: KeyboardEvent) {
		event.preventDefault();
		event.stopImmediatePropagation();
	}
</script>

<svelte:window
	onkeydowncapture={(event) => {
		if (!PRESSES.includes(event.key)) return;
		if (event.repeat) drop(event);
		else down.add(event.key);
	}}
	onkeyupcapture={(event) => {
		// A space bar clicks when it comes up.
		if (PRESSES.includes(event.key) && !down.delete(event.key)) drop(event);
	}}
/>
