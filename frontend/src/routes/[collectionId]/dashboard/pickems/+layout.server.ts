import type { LayoutServerLoad } from './$types';
import { createDefaultPickemTemplate } from '$lib/pickems/default-template';
import {
  getPickEmTemplate,
  getUserTournamentPickems,
} from '$lib/server/mongo/pickems/repository';
import type {
  PickEmTemplateDocument,
  UserTournamentPickems,
} from '$lib/types/pickems';
import {
  redisAvailable,
  redisGet,
  redisMGet,
  redisSet,
} from '$lib/server/redis';
import {
  createVersionedRedisKey,
  getCacheDomainVersion,
  logCacheMetric,
} from '$lib/server/cache';

const TEMPLATE_TTL_SECONDS = 45 * 60;
const USER_PICKS_TTL_SECONDS = 15 * 60;

export const load: LayoutServerLoad = async ({
  params,
  url,
  parent,
  locals,
}) => {
  const parentData = await parent();
  const collectionId = params.collectionId ?? 'default';
  const tournaments = parentData.tournaments ?? [];

  const requestedTournamentId = url.searchParams.get('tournamentId')?.trim();
  const defaultTournamentId = tournaments[0]?.tournamentId ?? null;
  const selectedTournamentId = requestedTournamentId?.length
    ? requestedTournamentId
    : defaultTournamentId;

  let template: PickEmTemplateDocument | null = null;
  let userTournamentPickems: UserTournamentPickems | null = null;

  if (selectedTournamentId) {
    const cacheVersion = await getCacheDomainVersion('pickems', [
      collectionId,
      selectedTournamentId,
    ]);
    const templateKey = createVersionedRedisKey(
      'pickems',
      cacheVersion,
      'template',
      collectionId,
      selectedTournamentId,
    );
    const userId = locals.session?.userId ?? null;
    const userKey = userId
      ? createVersionedRedisKey(
          'pickems',
          cacheVersion,
          'user',
          userId,
          collectionId,
          selectedTournamentId,
        )
      : null;
    if (redisAvailable) {
      if (userKey) {
        const [cachedTemplate, cachedUserPickems] = (await redisMGet<
          [PickEmTemplateDocument | null, UserTournamentPickems | null]
        >([templateKey, userKey])) ?? [null, null];
        template = cachedTemplate;
        userTournamentPickems = cachedUserPickems;
      } else {
        template =
          (await redisGet<PickEmTemplateDocument>(templateKey)) ?? null;
      }
      if (template) logCacheMetric('pickems', 'hit', templateKey);
      else logCacheMetric('pickems', 'miss', templateKey);
      if (userKey) {
        if (userTournamentPickems) logCacheMetric('pickems', 'hit', userKey);
        else logCacheMetric('pickems', 'miss', userKey);
      }
    }

    if (!template) {
      template =
        (await getPickEmTemplate(collectionId, selectedTournamentId)) ??
        createDefaultPickemTemplate(collectionId, selectedTournamentId);

      if (redisAvailable) {
        void redisSet(templateKey, template, {
          ttlSeconds: TEMPLATE_TTL_SECONDS,
        }).catch((err) =>
          console.warn('[pickems] Failed to cache template', err),
        );
        logCacheMetric('pickems', 'set', templateKey, {
          ttlSeconds: TEMPLATE_TTL_SECONDS,
        });
      }
    }

    if (userId && userKey) {
      if (!userTournamentPickems) {
        userTournamentPickems = await getUserTournamentPickems(
          collectionId,
          selectedTournamentId,
          userId,
        );

        if (redisAvailable && userTournamentPickems) {
          void redisSet(userKey, userTournamentPickems, {
            ttlSeconds: USER_PICKS_TTL_SECONDS,
          }).catch((err) =>
            console.warn('[pickems] Failed to cache user pickems', err),
          );
          logCacheMetric('pickems', 'set', userKey, {
            ttlSeconds: USER_PICKS_TTL_SECONDS,
          });
        }
      }
    }
  }

  const selectedTournament =
    tournaments.find((entry) => entry.tournamentId === selectedTournamentId) ??
    null;

  return {
    collectionId,
    tournaments,
    selectedTournamentId,
    selectedTournament,
    template,
    userPickems: userTournamentPickems,
    viewer: parentData.viewer ?? null,
    hasCollectionAccess: parentData.hasCollectionAccess ?? false,
    standings: [],
  };
};
