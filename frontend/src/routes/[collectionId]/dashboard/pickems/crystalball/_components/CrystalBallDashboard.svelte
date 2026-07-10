<script lang="ts">
  import {
    CrystalSection,
    PickemsNoticeStack,
    StandingsTable,
  } from '$lib/components/pickems';
  import type {
    CrystalBallQuestionTemplate,
    CrystalBallSectionTemplate,
  } from '$lib/types/pickems';
  import type { PickemStanding } from '$lib/types/pickems';

  const props = $props<{
    tournamentCount: number;
    selectedTournamentId: string | null;
    hasTemplate: boolean;
    crystalSections: CrystalBallSectionTemplate[];
    showLockedNotice: boolean;
    lockedAtLabel: string | null;
    showSignInNotice: boolean;
    viewerCanSubmit: boolean;
    canEdit: boolean;
    standings: PickemStanding[];
    getQuestionSummary: (question: CrystalBallQuestionTemplate) => string;
    getQuestionArtwork: (
      question: CrystalBallQuestionTemplate,
    ) => string | null;
    onOpenQuestion: (question: CrystalBallQuestionTemplate) => void;
  }>();

  const tournamentCount = $derived(props.tournamentCount);
  const selectedTournamentId = $derived(props.selectedTournamentId);
  const hasTemplate = $derived(props.hasTemplate);
  const crystalSections = $derived(props.crystalSections ?? []);
  const showLockedNotice = $derived(props.showLockedNotice);
  const lockedAtLabel = $derived(props.lockedAtLabel);
  const showSignInNotice = $derived(props.showSignInNotice);
  const viewerCanSubmit = $derived(props.viewerCanSubmit);
  const canEdit = $derived(props.canEdit);
  const standings = $derived(props.standings ?? []);
  const getQuestionSummary = $derived(props.getQuestionSummary);
  const getQuestionArtwork = $derived(props.getQuestionArtwork);
  const onOpenQuestion = $derived(props.onOpenQuestion);
</script>

<section class="space-y-8">
  {#if tournamentCount === 0}
    <div
      class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
    >
      no tournaments are attached to this collection yet. add a tournament to
      enable pick'ems.
    </div>
  {:else if !selectedTournamentId}
    <div
      class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
    >
      choose a tournament from the dropdown above to configure pick'ems.
    </div>
  {:else if !hasTemplate}
    <div
      class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
    >
      no pick'ems template is available for this tournament yet. create one to
      unlock the dashboard.
    </div>
  {:else}
    <PickemsNoticeStack {showLockedNotice} {lockedAtLabel} {showSignInNotice} />

    {#each crystalSections as section}
      <CrystalSection
        {section}
        {getQuestionSummary}
        {canEdit}
        disabledLabel={viewerCanSubmit
          ? 'Picks locked'
          : "Sign in to join Pick'ems"}
        {getQuestionArtwork}
        {onOpenQuestion}
      />
    {/each}

    {#if standings.length}
      <StandingsTable {standings} />
    {:else}
      <div
        class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-5 text-sm text-slate-400"
      >
        no standings have been recorded yet.
      </div>
    {/if}
  {/if}
</section>
