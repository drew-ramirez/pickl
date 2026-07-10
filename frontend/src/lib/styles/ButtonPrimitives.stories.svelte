<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';

  const { Story } = defineMeta({
    title: 'Design System/Button Primitives',
  });
</script>

<script lang="ts">
  import Settings from '@lucide/svelte/icons/settings';

  const variants = [
    { label: 'Primary', className: '' },
    { label: 'Secondary', className: 'ui-button--secondary' },
    { label: 'Ghost', className: 'ui-button--ghost' },
    { label: 'Success', className: 'ui-button--success' },
    { label: 'Danger', className: 'ui-button--danger' },
  ];

  const sizes = [
    { label: 'Default', className: '' },
    { label: 'Small', className: 'ui-button--sm' },
    { label: 'Extra small', className: 'ui-button--xs' },
  ];
</script>

<Story name="Variants and states">
  <div class="grid w-[min(48rem,calc(100vw-2rem))] gap-6">
    {#each sizes as size}
      <section class="grid gap-3">
        <h2 class="text-sm font-semibold text-[var(--text-default)]">
          {size.label}
        </h2>
        <div class="flex flex-wrap items-center gap-3">
          {#each variants as variant}
            <button
              type="button"
              class={`ui-button ${variant.className} ${size.className}`}
            >
              {variant.label}
            </button>
          {/each}
        </div>
      </section>
    {/each}

    <section class="grid gap-3">
      <h2 class="text-sm font-semibold text-[var(--text-default)]">States</h2>
      <div class="flex flex-wrap items-center gap-3">
        <a
          href="#current-page"
          class="ui-button ui-button--secondary ui-button--xs"
          aria-current="page"
        >
          Current page
        </a>
        <a
          href="#disabled-link"
          class="ui-button ui-button--secondary ui-button--sm"
          aria-disabled="true"
        >
          Disabled link
        </a>
        <button type="button" class="ui-button ui-button--sm" disabled>
          Disabled button
        </button>
      </div>
    </section>

    <section class="grid gap-3">
      <h2 class="text-sm font-semibold text-[var(--text-default)]">
        Icon controls
      </h2>
      <div class="flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="ui-button ui-button--secondary ui-button--icon"
          aria-label="Collection settings"
        >
          <Settings size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          class="ui-button ui-button--ghost ui-button--icon ui-button--sm"
          aria-label="Compact collection settings"
        >
          <Settings size={14} aria-hidden="true" />
        </button>
      </div>
    </section>
  </div>
</Story>
