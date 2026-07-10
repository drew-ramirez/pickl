<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import Notice from '$lib/components/system/Notice.svelte';
  import type { CollectionTheme } from '$lib/types/collection-theme';
  import AppearanceDashboardPreview from './_components/AppearanceDashboardPreview.svelte';
  import CollectionBackgroundPickerModal from './_components/CollectionBackgroundPickerModal.svelte';
  import type { PageData } from './$types';

  const props = $props<{ data: PageData }>();
  let collectionTheme = $state<CollectionTheme | null>(
    props.data.collectionTheme ?? null,
  );
  let modalOpen = $state(false);
  let saveError = $state<string | null>(null);
  let pickerPreloadStarted = false;
  const collectionName = $derived(
    props.data.collectionName ?? props.data.collectionId,
  );

  function preloadBackgroundPicker() {
    if (pickerPreloadStarted) return;
    pickerPreloadStarted = true;
    void fetch('/api/riot/champions').catch(() => {
      pickerPreloadStarted = false;
    });
  }

  function openBackgroundPicker() {
    preloadBackgroundPicker();
    modalOpen = true;
  }

  async function saveTheme(theme: CollectionTheme) {
    saveError = null;
    const response = await fetch(
      `/api/collections/${encodeURIComponent(props.data.collectionId)}/theme`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(theme),
      },
    );
    const body = await response.json();
    if (!response.ok) {
      throw new Error(body?.error ?? 'Failed to save collection appearance.');
    }
    collectionTheme = body?.data?.collectionTheme ?? theme;
    await invalidateAll();
  }
</script>

<section class="ui-panel overflow-hidden">
  <div class="section-header border-b border-[var(--border-default)] px-5 py-4">
    <p class="accent-title text-sm">Collection Appearance</p>
    <p class="mt-1 text-sm text-[var(--text-muted)]">
      Choose League skin art for the dashboard hero and ambient background.
    </p>
  </div>

  <div class="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(24rem,32rem)]">
    <div>
      <h2 class="text-xl font-semibold text-[var(--text-default)]">
        {collectionTheme ? collectionTheme.skinName : 'Default dashboard'}
      </h2>
      <p class="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
        The selected art is used as subdued grayscale atmosphere behind the
        dashboard shell, with dark overlays for readability.
      </p>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="ui-button"
          onpointerenter={preloadBackgroundPicker}
          onfocus={preloadBackgroundPicker}
          onclick={openBackgroundPicker}
        >
          Change Background Art
        </button>
        {#if saveError}
          <Notice tone="danger" role="alert" class="min-w-0 flex-1">
            {saveError}
          </Notice>
        {/if}
      </div>
    </div>

    <AppearanceDashboardPreview {collectionName} theme={collectionTheme} />
  </div>
</section>

<CollectionBackgroundPickerModal
  open={modalOpen}
  currentTheme={collectionTheme}
  onClose={() => {
    modalOpen = false;
  }}
  onSave={async (theme) => {
    try {
      await saveTheme(theme);
      modalOpen = false;
    } catch (error) {
      saveError =
        error instanceof Error
          ? error.message
          : 'Failed to save collection appearance.';
      throw error;
    }
  }}
/>
