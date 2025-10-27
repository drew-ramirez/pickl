<script lang="ts">
  import type { CrystalBallQuestionTemplate, CrystalBallSectionTemplate } from '$lib/types/pickems';

  export let section: CrystalBallSectionTemplate;
  export let getQuestionSummary: (q: CrystalBallQuestionTemplate) => string;
  export let getQuestionArtwork: (q: CrystalBallQuestionTemplate) => string | null;
  export let canEdit: boolean;
  export let onOpenQuestion: (q: CrystalBallQuestionTemplate) => void;

  const open = (question: CrystalBallQuestionTemplate) => {
    if (!canEdit) return;
    onOpenQuestion?.(question);
  };
</script>

<section class="space-y-5">
  <header>
    <h3 class="text-xl font-semibold text-slate-100">{section.title}</h3>
    {#if section.description}
      <p class="text-sm text-slate-400">{section.description}</p>
    {/if}
  </header>

  <div class="grid gap-6 lg:grid-cols-5">
    {#each section.questions ?? [] as question}
      <div class="flex flex-col gap-4 rounded-2xl border border-slate-900/70 bg-slate-900/40 p-6 shadow-[0_12px_35px_rgba(10,12,28,0.45)]">
        <div class="relative h-36 overflow-hidden rounded-xl bg-gradient-to-br from-slate-800/60 via-slate-900/60 to-slate-950/80">
          {#if getQuestionArtwork(question)}
            <img
              src={getQuestionArtwork(question)!}
              alt=""
              class="h-full w-full object-cover opacity-80"
              loading="lazy"
              decoding="async"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent"></div>
          {:else}
            <div class="absolute inset-0 bg-gradient-to-br from-slate-800/60 via-slate-900/60 to-slate-950/80"></div>
          {/if}
        </div>

        <div class="space-y-3">
          <div class="space-y-1">
            <p class="text-sm font-semibold text-slate-100">{question.prompt}</p>
            {#if question.subtitle}
              <p class="text-xs text-slate-500">{question.subtitle}</p>
            {/if}
          </div>

          <div class="flex items-center gap-2 text-xs text-slate-400">
            <span class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-emerald-200">
              {question.points ?? 0} pts
            </span>
            <span class="rounded-full border border-slate-800/70 bg-slate-900/60 px-3 py-1">
              {getQuestionSummary(question)}
            </span>
          </div>

          <button
            type="button"
            class="inline-flex items-center justify-center rounded-md border border-indigo-500/50 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-100 transition hover:border-indigo-400 hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/40 disabled:text-slate-500"
            on:click={() => open(question)}
            disabled={!canEdit}
          >
            {canEdit ? 'Make selection' : 'Sign in to pick'}
          </button>
        </div>
      </div>
    {/each}
  </div>
</section>
