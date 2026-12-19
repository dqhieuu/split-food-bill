<script module>
	import preview from '../../.storybook/preview';
	import ButtonShowcase from './ButtonShowcase.svelte';

	const { Story } = preview.meta({
		title: 'Design System/Button',
		component: ButtonShowcase,
		tags: ['autodocs'],
		argTypes: {
			theme: { control: 'inline-radio', options: ['light', 'dark'] }
		},
		args: { theme: 'light' }
	});
</script>

<Story name="Variants & States" />
