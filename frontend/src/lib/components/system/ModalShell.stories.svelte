<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import ModalShell from './ModalShell.svelte';

  const { Story } = defineMeta({
    title: 'System/ModalShell',
    component: ModalShell,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const noop = () => {};
</script>

<Story
  name="Open"
  args={{
    open: true,
    title: 'Confirm publish',
    description: 'Publishing locks the current bracket seed order.',
    onClose: noop,
    initialFocus: '#publish-bracket',
  }}
>
  {#snippet template(args)}
    <ModalShell {...args}>
      <p class="text-sm leading-6 text-[var(--text-muted)]">
        The bracket will become visible to all collection viewers.
      </p>
      {#snippet actions()}
        <button type="button" class="ui-button ui-button--ghost">Cancel</button>
        <button id="publish-bracket" type="button" class="ui-button">
          Publish
        </button>
      {/snippet}
    </ModalShell>
  {/snippet}
</Story>
