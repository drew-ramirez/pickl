<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import Notice from './Notice.svelte';

  const { Story } = defineMeta({
    title: 'System/Notice',
    component: Notice,
    tags: ['autodocs'],
  });
</script>

<Story name="Tones">
  <div class="grid w-[min(42rem,calc(100vw-2rem))] gap-3">
    <Notice tone="info" title="Parser queued">
      The screenshots will continue processing in the background.
    </Notice>
    <Notice tone="success" title="Collection saved">
      The latest game is now available on the dashboard.
    </Notice>
    <Notice tone="warning" title="Pick'Em closes soon">
      Submit predictions before the tournament lock time.
    </Notice>
    <Notice tone="danger" title="Upload failed" role="alert">
      Check the selected screenshots and try again.
      {#snippet actions()}
        <button
          type="button"
          class="ui-button ui-button--secondary ui-button--sm"
        >
          Retry
        </button>
      {/snippet}
    </Notice>
  </div>
</Story>
