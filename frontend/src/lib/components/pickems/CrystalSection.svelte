<script lang="ts">
  import type {
    CrystalBallQuestionTemplate,
    CrystalBallSectionTemplate,
  } from '$lib/types/pickems';

  const props = $props<{
    section: CrystalBallSectionTemplate;
    getQuestionSummary: (q: CrystalBallQuestionTemplate) => string;
    canEdit: boolean;
    disabledLabel: string;
    getQuestionArtwork: (q: CrystalBallQuestionTemplate) => string | null;
    onOpenQuestion: (q: CrystalBallQuestionTemplate) => void;
  }>();

  // local state
  let openTipFor = $state<string | null>(null);

  function hasPick(question: CrystalBallQuestionTemplate) {
    return props.getQuestionSummary(question) !== 'No prediction yet';
  }

  function open(question: CrystalBallQuestionTemplate) {
    if (!props.canEdit) return;
    props.onOpenQuestion(question);
  }

  function togglePointsTip(questionId: string, event: MouseEvent) {
    event.stopPropagation();
    openTipFor = openTipFor === questionId ? null : questionId;
  }
</script>

<svelte:window onclick={() => (openTipFor = null)} />

<section class="space-y-5">
  <header>
    <h3 class="text-xl font-semibold text-zinc-100">{props.section.title}</h3>
    {#if props.section.description}
      <p class="text-sm text-zinc-400">{props.section.description}</p>
    {/if}
  </header>

  <div class="grid auto-rows-[378px] gap-6 lg:grid-cols-5">
    {#each props.section.questions ?? [] as question}
      {@const artwork = props.getQuestionArtwork(question)}
      <article class="ui-panel h-[378px]">
        <div class="grid h-full grid-rows-[144px_1fr_auto_auto] gap-3">
          <div class="relative overflow-hidden rounded-lg">
            {#if artwork}
              <img
                src={artwork}
                alt=""
                width="256"
                height="144"
                class="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
                fetchpriority="low"
              />
              <div class="absolute inset-0 bg-zinc-950/70"></div>
            {:else}
              <div class="absolute inset-0 rounded-lg bg-zinc-950/80"></div>
            {/if}

            {#if hasPick(question)}
              <div
                class={`pointer-events-none absolute ${
                  artwork
                    ? 'right-2 bottom-2 left-2 rounded-md bg-zinc-950/70 px-2 py-1 text-center text-[11px] font-semibold text-zinc-100'
                    : 'inset-3 flex items-center justify-center rounded-lg bg-zinc-950/80 px-3 py-4 text-center text-lg font-semibold text-zinc-100'
                }`}
              >
                {props.getQuestionSummary(question)}
              </div>
            {/if}
          </div>

          <div class="space-y-0.5">
            <p
              class="min-h-[32px] overflow-hidden text-sm leading-tight font-semibold text-zinc-100"
            >
              {question.prompt}
            </p>
          </div>

          <div class="relative">
            <div class="mb-1 flex justify-center">
              <button
                type="button"
                class="inline-flex items-center gap-2 rounded-md border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-[13px] font-semibold text-amber-200 transition hover:border-amber-300 hover:bg-amber-400/15"
                aria-haspopup="dialog"
                aria-expanded={openTipFor === question.questionId}
                aria-controls={`points-tip-${question.questionId}`}
                onclick={(e) => togglePointsTip(question.questionId, e)}
              >
                <span>{question.points ?? 0} pts</span>
              </button>
            </div>

            {#if openTipFor === question.questionId}
              <div
                id={`points-tip-${question.questionId}`}
                role="tooltip"
                aria-hidden={openTipFor !== question.questionId}
                tabindex="-1"
                class="absolute bottom-full left-1/2 z-[2002] mb-3 w-64 -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-950 p-4 text-sm text-zinc-50"
                onpointerdown={(e) => e.stopPropagation()}
              >
                <div class="mb-2 text-[13px] font-semibold text-zinc-100">
                  Potential Points
                </div>
                <ul class="space-y-1 text-[12px] text-zinc-300">
                  <li>1st place: {question.points ?? 50} points</li>
                  <li>
                    2nd place: {Math.round((question.points ?? 50) * 0.8)} points
                  </li>
                  <li>
                    3rd place: {Math.round((question.points ?? 50) * 0.6)} points
                  </li>
                  <li>
                    4th place: {Math.round((question.points ?? 50) * 0.4)} points
                  </li>
                  <li>
                    5th place: {Math.round((question.points ?? 50) * 0.2)} points
                  </li>
                </ul>
              </div>
            {/if}

            <div>
              <button
                type="button"
                class="ui-button ui-button--ghost w-full"
                onclick={() => open(question)}
                disabled={!props.canEdit}
              >
                {props.canEdit
                  ? hasPick(question)
                    ? 'Change Pick'
                    : 'Make Selection'
                  : props.disabledLabel}
              </button>
            </div>
          </div>
        </div>
      </article>
    {/each}
  </div>
</section>
