import type { RequestHandler } from './$types';
import { parseProfileRequest } from '$lib/server/discord/contract';
import { getProfile } from '$lib/server/discord/integration-service';
import { serveDiscordInternalRequest } from '$lib/server/discord/internal-api';

export const POST: RequestHandler = async ({ request, url }) =>
  serveDiscordInternalRequest({
    request,
    pathname: url.pathname,
    parse: parseProfileRequest,
    handle: (body) => getProfile(body, url.origin),
  });
