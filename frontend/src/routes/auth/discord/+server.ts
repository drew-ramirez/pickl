import { env } from '$env/dynamic/private';
import { randomUUID } from 'crypto';
import type { RequestHandler } from './$types';
import {
  createStateCookiePayload,
  getStateCookieName,
  getSessionCookieOptions,
} from '$lib/server/auth/session';
import { error, redirect } from '@sveltejs/kit';
import { safeSameOriginPath } from '$lib/server/auth/redirect';

const DISCORD_AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';

export const GET: RequestHandler = async ({ url, cookies }) => {
  const clientId = env.DISCORD_CLIENT_ID;
  const redirectUri = env.DISCORD_REDIRECT_URI;
  const scopes = env.DISCORD_SCOPES || 'identify';

  if (!clientId || !redirectUri) {
    throw error(
      503,
      'Discord OAuth is not configured. Set DISCORD_CLIENT_ID and DISCORD_REDIRECT_URI.',
    );
  }

  const collectionId = url.searchParams.get('collectionId') ?? undefined;
  const redirectTo = safeSameOriginPath(
    url.searchParams.get('redirectTo'),
    collectionId ? `/${encodeURIComponent(collectionId)}/dashboard` : '/',
  );

  const state = randomUUID();
  const stateCookiePayload = createStateCookiePayload(state, {
    redirectTo,
    collectionId,
  });

  cookies.set(getStateCookieName(), stateCookiePayload, {
    ...getSessionCookieOptions(),
    maxAge: 60 * 5,
  });

  const authorizeUrl = new URL(DISCORD_AUTHORIZE_URL);
  authorizeUrl.searchParams.set('client_id', clientId);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('redirect_uri', redirectUri);
  authorizeUrl.searchParams.set('scope', scopes);
  authorizeUrl.searchParams.set('state', state);
  if (url.searchParams.has('prompt')) {
    authorizeUrl.searchParams.set(
      'prompt',
      url.searchParams.get('prompt') ?? 'consent',
    );
  }

  throw redirect(302, authorizeUrl.toString());
};
