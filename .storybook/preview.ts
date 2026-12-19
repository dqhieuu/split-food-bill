import { definePreview } from '@storybook/sveltekit';
import '../src/app.css';

export default definePreview({
	addons: [],
	parameters: {
		controls: {
			matchers: {
				color: /(background|color)$/i,
				date: /Date$/i
			}
		},
		layout: 'padded'
	}
});
