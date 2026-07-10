<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import Panel from './Panel.svelte';

  const { Story } = defineMeta({
    title: 'System/Panel',
    component: Panel,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Default"
  args={{ title: 'Draft Queue', description: 'Live roster construction' }}
>
  {#snippet template(args)}
    <div class="w-[min(40rem,calc(100vw-2rem))]">
      <Panel {...args}>
        <div class="grid gap-3 text-sm text-[var(--text-muted)]">
          <div class="flex items-center justify-between">
            <span>Teams ready</span>
            <span class="status-chip status-chip--success">6 of 8</span>
          </div>
          <div class="flex items-center justify-between">
            <span>Open slots</span>
            <span class="status-chip">7</span>
          </div>
        </div>
      </Panel>
    </div>
  {/snippet}
</Story>
