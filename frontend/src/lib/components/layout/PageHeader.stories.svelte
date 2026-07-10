<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import PageHeader from './PageHeader.svelte';

  const { Story } = defineMeta({
    title: 'Layout/PageHeader',
    component: PageHeader,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Default"
  args={{
    title: 'TCS Invitational',
    description:
      'Tournament operations dashboard for match review, pickems, and live bracket updates.',
    status: { label: 'Live', tone: 'success' },
  }}
>
  {#snippet template(args)}
    <div class="w-[min(56rem,calc(100vw-2rem))]">
      <PageHeader {...args}>
        {#snippet actions()}
          <button type="button" class="ui-button">Publish</button>
          <button type="button" class="ui-button ui-button--ghost"
            >Export</button
          >
        {/snippet}
      </PageHeader>
    </div>
  {/snippet}
</Story>
