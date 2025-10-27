<script lang="ts">
  import type { CrystalBallQuestionTemplate } from '$lib/types/pickems';
  import type { CrystalAnswerState, GenericOption } from '$lib/utils/pickems';

  // --- required props from page ---
  export let activeQuestion: CrystalBallQuestionTemplate;
  export let modalAnswer: CrystalAnswerState;
  export let modalError: string | null;
  export let readOptions: (q: CrystalBallQuestionTemplate) => GenericOption[];
  export let toggleModalOption: (id: string) => void;
  export let clearModalSelection: () => void;
  export let closeModal: () => void;
  export let confirmModalSelection: () => void;

  // which grid to render
  export let picker: 'champion' | 'player' | 'team' | 'options' | null = null;

  // catalogs (only used for champ/player/team modes)
  export let championCatalog: { alias: string; displayName: string }[] = [];
  export let playerCatalog: Array<[string, { gameName: string; profileIconId: number }]> = [];
  export let teamCatalog: { id: number; name: string; logo: string }[] = [];

  // local UI
  let search = '';

  $: options = readOptions?.(activeQuestion) ?? [];

  $: filteredChamps =
    championCatalog.filter(c =>
      (c.displayName + ' ' + c.alias).toLowerCase().includes(search.toLowerCase())
    );
  $: filteredPlayers =
    playerCatalog.filter(([, p]) => p.gameName.toLowerCase().includes(search.toLowerCase()));
  $: filteredTeams =
    teamCatalog.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));
  $: filteredOptions =
    options.filter(o => (o.label ?? o.id).toLowerCase().includes(search.toLowerCase()));

  const ddVersion = '15.1.1';
  const cdragonSquare = (alias: string) =>
    `https://cdn.communitydragon.org/latest/champion/${alias.toLowerCase()}/square`;
  const ddragonProfile = (id: number) =>
    `https://ddragon.leagueoflegends.com/cdn/${ddVersion}/img/profileicon/${id}.png`;

  const isSelected = (id: string) => !!(modalAnswer?.answerIds ?? []).includes(id);
  const pick = (id: string) => toggleModalOption(id);
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-3">
  <!-- smaller max width -->
  <div class="w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-[0_30px_70px_rgba(10,12,28,0.7)]">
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
              on:click={() => pick(c.alias)}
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
              on:click={() => pick(key)}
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
              on:click={() => pick(String(t.id))}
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
              on:click={() => pick(o.id)}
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

    {#if modalError}
      <div class="mt-3 rounded-lg border border-red-500/60 bg-red-500/10 px-3 py-2 text-sm text-red-200">
        {modalError}
      </div>
    {/if}

    <footer class="mt-5 flex flex-wrap justify-between gap-2">
      <button
        type="button"
        class="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
        on:click={clearModalSelection}
      >
        Clear selection
      </button>
      <div class="flex gap-2">
        <button
          type="button"
          class="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
          on:click={closeModal}
        >
          Cancel
        </button>
        <button
          type="button"
          class="rounded-md border border-emerald-500/60 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
          on:click={confirmModalSelection}
        >
          Save selection
        </button>
      </div>
    </footer>
  </div>
</div>
