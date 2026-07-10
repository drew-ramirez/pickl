<script lang="ts">
  import { QuestionModal } from '$lib/components/pickems';
  import type { CrystalBallQuestionTemplate } from '$lib/types/pickems';
  import type { CrystalAnswerState, GenericOption } from '$lib/utils/pickems';
  import type {
    Picker,
    PlayerCatalogEntry,
    TeamCatalogEntry,
  } from './crystalball-helpers';

  const props = $props<{
    activeQuestion: CrystalBallQuestionTemplate | null;
    modalAnswer: CrystalAnswerState;
    readOptions: (question: CrystalBallQuestionTemplate) => GenericOption[];
    toggleModalOption: (id: string) => void;
    closeModal: () => void;
    picker: Picker;
    championCatalog: { alias: string; displayName: string }[];
    playerCatalog: PlayerCatalogEntry[];
    teamCatalog: TeamCatalogEntry[];
  }>();

  const activeQuestion = $derived(props.activeQuestion);
  const modalAnswer = $derived(props.modalAnswer);
  const readOptions = $derived(props.readOptions);
  const toggleModalOption = $derived(props.toggleModalOption);
  const closeModal = $derived(props.closeModal);
  const picker = $derived(props.picker);
  const championCatalog = $derived(props.championCatalog);
  const playerCatalog = $derived(props.playerCatalog);
  const teamCatalog = $derived(props.teamCatalog);
</script>

<svelte:window
  onkeydown={(event) => {
    if (activeQuestion && event.key === 'Escape') {
      event.preventDefault();
      closeModal();
    }
  }}
/>

{#if activeQuestion}
  <QuestionModal
    {activeQuestion}
    {modalAnswer}
    {readOptions}
    {toggleModalOption}
    {closeModal}
    {picker}
    {championCatalog}
    {playerCatalog}
    {teamCatalog}
  />
{/if}
