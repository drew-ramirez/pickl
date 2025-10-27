<script lang="ts">
  import type { Champion } from '$lib/data/champions';
  import type { CrystalBallQuestionTemplate } from '$lib/types/pickems';
  import type { CrystalAnswerState, GenericOption } from '$lib/utils/pickems';

  const {
    activeQuestion,
    modalAnswer,
    readOptions,
    toggleModalOption,
    closeModal,
    picker,
    championCatalog = [],
    playerCatalog = [],
    teamCatalog = []
  } = $props<{
    activeQuestion: CrystalBallQuestionTemplate;
    modalAnswer: CrystalAnswerState;
    readOptions: (q: CrystalBallQuestionTemplate) => GenericOption[];
    toggleModalOption: (id: string) => void;
    closeModal: () => void;
    picker: 'champion' | 'player' | 'team' | 'options' | null;
    championCatalog?: { alias: string; displayName: string }[];
    playerCatalog?: Array<[string, { gameName: string; profileIconId: number }]>;
    teamCatalog?: { id: number; name: string; logo: string }[];
  }>();

  // local UI
  let search = $state('');

  const options = $derived(readOptions?.(activeQuestion) ?? []);
  const filteredChamps = $derived(
    championCatalog.filter((champ: Champion) =>
      (champ.displayName + ' ' + champ.alias).toLowerCase().includes(search.toLowerCase())
    )
  );
  const filteredPlayers = $derived(
    playerCatalog.filter(
      ([, player]: [string, { gameName: string; profileIconId: number }]) =>
        player.gameName.toLowerCase().includes(search.toLowerCase())
    )
  );
  const filteredTeams = $derived(
    teamCatalog.filter((team: { id: number; name: string; logo: string }) =>
      team.name.toLowerCase().includes(search.toLowerCase())
    )
  );
  const filteredOptions = $derived(
    options.filter((option: GenericOption) =>
      (option.label ?? option.id).toLowerCase().includes(search.toLowerCase())
    )
  );

  const ddVersion = '15.1.1';
  const cdragonSquare = (alias: string) =>
    `https://cdn.communitydragon.org/latest/champion/${alias.toLowerCase()}/square`;
  const ddragonProfile = (id: number) =>
    `https://ddragon.leagueoflegends.com/cdn/${ddVersion}/img/profileicon/${id}.png`;

  let previewIds = $state<string[]>(modalAnswer?.answerIds ?? []);
  let lastAnswerKey = '';

  $effect(() => {
    const key = JSON.stringify(modalAnswer?.answerIds ?? []);
    if (key !== lastAnswerKey) {
      previewIds = [...(modalAnswer?.answerIds ?? [])];
      lastAnswerKey = key;
    }
  });

  const resolveLabel = (id: string): string => {
    if (picker === 'champion') {
      const champ = championCatalog.find(
        (c: Champion) => c.alias === id || c.displayName === id
      );
      return champ?.displayName ?? id;
    }

    if (picker === 'player') {
      const entry = playerCatalog.find(
        ([key]: [string, { gameName: string; profileIconId: number }]) => key === id
      );
      return entry?.[1].gameName ?? id;
    }

    if (picker === 'team') {
      const team = teamCatalog.find(
        (t: { id: number; name: string; logo: string }) => String(t.id) === id
      );
      return team?.name ?? id;
    }

    const opts = readOptions?.(activeQuestion) ?? [];
    return opts.find((o: GenericOption) => o.id === id)?.label ?? id;
  };

  const getCurrentSummary = () => {
    if (previewIds.length > 0) return previewIds.map(resolveLabel).join(', ');
    if (modalAnswer?.customAnswer !== null && modalAnswer?.customAnswer !== undefined) {
      return String(modalAnswer.customAnswer);
    }
    return 'No selection yet';
  };

  const isSelected = (id: string) => previewIds.includes(id);

  const applyPreview = (id: string) => {
    if (activeQuestion?.answerFormat === 'single-choice') {
      previewIds = [id];
      return;
    }

    previewIds = previewIds.includes(id)
      ? previewIds.filter((existing) => existing !== id)
      : [...previewIds, id];
  };

  const pick = (id: string) => {
    applyPreview(id);
    toggleModalOption(id);
  };

  const handleBackdropClick = (event: MouseEvent) => {
    if (event.target === event.currentTarget) closeModal();
  };

  const handleBackdropKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      closeModal();
    }
  };

  const handleDialogPointerDown = (event: PointerEvent) => {
    event.stopPropagation();
  };
</script>

<div
  class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-3"
  onclick={handleBackdropClick}
  onkeydown={handleBackdropKeydown}
  role="button"
  tabindex="0"
  aria-label="Close prediction picker"
>
  <!-- smaller max width -->
  <div
    class="w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-[0_30px_70px_rgba(10,12,28,0.7)]"

    onpointerdown={handleDialogPointerDown}
    role="dialog" tabindex="-1"
    aria-modal="true"
  >
    <header class="space-y-1">
      <p class="text-[10px] tracking-[0.3em] text-slate-500 uppercase">Prediction</p>
      <h3 class="text-xl font-semibold text-slate-100">{activeQuestion.prompt}</h3>
      {#if activeQuestion.subtitle}
        <p class="text-xs text-slate-400">{activeQuestion.subtitle}</p>
      {/if}
    </header>

    <!-- search -->
    <div class="mt-3">
      <label class="relative block">
        <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l3.817 3.817a1 1 0 01-1.414 1.414l-3.817-3.817A6 6 0 012 8z" clip-rule="evenodd"/></svg>
        </span>
        <input
          class="w-full rounded-md border border-slate-800 bg-slate-950 pl-9 pr-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/40 focus:outline-none"
          placeholder="Search…"
          bind:value={search}
        />
      </label>
    </div>
    <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
      <span class="uppercase tracking-[0.3em] text-slate-500">Current</span>
      <span class="rounded-full border border-slate-800 bg-slate-950 px-2 py-0.5 text-slate-200">
        {getCurrentSummary()}
      </span>
    </div>

    <!-- SCROLLABLE body -->
    <div class="mt-4 max-h-[65vh] overflow-y-auto pr-1">
      {#if picker === 'champion'}
        <div class="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-2">
          {#each filteredChamps as c}
            <button
              type="button"
              class={`flex flex-col items-center rounded-lg border p-2 transition ${
                isSelected(c.alias)
                  ? 'border-indigo-500/60 bg-indigo-500/20'
                  : 'border-slate-800 bg-slate-950 hover:border-indigo-400 hover:bg-indigo-500/15'
              }`}
              onclick={() => pick(c.alias)}
            >
              <img class="h-14 w-14 rounded-md object-cover" src={cdragonSquare(c.alias)} alt={c.displayName} loading="lazy" decoding="async" />
              <span class="mt-1 w-16 truncate text-[11px] text-slate-200 text-center">{c.displayName}</span>
              {#if isSelected(c.alias)}
                <span class="mt-0.5 text-[10px] uppercase tracking-wide text-emerald-300">Selected</span>
              {/if}
            </button>
          {/each}
        </div>

      {:else if picker === 'player'}
        <div class="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-2">
          {#each filteredPlayers as [key, p]}
            <button
              type="button"
              class={`flex flex-col items-center rounded-lg border p-2 transition ${
                isSelected(key)
                  ? 'border-indigo-500/60 bg-indigo-500/20'
                  : 'border-slate-800 bg-slate-950 hover:border-indigo-400 hover:bg-indigo-500/15'
              }`}
              onclick={() => pick(key)}
            >
              <img class="h-14 w-14 rounded-full object-cover" src={ddragonProfile(p.profileIconId)} alt={p.gameName} loading="lazy" decoding="async" />
              <span class="mt-1 w-20 truncate text-[11px] text-slate-200 text-center">{p.gameName}</span>
              {#if isSelected(key)}
                <span class="mt-0.5 text-[10px] uppercase tracking-wide text-emerald-300">Selected</span>
              {/if}
            </button>
          {/each}
        </div>

      {:else if picker === 'team'}
        <div class="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 gap-2">
          {#each filteredTeams as t}
            <button
              type="button"
              class={`flex flex-col items-center rounded-lg border p-2 transition ${
                isSelected(String(t.id))
                  ? 'border-indigo-500/60 bg-indigo-500/20'
                  : 'border-slate-800 bg-slate-950 hover:border-indigo-400 hover:bg-indigo-500/15'
              }`}
              onclick={() => pick(String(t.id))}
            >
              <img class="h-14 w-14 rounded-md object-cover" src={t.logo} alt={t.name} loading="lazy" decoding="async" />
              <span class="mt-1 w-20 truncate text-[11px] text-slate-200 text-center">{t.name}</span>
              {#if isSelected(String(t.id))}
                <span class="mt-0.5 text-[10px] uppercase tracking-wide text-emerald-300">Selected</span>
              {/if}
            </button>
          {/each}
        </div>

      {:else}
        <!-- generic options -->
        <div class="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2">
          {#each filteredOptions as o}
            <button
              type="button"
              class={`flex flex-col items-center rounded-lg border p-2 transition ${
                isSelected(o.id)
                  ? 'border-indigo-500/60 bg-indigo-500/20'
                  : 'border-slate-800 bg-slate-950 hover:border-indigo-400 hover:bg-indigo-500/15'
              }`}
              onclick={() => pick(o.id)}
            >
              {#if o.imageUrl}
                <img class="h-14 w-14 rounded-md object-cover" src={o.imageUrl} alt={o.label} loading="lazy" decoding="async" />
              {:else}
                <div class="flex h-14 w-14 items-center justify-center rounded-md bg-slate-800/50 text-[11px] text-slate-300 text-center">
                  {o.label}
                </div>
              {/if}
              <span class="mt-1 w-20 truncate text-[11px] text-slate-200 text-center">{o.label}</span>
              {#if isSelected(o.id)}
                <span class="mt-0.5 text-[10px] uppercase tracking-wide text-emerald-300">Selected</span>
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <footer class="mt-5 flex justify-end">
      <button
        type="button"
        class="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
        onclick={closeModal}
      >
        Exit
      </button>
    </footer>
  </div>
</div>
