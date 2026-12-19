<script module>
	import preview from '../../.storybook/preview';
	import FormControlsShowcase from './FormControlsShowcase.svelte';

	const { Story } = preview.meta({
		title: 'Design System/Form Controls',
		component: FormControlsShowcase,
		tags: ['autodocs'],
		argTypes: {
			theme: { control: 'inline-radio', options: ['light', 'dark'] }
		},
		args: { theme: 'light' }
	});
</script>

<Story name="Controls & Pills" />
