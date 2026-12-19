import { defineMain } from '@storybook/sveltekit/node';

export default defineMain({
	stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|ts|svelte)'],
	addons: ['@storybook/addon-docs'],
	framework: '@storybook/sveltekit'
});
