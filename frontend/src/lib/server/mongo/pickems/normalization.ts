import type {
  CrystalBallAnswerInput,
  KnockoutPickInput,
  KnockoutSubmissionInput,
  SaveUserPickemsInput,
  StageBucketPickInput,
  StagePickInput,
  UserCollectionPickems,
  UserCrystalBallAnswer,
  UserKnockoutRecord,
  UserPickems,
  UserStageBucketPick,
  UserStagePickRecord,
  UserTournamentPickems,
} from '$lib/types/pickems';

export function normalizeUserPickems(
  data?: UserPickems,
): UserPickems | undefined {
  if (!data) return undefined;
  if (!Array.isArray(data)) return [];

  const sanitizedCollections: UserCollectionPickems[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const { collectionId, tournaments } = entry as UserCollectionPickems;
    if (typeof collectionId !== 'string' || !collectionId.trim()) continue;

    const sanitizedTournaments: UserTournamentPickems[] = [];
    if (Array.isArray(tournaments)) {
      for (const tournament of tournaments) {
        if (!tournament || typeof tournament !== 'object') continue;
        const { tournamentId } = tournament as UserTournamentPickems;
        if (typeof tournamentId !== 'string' || !tournamentId.trim()) continue;

        const sanitizedStages: UserStagePickRecord[] = [];
        if (Array.isArray(tournament.stages)) {
          for (const stage of tournament.stages) {
            if (!stage || typeof stage !== 'object') continue;
            const { stageId, picks, lastUpdatedAt } =
              stage as UserStagePickRecord;
            if (
              typeof stageId !== 'string' ||
              !stageId.trim() ||
              !Array.isArray(picks) ||
              typeof lastUpdatedAt !== 'string'
            ) {
              continue;
            }
            const sanitizedPicks = picks
              .filter(
                (pick) =>
                  pick &&
                  typeof pick === 'object' &&
                  typeof pick.bucketId === 'string' &&
                  typeof pick.slotId === 'string' &&
                  Array.isArray(pick.selectionIds) &&
                  typeof pick.updatedAt === 'string',
              )
              .map((pick) => ({
                bucketId: pick.bucketId,
                slotId: pick.slotId,
                selectionIds: pick.selectionIds.map((value) =>
                  typeof value === 'string' ? value : String(value),
                ),
                pointsAwarded:
                  typeof pick.pointsAwarded === 'number'
                    ? pick.pointsAwarded
                    : undefined,
                metadata:
                  pick.metadata && typeof pick.metadata === 'object'
                    ? (pick.metadata as Record<string, unknown>)
                    : undefined,
                imageUrl:
                  typeof pick.imageUrl === 'string' || pick.imageUrl === null
                    ? pick.imageUrl
                    : undefined,
                updatedAt: pick.updatedAt,
              }));
            sanitizedStages.push({
              stageId,
              picks: sanitizedPicks,
              lastUpdatedAt,
            });
          }
        }

        let sanitizedKnockouts: UserKnockoutRecord | undefined;
        const rawKnockouts = tournament.knockouts;
        if (
          rawKnockouts &&
          typeof rawKnockouts === 'object' &&
          Array.isArray(rawKnockouts.picks)
        ) {
          const picks = rawKnockouts.picks
            .filter(
              (pick) =>
                pick &&
                typeof pick === 'object' &&
                typeof pick.matchId === 'string' &&
                typeof pick.updatedAt === 'string',
            )
            .map((pick) => ({
              matchId: pick.matchId,
              teamId:
                typeof pick.teamId === 'string' && pick.teamId.trim()
                  ? pick.teamId.trim()
                  : null,
              pointsAwarded:
                typeof pick.pointsAwarded === 'number'
                  ? pick.pointsAwarded
                  : undefined,
              metadata:
                pick.metadata && typeof pick.metadata === 'object'
                  ? (pick.metadata as Record<string, unknown>)
                  : undefined,
              updatedAt: pick.updatedAt,
            }));
          sanitizedKnockouts = {
            stageId:
              typeof rawKnockouts.stageId === 'string' &&
              rawKnockouts.stageId.trim()
                ? rawKnockouts.stageId.trim()
                : null,
            picks,
            lastUpdatedAt:
              rawKnockouts.lastUpdatedAt ?? new Date().toISOString(),
          };
        }

        sanitizedTournaments.push({
          tournamentId,
          crystalBall: tournament.crystalBall
            ? {
                answers: Array.isArray(tournament.crystalBall.answers)
                  ? tournament.crystalBall.answers
                      .filter(
                        (answer) =>
                          answer &&
                          typeof answer === 'object' &&
                          typeof answer.questionId === 'string' &&
                          typeof answer.updatedAt === 'string',
                      )
                      .map((answer) => ({
                        questionId: answer.questionId,
                        answerIds: Array.isArray(answer.answerIds)
                          ? answer.answerIds.map((value) =>
                              typeof value === 'string' ? value : String(value),
                            )
                          : undefined,
                        customAnswer:
                          typeof answer.customAnswer === 'string' ||
                          typeof answer.customAnswer === 'number' ||
                          answer.customAnswer === null
                            ? answer.customAnswer
                            : undefined,
                        imageUrl:
                          typeof answer.imageUrl === 'string' ||
                          answer.imageUrl === null
                            ? answer.imageUrl
                            : undefined,
                        note:
                          typeof answer.note === 'string'
                            ? answer.note
                            : undefined,
                        metadata:
                          answer.metadata && typeof answer.metadata === 'object'
                            ? (answer.metadata as Record<string, unknown>)
                            : undefined,
                        pointsAwarded:
                          typeof answer.pointsAwarded === 'number'
                            ? answer.pointsAwarded
                            : undefined,
                        updatedAt: answer.updatedAt,
                      }))
                  : [],
                version: tournament.crystalBall.version ?? 1,
                lastUpdatedAt:
                  tournament.crystalBall.lastUpdatedAt ??
                  new Date().toISOString(),
              }
            : undefined,
          stages: sanitizedStages.length ? sanitizedStages : undefined,
          knockouts: sanitizedKnockouts,
        });
      }
    }
    sanitizedCollections.push({
      collectionId,
      tournaments: sanitizedTournaments,
    });
  }
  return sanitizedCollections;
}

function sanitizeStageBucketPickInput(
  pick: StageBucketPickInput,
  timestamp: string,
): UserStageBucketPick | null {
  if (
    !pick ||
    typeof pick !== 'object' ||
    typeof pick.bucketId !== 'string' ||
    typeof pick.slotId !== 'string' ||
    !Array.isArray(pick.selectionIds)
  ) {
    return null;
  }
  const bucketId = pick.bucketId.trim();
  const slotId = pick.slotId.trim();
  if (!bucketId || !slotId) return null;
  const selectionIds = Array.from(
    new Set(
      pick.selectionIds
        .filter(
          (value): value is string =>
            typeof value === 'string' && value.trim().length > 0,
        )
        .map((value) => value.trim()),
    ),
  );
  return {
    bucketId,
    slotId,
    selectionIds,
    imageUrl:
      typeof pick.imageUrl === 'string' || pick.imageUrl === null
        ? (pick.imageUrl ?? null)
        : undefined,
    metadata:
      pick.metadata && typeof pick.metadata === 'object'
        ? (pick.metadata as Record<string, unknown>)
        : undefined,
    updatedAt: timestamp,
  };
}

function sanitizeStagePickInput(
  stage: StagePickInput,
  timestamp: string,
): UserStagePickRecord | null {
  if (!stage || typeof stage !== 'object' || typeof stage.stageId !== 'string')
    return null;
  const stageId = stage.stageId.trim();
  if (!stageId || !Array.isArray(stage.picks)) return null;
  const picks = stage.picks
    .map((pick) => sanitizeStageBucketPickInput(pick, timestamp))
    .filter((pick): pick is UserStageBucketPick => Boolean(pick));
  return { stageId, picks, lastUpdatedAt: timestamp };
}

function sanitizeKnockoutPickInput(
  pick: KnockoutPickInput,
  timestamp: string,
): { matchId: string; teamId: string | null; updatedAt: string } | null {
  if (!pick || typeof pick !== 'object' || typeof pick.matchId !== 'string')
    return null;
  const matchId = pick.matchId.trim();
  if (!matchId) return null;
  const teamId =
    typeof pick.teamId === 'string'
      ? pick.teamId.trim()
      : typeof pick.teamId === 'number'
        ? String(pick.teamId)
        : null;
  return {
    matchId,
    teamId: teamId && teamId.length ? teamId : null,
    updatedAt: timestamp,
  };
}

function sanitizeKnockoutSubmission(
  entry: KnockoutSubmissionInput,
  timestamp: string,
): UserKnockoutRecord | null {
  if (!entry || typeof entry !== 'object' || !Array.isArray(entry.picks))
    return null;
  const picks = entry.picks
    .map((pick) => sanitizeKnockoutPickInput(pick, timestamp))
    .filter(
      (
        pick,
      ): pick is NonNullable<ReturnType<typeof sanitizeKnockoutPickInput>> =>
        Boolean(pick),
    );
  return {
    stageId:
      typeof entry.stageId === 'string' && entry.stageId.trim()
        ? entry.stageId.trim()
        : null,
    picks,
    lastUpdatedAt: timestamp,
  };
}

function sanitizeCrystalBallAnswerInput(
  answer: CrystalBallAnswerInput,
  timestamp: string,
): UserCrystalBallAnswer | null {
  if (
    !answer ||
    typeof answer !== 'object' ||
    typeof answer.questionId !== 'string'
  ) {
    return null;
  }
  const questionId = answer.questionId.trim();
  if (!questionId) return null;
  const answerIds = answer.answerIds
    ? Array.from(
        new Set(
          answer.answerIds
            .filter(
              (value): value is string =>
                typeof value === 'string' && value.trim().length > 0,
            )
            .map((value) => value.trim()),
        ),
      )
    : undefined;
  return {
    questionId,
    answerIds,
    customAnswer:
      typeof answer.customAnswer === 'string' ||
      typeof answer.customAnswer === 'number' ||
      answer.customAnswer === null
        ? answer.customAnswer
        : undefined,
    imageUrl:
      typeof answer.imageUrl === 'string' || answer.imageUrl === null
        ? (answer.imageUrl ?? null)
        : undefined,
    note: typeof answer.note === 'string' ? answer.note : undefined,
    metadata:
      answer.metadata && typeof answer.metadata === 'object'
        ? (answer.metadata as Record<string, unknown>)
        : undefined,
    updatedAt: timestamp,
  };
}

export function mergePickems(
  existing: UserPickems,
  payload: SaveUserPickemsInput,
  timestamp: string,
): UserPickems {
  const clone = existing?.length
    ? (JSON.parse(JSON.stringify(existing)) as UserPickems)
    : [];
  let collectionEntry = clone.find(
    (entry) => entry.collectionId === payload.collectionId,
  );
  if (!collectionEntry) {
    collectionEntry = { collectionId: payload.collectionId, tournaments: [] };
    clone.push(collectionEntry);
  }
  let tournamentEntry = collectionEntry.tournaments.find(
    (entry) => entry.tournamentId === payload.tournamentId,
  );
  if (!tournamentEntry) {
    tournamentEntry = { tournamentId: payload.tournamentId, stages: [] };
    collectionEntry.tournaments.push(tournamentEntry);
  }

  if (payload.crystalBall) {
    const answers = Array.isArray(payload.crystalBall.answers)
      ? payload.crystalBall.answers
          .map((answer) => sanitizeCrystalBallAnswerInput(answer, timestamp))
          .filter((answer): answer is UserCrystalBallAnswer => Boolean(answer))
      : [];
    tournamentEntry.crystalBall = {
      answers,
      version:
        payload.crystalBall.version ??
        tournamentEntry.crystalBall?.version ??
        1,
      lastUpdatedAt: timestamp,
    };
  }

  if (payload.stages) {
    const stages = payload.stages
      .map((stage) => sanitizeStagePickInput(stage, timestamp))
      .filter((stage): stage is UserStagePickRecord => Boolean(stage));
    if (!tournamentEntry.stages) tournamentEntry.stages = [];
    for (const stage of stages) {
      const index = tournamentEntry.stages.findIndex(
        (entry) => entry.stageId === stage.stageId,
      );
      if (index === -1) tournamentEntry.stages.push(stage);
      else tournamentEntry.stages[index] = stage;
    }
  }

  if (payload.knockouts) {
    const knockouts = sanitizeKnockoutSubmission(payload.knockouts, timestamp);
    if (knockouts) tournamentEntry.knockouts = knockouts;
  }
  return normalizeUserPickems(clone) ?? [];
}
