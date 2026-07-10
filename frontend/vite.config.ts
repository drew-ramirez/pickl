import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [tailwindcss(), sveltekit()],
  optimizeDeps: {
    include: [
      '@lucide/svelte/icons/alert-circle',
      '@lucide/svelte/icons/check-circle-2',
      '@lucide/svelte/icons/funnel-x',
      '@lucide/svelte/icons/info',
      '@lucide/svelte/icons/x',
    ],
  },
  ssr: {
    noExternal: ['@lucide/svelte', 'lucide-svelte'],
  },
});
