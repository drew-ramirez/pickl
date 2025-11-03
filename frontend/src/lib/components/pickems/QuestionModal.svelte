<script lang="ts">
  import type { Champion } from '$lib/data/champions';
  import type { CrystalBallQuestionTemplate } from '$lib/types/pickems';
  import type { CrystalAnswerState, GenericOption } from '$lib/utils/pickems';

  const props = $props<{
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

  // local ui state
  let search = $state('');

  // derived lists
  const options = $derived(props.readOptions?.(props.activeQuestion) ?? []);
  const filteredChamps = $derived(
    (props.championCatalog ?? []).filter((c: Champion) =>
      (c.displayName + ' ' + c.alias).toLowerCase().includes(search.toLowerCase())
    )
  );
  const filteredPlayers = $derived(
    (props.playerCatalog ?? []).filter(
      ([, p]: [string, { gameName: string; profileIconId: number }]) =>
        p.gameName.toLowerCase().includes(search.toLowerCase())
    )
  );
  const filteredTeams = $derived(
    (props.teamCatalog ?? []).filter((t: { id: number; name: string; logo: string }) =>
      t.name.toLowerCase().includes(search.toLowerCase())
    )
  );
  const filteredOptions = $derived(
    options.filter((o: GenericOption) =>
      (o.label ?? o.id).toLowerCase().includes(search.toLowerCase())
    )
  );

  // assets
  const ddVersion = '15.1.1';
  const cdragonSquare = (alias: string) =>
    `https://cdn.communitydragon.org/latest/champion/${alias.toLowerCase()}/square`;
  const ddragonProfile = (id: number) =>
    `https://ddragon.leagueoflegends.com/cdn/${ddVersion}/img/profileicon/${id}.png`;

  // preview synced to prop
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
        (c: Champion) => c.alias === id || c.displayName === id
      );
      return champ?.displayName ?? id;
    }
    if (props.picker === 'player') {
      const entry = (props.playerCatalog ?? []).find(
        ([key]: [string, { gameName: string; profileIconId: number }]) => key === id
      );
      return entry?.[1].gameName ?? id;
    }
    if (props.picker === 'team') {
      const team = (props.teamCatalog ?? []).find(
        (team: { id: number; name: string; logo: string }) => String(team.id) === id
      );
      return team?.name ?? id;
    }
    const opts = props.readOptions?.(props.activeQuestion) ?? [];
    return opts.find((o: GenericOption) => o.id === id)?.label ?? id;
  }

  function getCurrentSummary() {
    if (previewIds.length > 0) return previewIds.map(resolveLabel).join(', ');
    const ma = props.modalAnswer;
    if (ma?.customAnswer !== null && ma?.customAnswer !== undefined) return String(ma.customAnswer);
    return 'no selection yet';
  }

  const isSelected = (id: string) => previewIds.includes(id);

  function applyPreview(id: string) {
    if (props.activeQuestion?.answerFormat === 'single-choice') {
      previewIds = [id];
      return;
    }
    previewIds = previewIds.includes(id) ? previewIds.filter((x) => x !== id) : [...previewIds, id];
  }

  function pick(id: string) {
    applyPreview(id);
    props.toggleModalOption(id);
  }

  // close helpers
  function handleEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    props.closeModal();
  }
  function onDialogKeydown(event: KeyboardEvent) {
    handleEscape(event);
  }
  function onPanelPointerDown(e: PointerEvent) {
    e.stopPropagation();
  }

  // lock body scroll while open and restore on unmount
  $effect(() => {
    if (typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  });
</script>

<svelte:window onkeydown={handleEscape} />
<!-- no portal; fixed stack so unmount removes the node -->
<div class="fixed inset-0 z-[2000]">
  <!-- backdrop button -->
  <button
    type="button"
    class="fixed inset-0 bg-slate-950/80 backdrop-blur-[1px]"
    aria-label="close prediction picker"
    onclick={() => props.closeModal()}
    onkeydown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        props.closeModal();
      }
    }}
  ></button>

  <!-- dialog -->
  <div
    class="fixed inset-0 grid place-items-center p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pickems-modal-title"
    tabindex="0"
    onkeydown={onDialogKeydown}
  >
    <div
      class="pointer-events-auto w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-[0_30px_70px_rgba(10,12,28,0.7)] z-[2001]"
      onpointerdown={onPanelPointerDown}
    >
      <header class="space-y-1">
        <p class="text-[10px] tracking-[0.3em] text-slate-500 uppercase">prediction</p>
        <h3 id="pickems-modal-title" class="text-xl font-semibold text-slate-100">
          {props.activeQuestion.prompt}
        </h3>
        {#if props.activeQuestion.subtitle}
          <p class="text-xs text-slate-400">{props.activeQuestion.subtitle}</p>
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
            placeholder="search…"
            bind:value={search}
          />
        </label>
      </div>

      <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span class="uppercase tracking-[0.3em] text-slate-500">current</span>
        <span class="rounded-full border border-slate-800 bg-slate-950 px-2 py-0.5 text-slate-200">
          {getCurrentSummary()}
        </span>
      </div>

      <!-- scrollable body -->
      <div class="scrollbar-theme max-h-[62vh] overflow-auto">
        {#if props.picker === 'champion'}
          <div class="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-8">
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
              </button>
            {/each}
          </div>

        {:else if props.picker === 'player'}
          <div class="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-8">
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
                  <span class="mt-0.5 text-[10px] uppercase tracking-wide text-emerald-300">selected</span>
                {/if}
              </button>
            {/each}
          </div>

        {:else if props.picker === 'team'}
          <div class="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-8">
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
                  <span class="mt-0.5 text-[10px] uppercase tracking-wide text-emerald-300">selected</span>
                {/if}
              </button>
            {/each}
          </div>

        {:else}
          <div class="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-6">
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
                  <span class="mt-0.5 text-[10px] uppercase tracking-wide text-emerald-300">selected</span>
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
          onclick={() => props.closeModal()}
        >
          Exit
        </button>
      </footer>
    </div>
  </div>
</div>
