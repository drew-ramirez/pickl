import { env } from '$env/dynamic/private';
import type { RequestEvent } from '@sveltejs/kit';

export function hasAdminToken(event: Pick<RequestEvent, 'request'>): boolean {
  const expected = env.ADMIN_API_TOKEN;
  if (!expected) return false;

  const headerToken = event.request.headers.get('x-admin-token');
  if (headerToken && headerToken === expected) return true;

  const authorization = event.request.headers.get('authorization');
  if (!authorization) return false;
  const [scheme, value] = authorization.split(/\s+/);
  if (!scheme || !value) return false;
  return scheme.toLowerCase() === 'bearer' && value === expected;
}
