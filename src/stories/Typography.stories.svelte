<script module>
	import preview from '../../.storybook/preview';
	import TypographyShowcase from './TypographyShowcase.svelte';

	const { Story } = preview.meta({
		title: 'Design System/Typography',
		component: TypographyShowcase,
		tags: ['autodocs'],
		argTypes: {
			theme: { control: 'inline-radio', options: ['light', 'dark'] }
		},
		args: { theme: 'light' },
		parameters: { layout: 'fullscreen' }
	});
</script>

<Story name="Type Scale" />
