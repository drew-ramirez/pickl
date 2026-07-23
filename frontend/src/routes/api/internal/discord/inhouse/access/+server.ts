import type { RequestHandler } from './$types';
import { parseInteractionContext } from '$lib/server/discord/contract';
import { getInhouseAccess } from '$lib/server/discord/integration-service';
import { serveDiscordInternalRequest } from '$lib/server/discord/internal-api';

export const POST: RequestHandler = async ({ request, url }) =>
  serveDiscordInternalRequest({
    request,
    pathname: url.pathname,
    parse: parseInteractionContext,
    handle: getInhouseAccess,
  });
