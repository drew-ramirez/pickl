import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/lib/testing/setup.ts'],
    browser: {
      enabled: true,
      headless: true,
      api: {
        host: '127.0.0.1',
        port: 5179,
      },
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
