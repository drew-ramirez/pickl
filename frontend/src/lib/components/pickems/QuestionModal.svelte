<script lang="ts">
  import type { Champion } from '$lib/data/champions';
  import type { CrystalBallQuestionTemplate } from '$lib/types/pickems';
  import type { CrystalAnswerState, GenericOption } from '$lib/utils/pickems';
  import {
    getChampionAssetUrl,
    getProfileIconUrl,
  } from '$lib/utils/riot-assets';
  import ModalShell from '$lib/components/system/ModalShell.svelte';

  const props = $props<{
    activeQuestion: CrystalBallQuestionTemplate;
    modalAnswer: CrystalAnswerState;
    readOptions: (q: CrystalBallQuestionTemplate) => GenericOption[];
    toggleModalOption: (id: string) => void;
    closeModal: () => void;
    picker: 'champion' | 'player' | 'team' | 'options' | null;
    championCatalog?: { alias: string; displayName: string }[];
    playerCatalog?: Array<
      [string, { gameName: string; profileIconId: number }]
    >;
    teamCatalog?: { id: string; name: string; logo: string }[];
  }>();

  let search = $state('');

  const options = $derived(props.readOptions?.(props.activeQuestion) ?? []);
  const filteredChamps = $derived(
    (props.championCatalog ?? []).filter((c: Champion) =>
      `${c.displayName} ${c.alias}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ),
  );
  const filteredPlayers = $derived(
    (props.playerCatalog ?? []).filter(
      ([, p]: [string, { gameName: string; profileIconId: number }]) =>
        p.gameName.toLowerCase().includes(search.toLowerCase()),
    ),
  );
  const filteredTeams = $derived(
    (props.teamCatalog ?? []).filter(
      (t: { id: string; name: string; logo: string }) =>
        t.name.toLowerCase().includes(search.toLowerCase()),
    ),
  );
  const filteredOptions = $derived(
    options.filter((o: GenericOption) =>
      (o.label ?? o.id).toLowerCase().includes(search.toLowerCase()),
    ),
  );

  const cdragonSquare = (alias: string) =>
    getChampionAssetUrl(alias.toLowerCase(), 'square') ??
    '/assets/riot/champion/unknown/square';

  let previewIds = $state<string[]>([]);
  let lastAnswerKey = '';

  $effect(() => {
    const ids = props.modalAnswer?.answerIds ?? [];
    const key = JSON.stringify(ids);
    if (key !== lastAnswerKey) {
      previewIds = [...ids];
      lastAnswerKey = key;
    }
  });

  function resolveLabel(id: string): string {
    if (props.picker === 'champion') {
      const champ = (props.championCatalog ?? []).find(
        (c: Champion) => c.alias === id || c.displayName === id,
      );
      return champ?.displayName ?? id;
    }
    if (props.picker === 'player') {
      const entry = (props.playerCatalog ?? []).find(
        ([key]: [string, { gameName: string; profileIconId: number }]) =>
          key === id,
      );
      return entry?.[1].gameName ?? id;
    }
    if (props.picker === 'team') {
      const team = (props.teamCatalog ?? []).find(
        (entry: { id: string; name: string; logo: string }) => entry.id === id,
      );
      return team?.name ?? id;
    }
    const opts = props.readOptions?.(props.activeQuestion) ?? [];
    return opts.find((o: GenericOption) => o.id === id)?.label ?? id;
  }

  const getCurrentSummary = () => {
    if (previewIds.length > 0) return previewIds.map(resolveLabel).join(', ');
    const ma = props.modalAnswer;
    if (ma?.customAnswer !== null && ma?.customAnswer !== undefined)
      return String(ma.customAnswer);
    return 'no selection yet';
  };

  function applyPreview(id: string) {
    if (props.activeQuestion?.answerFormat === 'single-choice') {
      previewIds = [id];
      return;
    }
    previewIds = previewIds.includes(id)
      ? previewIds.filter((x) => x !== id)
      : [...previewIds, id];
  }

  function pick(id: string) {
    applyPreview(id);
    props.toggleModalOption(id);
  }

  function close() {
    props.closeModal();
  }
</script>

<svelte:window
  onkeydown={(event) =>
    event.key === 'Escape' && event.preventDefault() && close()}
/>

<ModalShell title={props.activeQuestion.prompt} open={true} onClose={close}>
  <header class="space-y-1">
    <p class="text-xs text-zinc-500">Prediction</p>
  </header>

  <div class="mt-3">
    <label class="ui-label">
      Search
      <div class="relative">
        <input
          class="ui-input w-full pl-8"
          placeholder="Search options"
          bind:value={search}
        />
        <svg
          xmlns="http://www.w3.org/2000/svg"
          class="absolute top-1/2 left-2 h-4 w-4 -translate-y-1/2 text-zinc-500"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fill-rule="evenodd"
            d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l3.817 3.817a1 1 0 01-1.414 1.414l-3.817-3.817A6 6 0 012 8z"
            clip-rule="evenodd"
          />
        </svg>
      </div>
    </label>
  </div>

  <div class="mt-2 flex items-center gap-2 text-xs text-zinc-400">
    <span>current</span>
    <span
      class="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-zinc-200"
      >{getCurrentSummary()}</span
    >
  </div>

  <div class="mt-3 max-h-[60vh] space-y-2 overflow-auto">
    {#if props.picker === 'champion'}
      <div class="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-8">
        {#each filteredChamps as c}
          <button
            type="button"
            class="ui-button ui-button--ghost flex flex-col items-center"
            onclick={() => pick(c.alias)}
          >
            <img
              class="h-14 w-14 rounded object-cover"
              src={cdragonSquare(c.alias)}
              alt={c.displayName}
              width="56"
              height="56"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
            />
            <span class="mt-1 w-16 truncate text-[11px]">{c.displayName}</span>
          </button>
        {/each}
      </div>
    {:else if props.picker === 'player'}
      <div class="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-8">
        {#each filteredPlayers as [key, p]}
          <button
            type="button"
            class="ui-button ui-button--ghost flex flex-col items-center"
            onclick={() => pick(key)}
          >
            <img
              class="h-14 w-14 rounded-full object-cover"
              src={getProfileIconUrl(p.profileIconId)}
              alt={p.gameName}
              width="56"
              height="56"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
            />
            <span class="mt-1 w-20 truncate text-[11px]">{p.gameName}</span>
          </button>
        {/each}
      </div>
    {:else if props.picker === 'team'}
      <div class="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-8">
        {#each filteredTeams as t}
          <button
            type="button"
            class="ui-button ui-button--ghost flex flex-col items-center"
            onclick={() => pick(t.id)}
          >
            <img
              class="h-14 w-14 rounded object-cover"
              src={t.logo}
              alt={t.name}
              width="56"
              height="56"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
            />
            <span class="mt-1 w-20 truncate text-[11px]">{t.name}</span>
          </button>
        {/each}
      </div>
    {:else}
      <div class="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-6">
        {#each filteredOptions as o}
          <button
            type="button"
            class="ui-button ui-button--ghost flex flex-col items-center"
            onclick={() => pick(o.id)}
          >
            {#if o.imageUrl}
              <img
                class="h-14 w-14 rounded object-cover"
                src={o.imageUrl}
                alt={o.label}
                width="56"
                height="56"
                loading="lazy"
                decoding="async"
                fetchpriority="low"
              />
            {:else}
              <div
                class="flex h-14 w-14 items-center justify-center rounded bg-zinc-900 text-xs text-zinc-300"
              >
                {o.label}
              </div>
            {/if}
            <span class="mt-1 w-20 truncate text-[11px]">{o.label}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <div class="mt-4 flex justify-end">
    <button type="button" class="ui-button ui-button--ghost" onclick={close}
      >Exit</button
    >
  </div>
</ModalShell>
