import type {
  CrystalBallQuestionTemplate,
  CrystalBallSectionTemplate,
} from '$lib/types/pickems';
import type { UserTournamentPickems } from '$lib/types/pickems';
import { getProfileIconUrl } from '$lib/utils/riot-assets';

export interface CrystalAnswerState {
  answerIds: string[];
  customAnswer?: string | number | null;
}

export type GenericOption = {
  id: string;
  label: string;
  imageUrl?: string | null;
};

export function buildSignature(
  tournamentId: string | null,
  template: { revision?: number } | null | undefined,
  picks: UserTournamentPickems | null,
) {
  const revision = template?.revision ?? 0;
  const answersKey = JSON.stringify(picks?.crystalBall?.answers ?? []);
  return `${tournamentId ?? 'none'}|${revision}|${answersKey}`;
}

export function buildInitialCrystalAnswers(
  sections: CrystalBallSectionTemplate[],
  picks: UserTournamentPickems | null,
): Record<string, CrystalAnswerState> {
  const state: Record<string, CrystalAnswerState> = {};
  const answers = picks?.crystalBall?.answers ?? [];
  for (const section of sections) {
    for (const question of section.questions ?? []) {
      const record = answers.find((a) => a.questionId === question.questionId);
      state[question.questionId] = {
        answerIds: record?.answerIds ?? [],
        customAnswer: record?.customAnswer ?? null,
      };
    }
  }
  return state;
}

export function getOptionLabel(
  question: CrystalBallQuestionTemplate,
  optionId: string,
): string {
  const option = question.options?.find((o) => o.optionId === optionId);
  return option?.label ?? optionId;
}

export function getQuestionSummary(
  crystalAnswers: Record<string, CrystalAnswerState>,
  question: CrystalBallQuestionTemplate,
): string {
  const state = crystalAnswers[question.questionId];
  if (!state) return 'No prediction yet';

  if (question.answerFormat === 'single-choice') {
    if (!state.answerIds.length) return 'No prediction yet';
    return getOptionLabel(question, state.answerIds[0]);
  }

  if (state.customAnswer !== null && state.customAnswer !== undefined) {
    return String(state.customAnswer);
  }

  if (state.answerIds.length) {
    return state.answerIds.map((id) => getOptionLabel(question, id)).join(', ');
  }

  return 'No prediction yet';
}

export function readOptions(
  question: CrystalBallQuestionTemplate,
): GenericOption[] {
  if (!question.options || !question.options.length) return [];
  return question.options.map((option) => ({
    id: option.optionId,
    label: option.label,
    imageUrl: option.metadata?.imageUrl as string | undefined,
  }));
}

export function getQuestionThumbnail(
  question: CrystalBallQuestionTemplate,
): string | null {
  const thumbnail = (question.metadata as Record<string, unknown> | undefined)
    ?.thumbnail;
  return typeof thumbnail === 'string' ? thumbnail : null;
}

export function modalMeetsRequirements(
  question: CrystalBallQuestionTemplate,
  modalAnswer: CrystalAnswerState,
): boolean {
  const selections = modalAnswer.answerIds ?? [];
  const minSelections = question.minSelections ?? 0;
  const maxSelections =
    question.maxSelections ??
    (question.answerFormat === 'single-choice' ? 1 : Number.POSITIVE_INFINITY);

  if (selections.length < minSelections) return false;
  if (selections.length > maxSelections) return false;

  if (!selections.length && question.allowCustomAnswer) {
    return (
      modalAnswer.customAnswer !== null &&
      modalAnswer.customAnswer !== undefined
    );
  }

  if (!selections.length && !question.allowCustomAnswer) {
    return (
      modalAnswer.customAnswer !== null &&
      modalAnswer.customAnswer !== undefined
    );
  }

  return (
    selections.length > 0 ||
    modalAnswer.customAnswer !== null ||
    modalAnswer.customAnswer !== undefined
  );
}

export function hasSelections(
  crystalAnswers: Record<string, CrystalAnswerState>,
): boolean {
  return Object.values(crystalAnswers).some((state) => {
    const hasOptions = Boolean(state.answerIds?.length);
    const hasCustom =
      state.customAnswer !== null && state.customAnswer !== undefined;
    return hasOptions || hasCustom;
  });
}

type TournamentRosterSource =
  | {
      teams?: Array<{
        id?: string | null;
        name?: string | null;
        players?: Array<{
          riotId?: string | null;
          twitchUsername?: string | null;
          summonerName?: string | null;
          tagLine?: string | null;
          profileIconId?: number | null;
        } | null> | null;
      } | null> | null;
    }
  | null
  | undefined;

export function buildPlayerCatalogFromTournament(
  tournament: TournamentRosterSource,
): Array<[string, { gameName: string; profileIconId: number }]> {
  const teams = tournament?.teams ?? [];
  if (!teams.length) return [];

  const DEFAULT_ICON = 52;
  const entries: Array<[string, { gameName: string; profileIconId: number }]> =
    [];
  const seen = new Set<string>();

  teams.forEach((team, teamIndex) => {
    if (!team) return;
    const teamId = team.id?.trim() || `team-${teamIndex + 1}`;
    (team.players ?? []).forEach((player, playerIndex) => {
      if (!player) return;
      const rawId =
        player?.riotId?.trim() ||
        player?.twitchUsername?.trim() ||
        `${teamId}-player-${playerIndex + 1}`;

      let uniqueId = rawId;
      let attempt = 1;
      while (uniqueId && seen.has(uniqueId)) {
        attempt += 1;
        uniqueId = `${rawId}-${attempt}`;
      }

      const safeId = uniqueId || `${teamId}-player-${playerIndex + 1}`;
      seen.add(safeId);

      const riotGameName = player?.riotId?.split('#')[0]?.trim();
      const gameName =
        player?.summonerName?.trim() ||
        riotGameName ||
        player?.twitchUsername?.trim() ||
        safeId;

      const iconId =
        typeof player?.profileIconId === 'number' &&
        Number.isFinite(player.profileIconId)
          ? player.profileIconId
          : DEFAULT_ICON;

      entries.push([safeId, { gameName, profileIconId: iconId }]);
    });
  });

  return entries;
}

export function buildTeamCatalogFromTournament(
  tournament: TournamentRosterSource,
): Array<{ id: string; name: string; logo: string; players: string[] }> {
  const teams = tournament?.teams ?? [];
  if (!teams.length) return [];

  const entries: Array<{
    id: string;
    name: string;
    logo: string;
    players: string[];
  }> = [];

  teams.forEach((team, index) => {
    if (!team) return;
    const id = team.id?.trim() || `team-${index + 1}`;
    const name = (team as any).name?.trim?.() || `Team ${index + 1}`;

    let iconId: number | null = null;
    (team.players ?? []).some((player) => {
      if (!player) return false;
      if (
        typeof player.profileIconId === 'number' &&
        Number.isFinite(player.profileIconId)
      ) {
        iconId = player.profileIconId;
        return true;
      }
      return false;
    });

    const logo = getProfileIconUrl(iconId ?? Number.NaN);

    const players: string[] = [];
    const seen = new Set<string>();
    const addPlayerId = (value: string | null | undefined) => {
      if (!value || typeof value !== 'string') return;
      const normalized = value.trim().toLowerCase();
      if (!normalized) return;
      if (!seen.has(normalized)) {
        seen.add(normalized);
        players.push(normalized);
      }

      const [tagless] = normalized.split('#');
      if (tagless && !seen.has(tagless)) {
        seen.add(tagless);
        players.push(tagless);
      }
    };

    if (Array.isArray(team.players) && team.players.length) {
      team.players.forEach((player) => {
        if (!player) return;
        addPlayerId(player.riotId as string | undefined);
        addPlayerId(player.summonerName as string | undefined);
        addPlayerId(player.twitchUsername as string | undefined);
      });
    }

    entries.push({ id, name, logo, players });
  });

  return entries;
}
