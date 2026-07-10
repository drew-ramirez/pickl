<script module lang="ts">
  import type {
    ChampionOption as CachedChampionOption,
    SkinOption as CachedSkinOption,
  } from './background-picker/types';

  let cachedChampions: CachedChampionOption[] | null = null;
  const cachedSkins = new Map<number, CachedSkinOption[]>();
</script>

<script lang="ts">
  import ModalShell from '$lib/components/system/ModalShell.svelte';
  import Notice from '$lib/components/system/Notice.svelte';
  import {
    resolveCollectionThemeImages,
    treatmentForArtMode,
    type CollectionArtMode,
    type CollectionTheme,
  } from '$lib/types/collection-theme';
  import ArtStylePickerStep from './background-picker/ArtStylePickerStep.svelte';
  import ChampionPickerStep from './background-picker/ChampionPickerStep.svelte';
  import SkinPickerStep from './background-picker/SkinPickerStep.svelte';
  import type { ChampionOption, SkinOption } from './background-picker/types';

  const props = $props<{
    open: boolean;
    currentTheme: CollectionTheme | null;
    onClose: () => void;
    onSave: (theme: CollectionTheme) => Promise<void> | void;
  }>();

  const open = $derived(props.open);
  const currentTheme = $derived(props.currentTheme);
  const onClose = $derived(props.onClose);
  const onSave = $derived(props.onSave);

  let champions = $state<ChampionOption[]>(cachedChampions ?? []);
  let skins = $state<SkinOption[]>([]);
  let search = $state('');
  let selectedChampion = $state<ChampionOption | null>(null);
  let selectedSkin = $state<SkinOption | null>(null);
  let artMode = $state<CollectionArtMode>('full-scene');
  let loadingChampions = $state(false);
  let loadingSkins = $state(false);
  let saving = $state(false);
  let errorMessage = $state<string | null>(null);
  let initializedForOpen = $state(false);

  const step = $derived(!selectedChampion ? 1 : !selectedSkin ? 2 : 3);
  const filteredChampions = $derived(
    champions.filter((champion) => {
      const query = search.trim().toLowerCase();
      if (!query) return true;
      return (
        champion.name.toLowerCase().includes(query) ||
        champion.alias.toLowerCase().includes(query)
      );
    }),
  );
  const previewTheme = $derived(
    selectedChampion && selectedSkin
      ? buildTheme(selectedChampion, selectedSkin, artMode)
      : null,
  );

  $effect(() => {
    if (!open) {
      initializedForOpen = false;
      return;
    }
    if (!initializedForOpen) {
      artMode = currentTheme?.artMode ?? 'full-scene';
      initializedForOpen = true;
    }
    if (!champions.length && !loadingChampions) {
      void loadChampions();
    }
  });

  async function loadChampions() {
    if (cachedChampions) {
      champions = cachedChampions;
      return;
    }
    loadingChampions = true;
    errorMessage = null;
    try {
      const response = await fetch('/api/riot/champions');
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body?.error ?? 'Failed to load champions.');
      }
      cachedChampions = body?.data ?? [];
      champions = cachedChampions ?? [];
    } catch (error) {
      errorMessage =
        error instanceof Error ? error.message : 'Failed to load champions.';
    } finally {
      loadingChampions = false;
    }
  }

  async function chooseChampion(champion: ChampionOption) {
    selectedChampion = champion;
    selectedSkin = null;
    skins = [];
    errorMessage = null;
    const cached = cachedSkins.get(champion.id);
    if (cached) {
      skins = cached;
      return;
    }

    loadingSkins = true;
    try {
      const response = await fetch(`/api/riot/champions/${champion.id}/skins`);
      const body = await response.json();
      if (!response.ok) {
        throw new Error(
          body?.message ?? body?.error ?? 'Failed to load skins.',
        );
      }
      const loaded = body?.data?.skins ?? [];
      cachedSkins.set(champion.id, loaded);
      skins = loaded;
    } catch (error) {
      errorMessage =
        error instanceof Error ? error.message : 'Failed to load skins.';
    } finally {
      loadingSkins = false;
    }
  }

  function buildTheme(
    champion: ChampionOption,
    skin: SkinOption,
    mode: CollectionArtMode,
  ): CollectionTheme | null {
    const centeredSplashUrl = skin.centeredSplashUrl;
    const uncenteredSplashUrl = skin.uncenteredSplashUrl;
    const tileUrl = skin.tileUrl;
    const { heroImageUrl, ambientImageUrl } = resolveCollectionThemeImages({
      artMode: mode,
      centeredSplashUrl,
      uncenteredSplashUrl,
      tileUrl,
    });
    if (!heroImageUrl || !ambientImageUrl) return null;

    return {
      championId: champion.id,
      championAlias: champion.alias,
      championName: champion.name,
      skinId: skin.id,
      skinName: skin.name,
      artMode: mode,
      centeredSplashUrl,
      uncenteredSplashUrl,
      tileUrl,
      loadScreenUrl: skin.loadScreenUrl,
      heroImageUrl,
      ambientImageUrl,
      ambientTreatment: treatmentForArtMode(mode),
      ambientGrayscale: true,
      ambientOpacity: 0.38,
      heroPosition: mode === 'centered' ? 'center 30%' : 'center 36%',
      ambientPosition: 'center',
    };
  }

  async function save() {
    if (!previewTheme || saving) return;
    saving = true;
    errorMessage = null;
    try {
      await onSave(previewTheme);
    } catch (error) {
      errorMessage =
        error instanceof Error
          ? error.message
          : 'Failed to save collection appearance.';
    } finally {
      saving = false;
    }
  }
</script>

<ModalShell
  {open}
  title="Change Background Art"
  description="Choose a champion skin and art crop for this collection dashboard."
  {onClose}
  initialFocus="input[type='search']"
  class="flex max-h-[calc(100dvh-2rem)] max-w-[64rem] flex-col overflow-hidden"
>
  <div class="space-y-4">
    <div class="flex flex-wrap gap-2" aria-label="Background picker steps">
      {#each ['Champion', 'Skin', 'Art Style'] as label, index}
        <span
          class:active={step === index + 1}
          class="picker-step"
          aria-current={step === index + 1 ? 'step' : undefined}
        >
          {index + 1}
          {label}
        </span>
      {/each}
    </div>

    {#if step === 1}
      <ChampionPickerStep
        champions={filteredChampions}
        {search}
        loading={loadingChampions}
        onSearch={(value) => (search = value)}
        onChoose={chooseChampion}
      />
    {:else if step === 2 && selectedChampion}
      <SkinPickerStep
        champion={selectedChampion}
        {skins}
        loading={loadingSkins}
        onBack={() => (selectedChampion = null)}
        onChoose={(skin) => (selectedSkin = skin)}
      />
    {:else if selectedChampion && selectedSkin}
      <ArtStylePickerStep
        champion={selectedChampion}
        skin={selectedSkin}
        {artMode}
        {previewTheme}
        onBack={() => (selectedSkin = null)}
        onModeChange={(mode) => (artMode = mode)}
      />
    {/if}

    {#if errorMessage}
      <Notice tone="danger" role="alert">{errorMessage}</Notice>
    {/if}
  </div>

  {#snippet actions()}
    <button type="button" class="ui-button ui-button--ghost" onclick={onClose}>
      Cancel
    </button>
    <button
      type="button"
      class="ui-button"
      disabled={!previewTheme || saving}
      onclick={save}
    >
      {saving ? 'Saving...' : 'Use this background'}
    </button>
  {/snippet}
</ModalShell>

<style>
  .picker-step {
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    padding: 0.375rem 0.75rem;
    color: var(--text-muted);
    font-size: 0.75rem;
    font-weight: 650;
  }

  .picker-step.active {
    border-color: var(--color-accent);
    background: var(--surface-accent-muted);
    color: var(--text-default);
  }
</style>
