import { env } from '$env/dynamic/private';
import { error, type RequestEvent } from '@sveltejs/kit';

const HEADER = 'x-admin-token';

function extractToken(event: RequestEvent): string | null {
  const headerToken = event.request.headers.get(HEADER);
  if (headerToken) return headerToken;

  const authorization = event.request.headers.get('authorization');
  if (!authorization) return null;

  const [scheme, value] = authorization.split(/\s+/);
  if (!scheme || !value) return null;

  if (scheme.toLowerCase() === 'bearer') {
    return value;
  }

  return null;
}

export function requireAdmin(event: RequestEvent): void {
  const expected = env.ADMIN_API_TOKEN;

  if (!expected) {
    throw error(
      503,
      'ADMIN_API_TOKEN is not configured. Set this environment variable to secure admin endpoints.',
    );
  }

  const provided = extractToken(event);

  if (!provided || provided !== expected) {
    throw error(401, 'Unauthorized');
  }
}
