<script lang="ts">
  import { get } from 'svelte/store';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import type { PageData } from './$types';
  import type {
    CrystalBallQuestionTemplate,
    CrystalBallSectionTemplate,
    SaveUserPickemsInput,
    UserTournamentPickems
  } from '$lib/types/pickems';
  import type { PickemStanding } from '$lib/server/mongo/users-repository';

  import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
  import CrystalSection from '$lib/components/pickems/CrystalSection.svelte';
  import StandingsTable from '$lib/components/pickems/StandingsTable.svelte';
  import QuestionModal from '$lib/components/pickems/QuestionModal.svelte';

  import {
    buildSignature,
    buildInitialCrystalAnswers,
    getQuestionSummary as _getQuestionSummary,
    readOptions,
    modalMeetsRequirements,
    hasSelections as _hasSelections,
    type CrystalAnswerState
  } from '$lib/utils/pickems';

  type GenericOption = { id: string; label: string; imageUrl?: string | null };
  type TournamentInfo = NonNullable<PageData['tournaments']>[number];

  const props = $props<{ data: PageData }>();
  const data = $derived(props.data);

  const tournaments = $derived((data?.tournaments ?? []) as TournamentInfo[]);
  const collectionId = $derived(data.collectionId);
  const canEdit = $derived(Boolean(data.viewer));
  const templateState = $derived(data.template);

  let resolvedPickems = $state<UserTournamentPickems | null>(null);
  let selectedTournamentId = $state<string | null>(null);
  const standings = $derived((data.standings ?? []) as PickemStanding[]);
  let crystalAnswers = $state<Record<string, CrystalAnswerState>>({});
  let crystalVersion = $state(1);
  let dirty = $state(false);
  let isSaving = $state(false);
  let saveError = $state<string | null>(null);
  let saveSuccess = $state(false);
  let currentSignature = $state('');
  let activeQuestion = $state<CrystalBallQuestionTemplate | null>(null);
  let modalAnswer = $state<CrystalAnswerState>({ answerIds: [], customAnswer: null });
  let modalError = $state<string | null>(null);
  let pendingSaveSuccess = false;

  const crystalSections = $derived(
    (templateState?.crystalBall?.sections ?? []) as CrystalBallSectionTemplate[]
  );
  const selectedTournament = $derived(
    selectedTournamentId
      ? (tournaments.find((t) => t.tournamentId === selectedTournamentId) ?? null)
      : null
  );

  $effect(() => {
    const base = data.userPickems ?? null;
    if (resolvedPickems !== base) resolvedPickems = base;

    const nextSelected = data.selectedTournamentId ?? null;
    if (selectedTournamentId !== nextSelected) selectedTournamentId = nextSelected;

    const nextVersion = templateState?.revision ?? resolvedPickems?.crystalBall?.version ?? 1;
    if (crystalVersion !== nextVersion) crystalVersion = nextVersion;
  });

  $effect(() => {
    const signature = buildSignature(selectedTournamentId, templateState, resolvedPickems);
    if (signature !== currentSignature) {
      currentSignature = signature;
      initializeState(resolvedPickems);
      if (pendingSaveSuccess) {
        saveSuccess = true;
        pendingSaveSuccess = false;
      } else {
        saveSuccess = false;
      }
    }
  });

  function initializeState(picks: UserTournamentPickems | null) {
    activeQuestion = null;
    modalError = null;

    if (!templateState) {
      crystalAnswers = {};
      dirty = false;
      saveError = null;
      return;
    }

    crystalAnswers = buildInitialCrystalAnswers(crystalSections, picks);
    dirty = false;
    saveError = null;
  }

  function markDirty() {
    dirty = true;
    saveError = null;
    saveSuccess = false;
  }

  function setCrystalAnswer(
    questionId: string,
    updater: (state: CrystalAnswerState) => CrystalAnswerState
  ) {
    const current = crystalAnswers[questionId] ?? { answerIds: [], customAnswer: null };
    crystalAnswers = { ...crystalAnswers, [questionId]: updater({ ...current }) };
    markDirty();
  }

  // Adapters to the utils that need current state:
  const getQuestionSummary = (q: CrystalBallQuestionTemplate) =>
    _getQuestionSummary(crystalAnswers, q);

  const hasSelections = $derived(_hasSelections(crystalAnswers));

  function openQuestion(question: CrystalBallQuestionTemplate) {
    if (!canEdit) return;
    activeQuestion = question;
    const current = crystalAnswers[question.questionId] ?? { answerIds: [], customAnswer: null };
    modalAnswer = {
      answerIds: [...(current.answerIds ?? [])],
      customAnswer: current.customAnswer ?? null
    };
    modalError = null;
  }

  function closeModal() {
    activeQuestion = null;
    modalAnswer = { answerIds: [], customAnswer: null };
    modalError = null;
  }

  function toggleModalOption(optionId: string) {
    if (!activeQuestion) return;
    const current = modalAnswer.answerIds ?? [];

    if (activeQuestion.answerFormat === 'single-choice') {
      modalAnswer = { ...modalAnswer, answerIds: current.includes(optionId) ? [] : [optionId] };
      return;
    }

    modalAnswer = current.includes(optionId)
      ? { ...modalAnswer, answerIds: current.filter((id) => id !== optionId) }
      : { ...modalAnswer, answerIds: [...current, optionId] };
  }

  function updateModalCustomAnswer(value: string) {
    if (!activeQuestion) return;
    const trimmed = value.trim();

    if (activeQuestion.answerFormat === 'numeric') {
      const numericValue = trimmed.length ? Number(trimmed) : null;
      modalAnswer = {
        ...modalAnswer,
        customAnswer: numericValue !== null && Number.isFinite(numericValue) ? numericValue : null
      };
    } else {
      modalAnswer = { ...modalAnswer, customAnswer: trimmed.length ? trimmed : null };
    }
  }

  function clearModalSelection() {
    modalAnswer = { answerIds: [], customAnswer: null };
    modalError = null;
  }

  function confirmModalSelection() {
    if (!activeQuestion) return;
    const q = activeQuestion;

    if (!modalMeetsRequirements(q, modalAnswer)) {
      modalError = 'Please complete your selection before saving.';
      return;
    }

    setCrystalAnswer(q.questionId, () => ({
      answerIds: [...(modalAnswer.answerIds ?? [])],
      customAnswer:
        modalAnswer.customAnswer !== undefined && modalAnswer.customAnswer !== null
          ? modalAnswer.customAnswer
          : null
    }));

    closeModal();
  }

  const gotoTournament = async (tournamentId: string | null) => {
    selectedTournamentId = tournamentId;
    const current = get(page);
    const searchParams = new URLSearchParams(current.url.search);

    if (tournamentId) searchParams.set('tournamentId', tournamentId);
    else searchParams.delete('tournamentId');

    const query = searchParams.toString();
    const target = `${current.url.pathname}${query.length ? `?${query}` : ''}`;
    await goto(target, { replaceState: true });
  };

  function buildPayload(): SaveUserPickemsInput {
    const answers = Object.entries(crystalAnswers)
      .map(([questionId, state]) => ({
        questionId,
        answerIds: (state.answerIds ?? []).filter((id) => id.trim().length > 0),
        customAnswer:
          state.customAnswer !== null && state.customAnswer !== undefined ? state.customAnswer : null
      }))
      .filter(
        (entry) =>
          entry.answerIds.length > 0 ||
          (entry.customAnswer !== null &&
            entry.customAnswer !== undefined &&
            `${entry.customAnswer}`.length > 0)
      );

    return {
      collectionId,
      tournamentId: selectedTournamentId ?? '',
      crystalBall: templateState?.crystalBall
        ? { version: crystalVersion ?? templateState.revision ?? 1, answers }
        : undefined
    };
  }

  async function handleSave() {
    if (!templateState || !selectedTournamentId || !canEdit) return;

    isSaving = true;
    saveError = null;
    saveSuccess = false;

    try {
      const payload = buildPayload();
      const response = await fetch('/api/pickems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.error ?? 'Failed to save picks.');
      }

      const body = (await response.json()) as { pickems: UserTournamentPickems | null };
      resolvedPickems = body.pickems ?? null;
      pendingSaveSuccess = true;
      dirty = false;
      saveSuccess = true;
    } catch (error) {
      saveError = error instanceof Error ? error.message : 'Unable to save picks.';
    } finally {
      isSaving = false;
    }
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
    }
  }}
/>

<section class="space-y-8">
  <PickemsHeader
    tournaments={tournaments.map((t) => ({ tournamentId: t.tournamentId, name: t.name }))}
    selectedTournamentId={selectedTournamentId}
    selectedTournamentName={selectedTournament?.name ?? null}
    canEdit={canEdit}
    templateAvailable={Boolean(templateState)}
    isSaving={isSaving}
    saveSuccess={saveSuccess}
    dirty={dirty}
    saveError={saveError}
    hasSelections={hasSelections}
    onSave={handleSave}
    onSelectTournament={gotoTournament}
  />

  {#if tournaments.length === 0}
    <div class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400">
      No tournaments are attached to this collection yet. Add a tournament to enable Pick&#39;Ems.
    </div>
  {:else if !selectedTournamentId}
    <div class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400">
      Choose a tournament from the dropdown above to configure Pick&#39;Ems.
    </div>
  {:else if !templateState}
    <div class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400">
      No Pick&#39;Ems template is available for this tournament yet. Create one to unlock the dashboard.
    </div>
  {:else}
    {#if !canEdit}
      <div class="rounded-xl border border-slate-900/70 bg-amber-500/10 px-6 py-4 text-sm text-amber-200">
        Sign in with Discord to save your predictions. You can browse the template in read-only mode.
      </div>
    {/if}

    {#each crystalSections as section}
      <CrystalSection
        section={section}
        getQuestionSummary={getQuestionSummary}
        canEdit={canEdit}
        onOpenQuestion={openQuestion}
      />
    {/each}

    {#if standings.length}
      <StandingsTable standings={standings} />
    {:else}
      <div class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-5 text-sm text-slate-400">
        No standings have been recorded yet. Once admins award points, the leaderboard will refresh automatically.
      </div>
    {/if}
  {/if}
</section>

{#if activeQuestion}
  <QuestionModal
    activeQuestion={activeQuestion}
    modalAnswer={modalAnswer}
    modalError={modalError}
    readOptions={readOptions}
    toggleModalOption={toggleModalOption}
    updateModalCustomAnswer={updateModalCustomAnswer}
    clearModalSelection={clearModalSelection}
    closeModal={closeModal}
    confirmModalSelection={confirmModalSelection}
  />
{/if}
