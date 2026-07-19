import type { RequestHandler } from './$types';
import { parseSetupLinkRequest } from '$lib/server/discord/contract';
import { createSetupLink } from '$lib/server/discord/integration-service';
import { serveDiscordInternalRequest } from '$lib/server/discord/internal-api';

export const POST: RequestHandler = async ({ request, url }) =>
  serveDiscordInternalRequest({
    request,
    pathname: url.pathname,
    parse: parseSetupLinkRequest,
    handle: async (body) => createSetupLink(body, url.origin),
  });
