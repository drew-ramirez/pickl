import type { StorybookConfig } from '@storybook/sveltekit';

const config: StorybookConfig = {
  stories: [
    '../src/**/*.stories.@(js|jsx|mjs|ts|tsx|svelte)',
    '../src/**/*.mdx',
  ],
  addons: ['@storybook/addon-svelte-csf'],
  framework: '@storybook/sveltekit',
  staticDirs: ['../static'],
};

export default config;
