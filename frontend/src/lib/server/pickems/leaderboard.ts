import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import type { PickEmTemplateDocument } from '$lib/types/pickems';
import { scoreQuestionByLeaders } from '$lib/utils/pickems-live-scoring';
import {
  getPickEmTemplate,
  listPickemStandings,
  type PickemStanding,
} from '../mongo/pickems/repository';
import { getTournament } from '../mongo/tournaments/repository';
import type { StatsScopeFilter } from '../stats/types';
import { withPerfSpan } from '../perf';
import { loadPickemsStatus } from './status/aggregator';

export const PICKEMS_LEADERBOARD_PAGE_SIZE = 10;

export interface PickemsLeaderboardPage {
  standings: PickemStanding[];
  page: number;
  total: number;
  totalPages: number;
  pageSize: number;
  live: boolean;
}

function normalizePage(page: number): number {
  return Math.max(1, Number.isFinite(page) ? Math.trunc(page) : 1);
}

export function paginatePickemStandings(
  standings: PickemStanding[],
  page: number,
  pageSize = PICKEMS_LEADERBOARD_PAGE_SIZE,
  live = false,
): PickemsLeaderboardPage {
  const total = standings.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const effectivePage = Math.min(normalizePage(page), totalPages);
  const start = (effectivePage - 1) * pageSize;

  return {
    standings: standings.slice(start, start + pageSize),
    page: effectivePage,
    total,
    totalPages,
    pageSize,
    live,
  };
}

export function applyLiveCrystalPoints(
  standings: PickemStanding[],
  template: PickEmTemplateDocument | null,
  status: Parameters<typeof scoreQuestionByLeaders>[4] | null,
): PickemStanding[] {
  if (!status || !template?.crystalBall) return standings;

  const templateQuestions = template.crystalBall.sections
    .flatMap((section) => section.questions)
    .filter(Boolean);

  return standings
    .map((entry) => {
      const answers = entry.crystalBallAnswers ?? [];
      const liveCrystalPoints = answers.reduce((sum, answer) => {
        const question = templateQuestions.find(
          (q) => q.questionId === answer.questionId,
        );
        if (!question || !answer.answerIds?.length) return sum;

        const result = scoreQuestionByLeaders(
          question.questionId,
          question.category,
          answer.answerIds[0],
          question.points,
          status,
        );
        return sum + result.score;
      }, 0);

      return {
        ...entry,
        liveCrystalPoints,
        liveTotalPoints: entry.stagePoints + liveCrystalPoints,
      };
    })
    .sort((a, b) => {
      const scoreDelta =
        (b.liveTotalPoints ?? b.totalPoints ?? 0) -
        (a.liveTotalPoints ?? a.totalPoints ?? 0);
      if (scoreDelta !== 0) return scoreDelta;
      const totalDelta = (b.totalPoints ?? 0) - (a.totalPoints ?? 0);
      if (totalDelta !== 0) return totalDelta;
      return a.displayName.localeCompare(b.displayName);
    });
}

export async function loadLivePickemsLeaderboard(options: {
  collectionId: string;
  tournamentId: string;
  scope?: StatsScopeFilter;
  page: number;
}): Promise<PickemsLeaderboardPage> {
  const collectionId = options.collectionId.trim();
  const tournamentId = options.tournamentId.trim();
  if (!collectionId || !tournamentId) {
    return paginatePickemStandings(
      [],
      options.page,
      PICKEMS_LEADERBOARD_PAGE_SIZE,
      true,
    );
  }

  return withPerfSpan(
    'pickems.leaderboard.live',
    async () => {
      const [standings, template, tournament] = await Promise.all([
        listPickemStandings(collectionId, tournamentId, {
          includeAnswers: true,
        }),
        getPickEmTemplate(collectionId, tournamentId),
        getTournament(collectionId, tournamentId),
      ]);
      const resolvedTemplate =
        template ?? createDefaultPickemTemplate(collectionId, tournamentId);
      const status = await loadPickemsStatus(collectionId, options.scope, {
        tournament,
      });
      const liveStandings = applyLiveCrystalPoints(
        standings,
        resolvedTemplate,
        status,
      );

      return paginatePickemStandings(
        liveStandings,
        options.page,
        PICKEMS_LEADERBOARD_PAGE_SIZE,
        true,
      );
    },
    { collectionId, tournamentId },
  );
}
