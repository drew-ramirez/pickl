<script lang="ts">
  // presentational component; i keep it dumb
  import type {
    CrystalBallQuestionTemplate,
    CrystalBallSectionTemplate
  } from '$lib/types/pickems';

  export let section: CrystalBallSectionTemplate;
  export let getQuestionSummary: (q: CrystalBallQuestionTemplate) => string;
  export let canEdit: boolean;
  export let onOpenQuestion: (q: CrystalBallQuestionTemplate) => void;

  // artwork map from parent: questionId -> url | null
  export let questionArtwork: Map<string, string | null>;

  // local handler to keep template clean
  const open = (question: CrystalBallQuestionTemplate) => {
    if (!canEdit) return;
    onOpenQuestion?.(question);
  };

  const hasPick = (q: CrystalBallQuestionTemplate) =>
    getQuestionSummary(q) !== 'No prediction yet';
</script>

<section class="space-y-5">
  <header>
    <h3 class="text-xl font-semibold text-slate-100">{section.title}</h3>
    {#if section.description}
      <p class="text-sm text-slate-400">{section.description}</p>
    {/if}
  </header>

  <!--
    keep all cards the same height so buttons align across the row
  -->
  <div class="grid gap-6 auto-rows-[378px] lg:grid-cols-5">
    {#each section.questions ?? [] as question}
      <article
        class="h-[378px] rounded-2xl border border-slate-900/70 bg-slate-900/40 p-4 shadow-[0_12px_35px_rgba(10,12,28,0.45)]"
      >
        <div class="grid h-full grid-rows-[144px_1fr_auto] gap-3">
          <!-- image row (fixed 256x144 banner at any card width) -->
          <div class="relative overflow-hidden rounded-xl">
            {#if questionArtwork.get(question.questionId)}
              <img
                src={questionArtwork.get(question.questionId)!}
                alt=""
                width="256"
                height="144"
                class="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
                fetchpriority="low"
              />
              <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent"></div>

              {#if hasPick(question)}
                <!-- small label over the image -->
                <div
                  class="absolute bottom-2 left-2 right-2 rounded-md bg-slate-950/70 px-2 py-1 text-center text-[11px] font-extrabold tracking-wider text-slate-100"
                >
                  {getQuestionSummary(question)}
                </div>
              {/if}
            {:else}
              <div class="absolute inset-0 rounded-xl bg-gradient-to-br from-slate-800/60 via-slate-900/60 to-slate-950/80"></div>
            {/if}
          </div>

          <!-- body row -->
          <div class="space-y-2">
            <p class="text-sm font-semibold text-slate-100 h-[44px] overflow-hidden">
              {question.prompt}
            </p>

            <div class="flex items-center gap-2 text-xs text-slate-400">
              <span
                class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-emerald-200"
              >
                {question.points ?? 0} pts
              </span>
              
            </div>
          </div>

          <!-- actions row  -->
          <div class="mt-1">
            <button
              type="button"
              class="w-full rounded-md border border-indigo-500/50 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-100 transition hover:border-indigo-400 hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/40 disabled:text-slate-500"
              on:click={() => open(question)}
              disabled={!canEdit}
            >
              {canEdit ? (hasPick(question) ? 'Change pick' : 'Make selection') : 'Sign in to pick'}
            </button>
          </div>
        </div>
      </article>
    {/each}
  </div>
</section>
