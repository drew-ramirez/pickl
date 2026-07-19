<script lang="ts">
  import Notice from '$lib/components/system/Notice.svelte';
  import type { PageData } from './$types';

  const p = $props<{ data: PageData; form?: { message?: string } }>();
</script>

<section class="mx-auto grid max-w-2xl gap-5 px-4 py-12 md:px-6">
  <header class="space-y-2">
    <p
      class="text-xs font-semibold tracking-wide text-[var(--text-subtle)] uppercase"
    >
      Discord integration
    </p>
    <h1 class="text-2xl font-semibold text-[var(--text-default)]">
      Connect this server
    </h1>
    <p class="text-sm text-[var(--text-muted)]">
      Choose the collection this Discord server should use for in-houses and
      profiles.
    </p>
  </header>

  {#if p.form?.message}
    <Notice tone="danger" role="alert">{p.form.message}</Notice>
  {/if}

  {#if p.data.collections.length}
    <form method="POST" class="surface-card grid gap-4 p-5">
      <input type="hidden" name="token" value={p.data.token} />
      <label
        class="grid gap-2 text-sm font-semibold text-[var(--text-default)]"
      >
        Collection
        <select name="collectionId" class="ui-select" required>
          {#each p.data.collections as collection}
            <option value={collection.collectionId}>{collection.name}</option>
          {/each}
        </select>
      </label>
      <label
        class="grid gap-2 text-sm font-semibold text-[var(--text-default)]"
      >
        Default Riot region
        <select name="platformId" class="ui-select" required>
          {#each p.data.platformOptions as option}
            <option
              value={option.value}
              selected={option.value === p.data.defaultPlatformId}
              >{option.label}</option
            >
          {/each}
        </select>
      </label>
      <button type="submit" class="ui-button justify-center">
        Connect Discord server
      </button>
    </form>
  {:else}
    <Notice tone="warning" role="status">
      This Discord account is not an admin of any collection.
    </Notice>
  {/if}
</section>
