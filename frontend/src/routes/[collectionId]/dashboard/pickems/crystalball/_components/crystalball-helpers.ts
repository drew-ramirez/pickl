import { championSplashCentered, resolveChampion } from '$lib/data/champions';
import { getProfileIconUrl } from '$lib/utils/riot-assets';
import type {
  CrystalBallQuestionTemplate,
  CrystalBallSectionTemplate,
  PickEmTemplateDocument,
  SaveUserPickemsInput,
  UserTournamentPickems,
} from '$lib/types/pickems';
import {
  getQuestionSummary as getBaseQuestionSummary,
  getQuestionThumbnail,
  type CrystalAnswerState,
} from '$lib/utils/pickems';

export type Picker = 'champion' | 'player' | 'team' | 'options' | null;
export type PlayerCatalogEntry = [
  string,
  { gameName: string; profileIconId: number },
];
export type TeamCatalogEntry = { id: string; name: string; logo: string };

export function templateSignature(
  input: PickEmTemplateDocument | null | undefined,
): string {
  return input
    ? `${input.collectionId}|${input.tournamentId}|${input.revision}|${input.updatedAt ?? ''}|${
        input.autoCloseAt ?? ''
      }`
    : 'none';
}

export function pickemsFingerprint(
  input: UserTournamentPickems | null | undefined,
): string | null {
  return input
    ? `${input.tournamentId ?? ''}|${input.crystalBall?.version ?? 0}|${JSON.stringify(
        input.crystalBall?.answers ?? [],
      )}`
    : null;
}

export function defaultPickerForCategory(category?: string): Picker {
  if (!category) return 'options';
  const normalized = category.toLowerCase();
  if (normalized === 'players') return 'player';
  if (normalized === 'teams') return 'team';
  if (normalized === 'champions') return 'champion';
  return 'options';
}

export function pickerForQuestion(
  question: CrystalBallQuestionTemplate,
): Picker {
  const metaPicker = (question.metadata as { picker?: Picker } | undefined)
    ?.picker;
  return metaPicker ?? defaultPickerForCategory(question.category);
}

export function getCrystalQuestionSummary(
  crystalAnswers: Record<string, CrystalAnswerState>,
  question: CrystalBallQuestionTemplate,
): string {
  const state = crystalAnswers[question.questionId];
  if (!state) return 'No prediction yet';

  if (pickerForQuestion(question) === 'champion' && state.answerIds?.length) {
    const championId = state.answerIds[0];
    const champion = championId ? resolveChampion(championId) : null;
    return champion?.displayName ?? championId ?? 'No prediction yet';
  }

  return getBaseQuestionSummary(crystalAnswers, question);
}

export function getCrystalQuestionArtwork({
  question,
  crystalAnswers,
  playerCatalog,
  teamCatalog,
}: {
  question: CrystalBallQuestionTemplate;
  crystalAnswers: Record<string, CrystalAnswerState>;
  playerCatalog: PlayerCatalogEntry[];
  teamCatalog: TeamCatalogEntry[];
}): string | null {
  const state = crystalAnswers[question.questionId];
  const pickerType = pickerForQuestion(question);
  const base = getQuestionThumbnail(question);

  if (pickerType === 'champion' && state?.answerIds?.length) {
    const championId = state.answerIds[0];
    const url = championId ? championSplashCentered(championId) : null;
    return url ?? base ?? null;
  }

  if (pickerType === 'player' && state?.answerIds?.length) {
    const selectedId = state.answerIds[0];
    const entry = playerCatalog.find(([id]) => id === selectedId);
    if (entry) {
      const iconUrl = getProfileIconUrl(entry[1].profileIconId);
      return iconUrl ?? base ?? null;
    }
  }

  if (pickerType === 'team' && state?.answerIds?.length) {
    const selectedTeamId = state.answerIds[0];
    const entry = teamCatalog.find((team) => team.id === selectedTeamId);
    if (entry?.logo) {
      return entry.logo;
    }
  }

  return base ?? null;
}

export function buildCrystalBallPayload({
  crystalAnswers,
  collectionId,
  selectedTournamentId,
  templateState,
  crystalVersion,
}: {
  crystalAnswers: Record<string, CrystalAnswerState>;
  collectionId: string;
  selectedTournamentId: string | null;
  templateState: PickEmTemplateDocument | null;
  crystalVersion: number;
}): SaveUserPickemsInput {
  const answers = Object.entries(crystalAnswers)
    .map(([questionId, state]) => ({
      questionId,
      answerIds: (state.answerIds ?? []).filter((id) => id.trim().length > 0),
      customAnswer:
        state.customAnswer !== null && state.customAnswer !== undefined
          ? state.customAnswer
          : null,
    }))
    .filter(
      (entry) =>
        entry.answerIds.length > 0 ||
        (entry.customAnswer !== null &&
          entry.customAnswer !== undefined &&
          `${entry.customAnswer}`.length > 0),
    );

  return {
    collectionId,
    tournamentId: selectedTournamentId ?? '',
    crystalBall: templateState?.crystalBall
      ? { version: crystalVersion ?? templateState.revision ?? 1, answers }
      : undefined,
  };
}

export type CrystalBallSection = CrystalBallSectionTemplate;
