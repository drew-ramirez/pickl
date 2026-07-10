import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import {
  createSessionPayload,
  decodeSession,
  encodeSession,
  getSessionCookieName,
  getSessionCookieOptions,
  getStateCookieName,
  parseStateCookie,
} from '$lib/server/auth/session';
import { error, redirect } from '@sveltejs/kit';
import {
  getUserById,
  upsertDiscordUser,
  type UserDocument,
} from '$lib/server/mongo/users/identity-repository';
import { applyPendingCollectionPermissionsForDiscordUser } from '$lib/server/mongo/collections/members-repository';
import { normalizeCollectionPermissions } from '$lib/permissions/collection-permissions';

const DISCORD_TOKEN_URL = 'https://discord.com/api/oauth2/token';
const DISCORD_USER_URL = 'https://discord.com/api/users/@me';

export const GET: RequestHandler = async ({ url, cookies, fetch }) => {
  const code = url.searchParams.get('code');
  const incomingState = url.searchParams.get('state');
  const oauthError = url.searchParams.get('error');

  const stateCookieName = getStateCookieName();
  const stateRecord = parseStateCookie(cookies.get(stateCookieName));
  cookies.delete(stateCookieName, getSessionCookieOptions());

  if (oauthError) {
    console.error(
      '[auth] Discord returned an error:',
      oauthError,
      url.searchParams.get('error_description'),
    );
    throw redirect(303, '/?auth=discord-error');
  }

  if (
    !code ||
    !incomingState ||
    !stateRecord ||
    stateRecord.state !== incomingState
  ) {
    throw redirect(303, '/?auth=invalid-state');
  }

  const clientId = env.DISCORD_CLIENT_ID;
  const clientSecret = env.DISCORD_CLIENT_SECRET;
  const redirectUri = env.DISCORD_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw error(
      503,
      'Discord OAuth is not fully configured. Ensure DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, and DISCORD_REDIRECT_URI are set.',
    );
  }

  const tokenBody = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  });

  const tokenResponse = await fetch(DISCORD_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: tokenBody,
  });

  if (!tokenResponse.ok) {
    const message = await tokenResponse.text();
    console.error('[auth] Failed to exchange Discord code:', message);
    throw redirect(303, '/?auth=discord-token-failed');
  }

  const tokenJson = (await tokenResponse.json()) as {
    access_token: string;
    token_type: string;
    expires_in: number;
    refresh_token?: string;
    scope: string;
  };

  if (!tokenJson.access_token) {
    throw redirect(303, '/?auth=discord-no-token');
  }

  const userResponse = await fetch(DISCORD_USER_URL, {
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
    },
  });

  if (!userResponse.ok) {
    console.error(
      '[auth] Failed to fetch Discord user profile:',
      await userResponse.text(),
    );
    throw redirect(303, '/?auth=discord-user-failed');
  }

  const user = (await userResponse.json()) as {
    id: string;
    username: string;
    global_name?: string | null;
    discriminator?: string | null;
    avatar?: string | null;
    email?: string | null;
  };

  if (!user?.id) {
    throw redirect(303, '/?auth=discord-user-invalid');
  }

  const existingSession = decodeSession(cookies.get(getSessionCookieName()));
  const desiredCollection =
    (stateRecord.metadata?.collectionId as string | undefined) ?? null;
  const defaultCollectionId = 'TiewhyTCS';
  let mongoUnavailable = false;
  let userRecord: UserDocument;

  try {
    const existingUser = await getUserById(user.id);
    const mergedCollections = new Set<string>([
      ...(existingUser?.collections ?? []),
      ...(existingSession?.collections ?? []),
    ]);
    if (desiredCollection) mergedCollections.add(desiredCollection);
    // TODO: support dynamic default permissions once multi-collection onboarding is built.
    mergedCollections.add(defaultCollectionId);

    const mergedPermissions = normalizeCollectionPermissions({
      ...(existingSession?.collectionPermissions ?? {}),
      ...(existingUser?.collectionPermissions ?? {}),
    });

    if (!mergedPermissions[defaultCollectionId]) {
      mergedPermissions[defaultCollectionId] = {
        role: 'member',
        isAdmin: false,
        canEditPickems: true,
        canInvite: false,
      };
    }

    userRecord = await upsertDiscordUser({
      userId: user.id,
      username: user.username,
      discriminator: user.discriminator ?? null,
      globalName: user.global_name ?? null,
      avatar: user.avatar ?? null,
      email: user.email ?? null,
      collections: Array.from(mergedCollections),
      collectionPermissions: Object.keys(mergedPermissions).length
        ? mergedPermissions
        : undefined,
    });
    userRecord =
      (await applyPendingCollectionPermissionsForDiscordUser(
        userRecord.userId,
        userRecord.username,
      )) ?? userRecord;
  } catch (error) {
    mongoUnavailable = true;
    console.warn(
      '[auth] MongoDB unavailable while saving Discord session',
      error,
    );
    userRecord = {
      userId: user.id,
      username: user.username,
      discriminator: user.discriminator ?? null,
      globalName: user.global_name ?? null,
      avatar: user.avatar ?? null,
      email: user.email ?? null,
      collections: [defaultCollectionId],
      collectionPermissions: {
        [defaultCollectionId]: {
          role: 'member',
          isAdmin: false,
          canEditPickems: true,
          canInvite: false,
        },
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  const sessionPayload = createSessionPayload({
    userId: userRecord.userId,
    username: userRecord.username,
    discriminator: userRecord.discriminator ?? null,
    globalName: userRecord.globalName ?? null,
    avatar: userRecord.avatar ?? null,
    email: userRecord.email ?? null,
    collections: userRecord.collections ?? [],
    collectionPermissions: userRecord.collectionPermissions ?? undefined,
    createdAt:
      existingSession?.createdAt ??
      userRecord.createdAt?.toISOString() ??
      new Date().toISOString(),
  });

  const cookieName = getSessionCookieName();
  cookies.set(
    cookieName,
    encodeSession(sessionPayload),
    getSessionCookieOptions(),
  );

  const redirectTo =
    typeof stateRecord.metadata?.redirectTo === 'string' &&
    stateRecord.metadata.redirectTo.length
      ? stateRecord.metadata.redirectTo
      : desiredCollection
        ? `/${desiredCollection}/dashboard`
        : '/';

  throw redirect(
    303,
    mongoUnavailable ? '/?auth=mongo-unavailable' : redirectTo,
  );
};
