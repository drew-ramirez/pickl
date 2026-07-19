import { env } from '$env/dynamic/private';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isUserCollectionAdmin } from '$lib/permissions/collection-permissions';
import { safeSameOriginPath } from '$lib/server/auth/redirect';
import { parseSignedDiscordSetupToken } from '$lib/server/discord/setup-token';
import { getCollectionById } from '$lib/server/mongo/collections/repository';
import { upsertDiscordGuildBinding } from '$lib/server/mongo/discord/repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';
import {
  COLLECTION_PLAYER_PLATFORM_OPTIONS,
  DEFAULT_RIOT_PLATFORM_ID,
  normalizeCollectionPlayerPlatformId,
} from '$lib/types/collection-player';

const tokenSecret = () =>
  env.DISCORD_SETUP_SECRET ||
  env.PICKL_INTERNAL_API_SECRET ||
  env.SESSION_SECRET ||
  '';

async function eligibleCollections(userId: string) {
  const user = await getUserById(userId);
  if (!user) return [];
  const ids = Array.from(
    new Set(
      Object.keys(user.collectionPermissions ?? {}).filter((collectionId) =>
        isUserCollectionAdmin(user, collectionId),
      ),
    ),
  );
  return Promise.all(
    ids.map(async (collectionId) => {
      const collection = await getCollectionById(collectionId);
      return {
        collectionId,
        name: collection?.name ?? collectionId,
      };
    }),
  );
}

export const load: PageServerLoad = async ({ locals, url }) => {
  const token = url.searchParams.get('token') ?? '';
  const claims = parseSignedDiscordSetupToken(token, tokenSecret());
  if (!claims)
    throw error(400, 'This Discord setup link is invalid or expired.');
  if (!locals.session) {
    const redirectTo = safeSameOriginPath(`${url.pathname}${url.search}`);
    throw redirect(
      303,
      `/auth/discord?redirectTo=${encodeURIComponent(redirectTo)}`,
    );
  }
  if (locals.session.userId !== claims.userId) {
    throw error(403, 'Sign in with the Discord account that ran /pickl setup.');
  }
  return {
    token,
    guildId: claims.guildId,
    collections: await eligibleCollections(locals.session.userId),
    platformOptions: COLLECTION_PLAYER_PLATFORM_OPTIONS,
    defaultPlatformId: DEFAULT_RIOT_PLATFORM_ID,
  };
};

export const actions: Actions = {
  default: async ({ locals, request }) => {
    if (!locals.session) throw error(401, 'Authentication required.');
    const form = await request.formData();
    const token = String(form.get('token') ?? '');
    const claims = parseSignedDiscordSetupToken(token, tokenSecret());
    if (!claims || claims.userId !== locals.session.userId) {
      return fail(400, {
        message: 'This Discord setup link is invalid or expired.',
      });
    }
    const collectionId = String(form.get('collectionId') ?? '').trim();
    const platformId = normalizeCollectionPlayerPlatformId(
      form.get('platformId'),
    );
    if (!collectionId || !platformId) {
      return fail(400, { message: 'Choose a collection and Riot region.' });
    }
    const user = await getUserById(locals.session.userId);
    if (!user || !isUserCollectionAdmin(user, collectionId)) {
      throw error(403, 'Collection admin permissions are required.');
    }
    await upsertDiscordGuildBinding({
      guildId: claims.guildId,
      collectionId,
      defaultPlatformId: platformId,
      configuredBy: locals.session.userId,
      configuredByName:
        locals.session.globalName ?? locals.session.username ?? null,
    });
    throw redirect(
      303,
      `/${encodeURIComponent(collectionId)}/dashboard?discord=connected`,
    );
  },
};
