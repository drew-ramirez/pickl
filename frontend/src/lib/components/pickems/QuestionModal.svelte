<script lang="ts">
  import type { CrystalBallQuestionTemplate } from '$lib/types/pickems';
  import type { CrystalAnswerState, GenericOption } from '$lib/utils/pickems';

  export let activeQuestion: CrystalBallQuestionTemplate;
  export let modalAnswer: CrystalAnswerState;
  export let modalError: string | null;
  export let readOptions: (q: CrystalBallQuestionTemplate) => GenericOption[];
  export let toggleModalOption: (id: string) => void;
  export let updateModalCustomAnswer: (v: string) => void;
  export let clearModalSelection: () => void;
  export let closeModal: () => void;
  export let confirmModalSelection: () => void;
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4">
  <div class="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-[0_30px_70px_rgba(10,12,28,0.7)]">
    <header class="space-y-2">
      <p class="text-xs tracking-[0.3em] text-slate-500 uppercase">Prediction</p>
      <h3 class="text-2xl font-semibold text-slate-100">{activeQuestion.prompt}</h3>
      {#if activeQuestion.subtitle}
        <p class="text-sm text-slate-400">{activeQuestion.subtitle}</p>
      {/if}
    </header>

    <div class="mt-4 space-y-6 text-sm">
      {#if activeQuestion.options && activeQuestion.options.length}
        <div class="space-y-3">
          <p class="text-xs tracking-wide text-slate-500 uppercase">Select an option</p>
          <div class="grid gap-3 sm:grid-cols-2">
            {#each readOptions(activeQuestion) as option}
              <button
                type="button"
                class={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition hover:border-indigo-400 hover:bg-indigo-500/15 ${
                  modalAnswer.answerIds?.includes(option.id)
                    ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-100'
                    : 'border-slate-800/70 bg-slate-950 text-slate-200'
                }`}
                onclick={() => toggleModalOption(option.id)}
              >
                <span>{option.label}</span>
                {#if modalAnswer.answerIds?.includes(option.id)}
                  <span class="text-xs tracking-wide text-emerald-300 uppercase">Selected</span>
                {/if}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if activeQuestion.allowCustomAnswer || activeQuestion.answerFormat === 'numeric' || activeQuestion.answerFormat === 'text'}
        <div class="space-y-2">
          <p class="text-xs tracking-wide text-slate-500 uppercase">
            {activeQuestion.answerFormat === 'numeric' ? 'Enter a number' : 'Custom prediction'}
          </p>
          <input
            type={activeQuestion.answerFormat === 'numeric' ? 'number' : 'text'}
            class="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/40 focus:outline-none"
            value={typeof modalAnswer.customAnswer === 'number'
              ? (modalAnswer.customAnswer ?? '')
              : ((modalAnswer.customAnswer as string | null) ?? '')}
            oninput={(e) => updateModalCustomAnswer(e.currentTarget.value)}
            placeholder={activeQuestion.answerFormat === 'numeric' ? 'Enter a number' : 'Type your answer'}
          />
        </div>
      {/if}

      {#if modalError}
        <div class="rounded-lg border border-red-500/60 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {modalError}
        </div>
      {/if}
    </div>

    <footer class="mt-6 flex flex-wrap justify-between gap-3">
      <button
        type="button"
        class="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
        onclick={clearModalSelection}
      >
        Clear selection
      </button>
      <div class="flex gap-2">
        <button
          type="button"
          class="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
          onclick={closeModal}
        >
          Cancel
        </button>
        <button
          type="button"
          class="rounded-md border border-emerald-500/60 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
          onclick={confirmModalSelection}
        >
          Save selection
        </button>
      </div>
    </footer>
  </div>
</div>
