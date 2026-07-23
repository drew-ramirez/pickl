import type { RequestHandler } from './$types';
import { parseInhousePreviewRequest } from '$lib/server/discord/contract';
import { createInhousePreview } from '$lib/server/discord/integration-service';
import { serveDiscordInternalRequest } from '$lib/server/discord/internal-api';

export const POST: RequestHandler = async ({ request, url }) =>
  serveDiscordInternalRequest({
    request,
    pathname: url.pathname,
    parse: parseInhousePreviewRequest,
    handle: createInhousePreview,
  });
