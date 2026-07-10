<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';

  const { Story } = defineMeta({
    title: 'Design System/Tokens',
  });
</script>

<script lang="ts">
  const colorTokens = [
    '--surface-page',
    '--surface-panel',
    '--surface-card',
    '--color-accent',
    '--color-success',
    '--color-danger',
    '--color-info',
    '--color-warning',
  ];
</script>

<Story name="Color Tokens">
  {#snippet template()}
    <div class="grid w-[min(44rem,calc(100vw-2rem))] gap-3 md:grid-cols-2">
      {#each colorTokens as token}
        <div class="surface-card flex items-center gap-3 p-3">
          <span
            class="h-10 w-10 rounded-[var(--radius-md)] border border-[var(--border-default)]"
            style={`background: var(${token})`}
          ></span>
          <span class="font-mono text-xs text-[var(--text-muted)]">{token}</span
          >
        </div>
      {/each}
    </div>
  {/snippet}
</Story>
