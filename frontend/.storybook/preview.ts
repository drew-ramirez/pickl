import type { Preview } from '@storybook/sveltekit';
import '../src/app.css';

const preview: Preview = {
  parameters: {
    backgrounds: {
      default: 'App dark',
      values: [
        { name: 'App dark', value: '#000000' },
        { name: 'Panel', value: '#0f0f0f' },
      ],
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    layout: 'centered',
  },
};

export default preview;
