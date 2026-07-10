<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import StatCard from './StatCard.svelte';

  const { Story } = defineMeta({
    title: 'System/StatCard',
    component: StatCard,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Default"
  args={{
    label: 'Average game time',
    value: '31:42',
    deltaText: '+2:14',
    deltaKind: 'up',
    tone: 'blue',
    description: 'Compared with the prior tournament week.',
  }}
/>
