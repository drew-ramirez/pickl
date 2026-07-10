import type { RequestHandler } from './$types';
import {
  getSessionCookieName,
  getSessionCookieOptions,
} from '$lib/server/auth/session';
import { redirect } from '@sveltejs/kit';

export const POST: RequestHandler = async ({ cookies, url }) => {
  const redirectTo = url.searchParams.get('redirectTo') ?? '/';
  cookies.delete(getSessionCookieName(), getSessionCookieOptions());
  throw redirect(303, redirectTo);
};
