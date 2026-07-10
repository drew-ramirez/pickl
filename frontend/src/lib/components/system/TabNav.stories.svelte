<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import TabNav from './TabNav.svelte';

  const { Story } = defineMeta({
    title: 'System/TabNav',
    component: TabNav,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Links"
  args={{
    items: [
      { label: 'Overview', href: '#overview', active: true },
      { label: 'Players', href: '#players' },
      { label: 'Pickems', href: '#pickems' },
      {
        label: 'Admin',
        href: '#admin',
        disabled: true,
        tooltip: 'Requires admin access',
      },
    ],
  }}
/>
