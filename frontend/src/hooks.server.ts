import { redirect, type Handle } from '@sveltejs/kit';
import { canonicalCollectionPath } from '$lib/domain/collection-branding';
import {
  decodeSession,
  getSessionCookieName,
  getSessionCookieOptions,
} from '$lib/server/auth/session';

export const handle: Handle = async ({ event, resolve }) => {
  const canonicalPath = canonicalCollectionPath(event.url.pathname);
  if (canonicalPath !== event.url.pathname)
    redirect(308, canonicalPath + event.url.search);
  const cookieName = getSessionCookieName();
  const rawSession = event.cookies.get(cookieName);
  const session = decodeSession(rawSession);

  if (!session && rawSession) {
    // Remove invalid or expired session cookies to avoid repeated parsing work.
    event.cookies.delete(cookieName, getSessionCookieOptions());
  }

  event.locals.session = session;

  return resolve(event);
};
