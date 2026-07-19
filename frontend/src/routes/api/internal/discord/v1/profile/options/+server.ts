import type { RequestHandler } from './$types';
import { parseOptionsRequest } from '$lib/server/discord/contract';
import { getProfileOptions } from '$lib/server/discord/integration-service';
import { serveDiscordInternalRequest } from '$lib/server/discord/internal-api';

export const POST: RequestHandler = async ({ request, url }) =>
  serveDiscordInternalRequest({
    request,
    pathname: url.pathname,
    parse: parseOptionsRequest,
    handle: getProfileOptions,
  });
