<script module>
	import preview from '../../.storybook/preview';
	import SpacingShowcase from './SpacingShowcase.svelte';

	const { Story } = preview.meta({
		title: 'Design System/Spacing',
		component: SpacingShowcase,
		tags: ['autodocs'],
		parameters: { layout: 'fullscreen' }
	});
</script>

<Story name="Scale" />
