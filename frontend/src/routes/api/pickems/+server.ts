import { json, error, type RequestHandler } from '@sveltejs/kit';
import {
  saveUserPickems,
  getPickEmTemplate,
  getUserTournamentPickems,
} from '$lib/server/mongo/pickems/repository';
import {
  canSubmitPickems,
  getPermissionUserForSession,
  getUserCollectionPermission,
  hasCollectionAccess as userHasCollectionAccess,
} from '$lib/server/auth/collection-authorization';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import type {
  PickEmTemplateDocument,
  SaveUserPickemsInput,
  StagePickTemplate,
  StageBucketPickInput,
  UserPickems,
  CrystalBallQuestionTemplate,
} from '$lib/types/pickems';

const INVALID_REQUEST = 400;

export const GET: RequestHandler = async ({ locals, url }) => {
  const session = locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }

  const collectionId = url.searchParams.get('collectionId')?.trim();
  const tournamentId = url.searchParams.get('tournamentId')?.trim();

  if (!collectionId || !tournamentId) {
    throw error(INVALID_REQUEST, 'collectionId and tournamentId are required.');
  }

  const permissionUser = await getPermissionUserForSession(session);
  const hasCollectionAccess =
    Boolean(
      permissionUser && userHasCollectionAccess(permissionUser, collectionId),
    ) ||
    Boolean(
      permissionUser &&
        getUserCollectionPermission(permissionUser, collectionId),
    );

  if (!hasCollectionAccess) {
    throw error(403, 'You do not have access to this collection.');
  }

  const template =
    (await getPickEmTemplate(collectionId, tournamentId)) ??
    createDefaultPickemTemplate(collectionId, tournamentId);

  const userTournament = await getUserTournamentPickems(
    collectionId,
    tournamentId,
    session.userId,
  );

  return json({
    template,
    pickems: userTournament ?? null,
    viewer: {
      id: session.userId,
      username: session.username,
      collections: session.collections,
    },
  });
};

export const POST: RequestHandler = async (event) => {
  const session = event.locals.session;
  if (!session) {
    throw error(401, 'Authentication required.');
  }

  let payload: SaveUserPickemsInput;
  try {
    payload = (await event.request.json()) as SaveUserPickemsInput;
  } catch {
    throw error(INVALID_REQUEST, 'Body must be valid JSON.');
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.collectionId !== 'string' ||
    typeof payload.tournamentId !== 'string'
  ) {
    throw error(INVALID_REQUEST, 'Invalid payload.');
  }

  payload.collectionId = payload.collectionId.trim();
  payload.tournamentId = payload.tournamentId.trim();

  if (!payload.collectionId.length || !payload.tournamentId.length) {
    throw error(INVALID_REQUEST, 'collectionId and tournamentId are required.');
  }

  const permissionUser = await getPermissionUserForSession(session);
  if (
    !permissionUser ||
    !canSubmitPickems(permissionUser, payload.collectionId)
  ) {
    throw error(403, 'Collection pickems permission required.');
  }

  const template =
    (await getPickEmTemplate(payload.collectionId, payload.tournamentId)) ??
    createDefaultPickemTemplate(payload.collectionId, payload.tournamentId);

  const sanitizedSubmission = validateSubmission(template, payload);
  const updatedPickems = await saveUserPickems(
    session.userId,
    sanitizedSubmission,
  );

  const userTournament = extractUserTournamentPickems(
    updatedPickems,
    sanitizedSubmission.collectionId,
    sanitizedSubmission.tournamentId,
  );

  return json({
    ok: true,
    pickems: userTournament ?? null,
  });
};

function extractUserTournamentPickems(
  pickems: UserPickems,
  collectionId: string,
  tournamentId: string,
) {
  const collectionEntry = pickems.find(
    (entry) => entry.collectionId === collectionId,
  );
  if (!collectionEntry) return null;
  return (
    collectionEntry.tournaments.find(
      (entry) => entry.tournamentId === tournamentId,
    ) ?? null
  );
}

function validateSubmission(
  template: PickEmTemplateDocument,
  input: SaveUserPickemsInput,
): SaveUserPickemsInput {
  const timestamp = new Date().toISOString();
  const sanitized: SaveUserPickemsInput = {
    collectionId: input.collectionId,
    tournamentId: input.tournamentId,
  };

  if (input.crystalBall) {
    const questionMap = buildQuestionMap(template);
    const sanitizedAnswers = [];

    if (Array.isArray(input.crystalBall.answers)) {
      for (const answer of input.crystalBall.answers) {
        if (
          !answer ||
          typeof answer !== 'object' ||
          typeof answer.questionId !== 'string'
        )
          continue;
        const question = questionMap.get(answer.questionId);
        if (!question) continue;

        const pickerType = (
          question.metadata as { picker?: string } | undefined
        )?.picker;
        const allowDynamicSelections =
          pickerType === 'player' ||
          pickerType === 'team' ||
          pickerType === 'options';
        const options = Array.isArray(question.options) ? question.options : [];
        const hasStaticOptions = options.length > 0;

        const uniqueAnswerIds = Array.isArray(answer.answerIds)
          ? Array.from(
              new Set(
                answer.answerIds
                  .filter((value): value is string => typeof value === 'string')
                  .map((value) => value.trim())
                  .filter((value) => value.length > 0),
              ),
            )
          : [];

        if (hasStaticOptions && !allowDynamicSelections) {
          const validOptionIds = new Set(
            options.map((option) => option.optionId),
          );
          let answerIds = uniqueAnswerIds.filter((id) =>
            validOptionIds.has(id),
          );

          if (question.answerFormat === 'single-choice') {
            if (!answerIds.length) continue;
            sanitizedAnswers.push({
              questionId: question.questionId,
              answerIds: [answerIds[0]],
              customAnswer: undefined,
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
            });
            continue;
          }

          if (
            typeof question.maxSelections === 'number' &&
            answerIds.length > question.maxSelections
          ) {
            answerIds = answerIds.slice(0, question.maxSelections);
          }

          if (
            typeof question.minSelections === 'number' &&
            answerIds.length < question.minSelections
          ) {
            continue;
          }

          if (answerIds.length) {
            sanitizedAnswers.push({
              questionId: question.questionId,
              answerIds,
              customAnswer: undefined,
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
            });
          }
          continue;
        }

        let flexibleAnswerIds = uniqueAnswerIds;

        if (question.answerFormat === 'single-choice') {
          if (!flexibleAnswerIds.length) continue;
          sanitizedAnswers.push({
            questionId: question.questionId,
            answerIds: [flexibleAnswerIds[0]],
            customAnswer: undefined,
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
          });
          continue;
        }

        if (
          typeof question.maxSelections === 'number' &&
          flexibleAnswerIds.length > question.maxSelections
        ) {
          flexibleAnswerIds = flexibleAnswerIds.slice(
            0,
            question.maxSelections,
          );
        }

        if (
          typeof question.minSelections === 'number' &&
          flexibleAnswerIds.length < question.minSelections
        ) {
          continue;
        }

        if (flexibleAnswerIds.length) {
          sanitizedAnswers.push({
            questionId: question.questionId,
            answerIds: flexibleAnswerIds,
            customAnswer: undefined,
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
          });
        }

        if (question.allowCustomAnswer) {
          const custom =
            typeof answer.customAnswer === 'string' ||
            typeof answer.customAnswer === 'number' ||
            answer.customAnswer === null
              ? answer.customAnswer
              : undefined;

          if (custom === undefined) continue;
          sanitizedAnswers.push({
            questionId: question.questionId,
            customAnswer: custom,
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
          });
        }
      }
    }

    sanitized.crystalBall = {
      version: input.crystalBall.version ?? template.revision,
      answers: sanitizedAnswers,
    };
  }

  if (Array.isArray(input.stages) && input.stages.length) {
    const stageIndex = buildStageIndex(template.stages ?? []);
    const sanitizedStages = [];

    for (const stage of input.stages) {
      if (
        !stage ||
        typeof stage !== 'object' ||
        typeof stage.stageId !== 'string'
      )
        continue;
      const stageTemplate = stageIndex.get(stage.stageId);
      if (!stageTemplate) continue;

      const sanitizedPicks = [];
      const bucketCounts = new Map<string, number>();

      for (const pick of stage.picks ?? []) {
        const sanitizedPick = sanitizeStagePick(pick, stageTemplate, timestamp);
        if (!sanitizedPick) continue;

        const count = bucketCounts.get(sanitizedPick.bucketId) ?? 0;
        const bucket = stageTemplate.bucketMap.get(sanitizedPick.bucketId);
        if (
          bucket?.template.maxEntries &&
          count >= bucket.template.maxEntries
        ) {
          continue;
        }

        bucketCounts.set(sanitizedPick.bucketId, count + 1);
        sanitizedPicks.push(sanitizedPick);
      }

      if (sanitizedPicks.length) {
        sanitizedStages.push({
          stageId: stageTemplate.template.stageId,
          picks: sanitizedPicks,
          lastUpdatedAt: timestamp,
        });
      }
    }

    if (sanitizedStages.length) {
      sanitized.stages = sanitizedStages;
    }
  }

  return sanitized;
}

function buildQuestionMap(
  template: PickEmTemplateDocument,
): Map<string, CrystalBallQuestionTemplate> {
  const map = new Map<string, CrystalBallQuestionTemplate>();
  for (const section of template.crystalBall?.sections ?? []) {
    for (const question of section.questions ?? []) {
      map.set(question.questionId, question);
    }
  }
  return map;
}

interface StageIndexEntry {
  template: StagePickTemplate;
  bucketMap: Map<
    string,
    {
      template: StagePickTemplate['buckets'][number];
      slotMap: Map<
        string,
        StagePickTemplate['buckets'][number]['slots'][number]
      >;
    }
  >;
}

function buildStageIndex(
  stages: StagePickTemplate[],
): Map<string, StageIndexEntry> {
  const map = new Map<string, StageIndexEntry>();
  for (const stage of stages) {
    const bucketMap = new Map<
      string,
      {
        template: StagePickTemplate['buckets'][number];
        slotMap: Map<
          string,
          StagePickTemplate['buckets'][number]['slots'][number]
        >;
      }
    >();

    for (const bucket of stage.buckets ?? []) {
      const slotMap = new Map<
        string,
        StagePickTemplate['buckets'][number]['slots'][number]
      >();
      for (const slot of bucket.slots ?? []) {
        slotMap.set(slot.slotId, slot);
      }
      bucketMap.set(bucket.bucketId, { template: bucket, slotMap });
    }

    map.set(stage.stageId, { template: stage, bucketMap });
  }

  return map;
}

function sanitizeStagePick(
  pick: StageBucketPickInput,
  stage: StageIndexEntry,
  timestamp: string,
) {
  if (
    !pick ||
    typeof pick !== 'object' ||
    typeof pick.bucketId !== 'string' ||
    typeof pick.slotId !== 'string' ||
    !Array.isArray(pick.selectionIds)
  ) {
    return null;
  }

  const bucketEntry = stage.bucketMap.get(pick.bucketId);
  if (!bucketEntry) return null;
  const slot = bucketEntry.slotMap.get(pick.slotId);
  if (!slot) return null;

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

  if (!selectionIds.length) return null;
  if (
    typeof slot.maxSelections === 'number' &&
    selectionIds.length > slot.maxSelections
  ) {
    selectionIds.length = slot.maxSelections;
  }

  return {
    bucketId: bucketEntry.template.bucketId,
    slotId: slot.slotId,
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

// TODO: Add admin logging for pickem admin actions (open/close) when corresponding endpoints exist.
