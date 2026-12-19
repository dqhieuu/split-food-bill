<script module>
	import preview from '../../.storybook/preview';
	import DesignTokenPalette from './DesignTokenPalette.svelte';

	const { Story } = preview.meta({
		title: 'Design System/Design Tokens',
		component: DesignTokenPalette,
		tags: ['autodocs'],
		argTypes: {
			theme: {
				control: 'inline-radio',
				options: ['light', 'dark']
			}
		},
		args: { theme: 'light' },
		parameters: { layout: 'fullscreen' }
	});
</script>

<Story name="Light" args={{ theme: 'light' }} />
<Story name="Dark" args={{ theme: 'dark' }} />
