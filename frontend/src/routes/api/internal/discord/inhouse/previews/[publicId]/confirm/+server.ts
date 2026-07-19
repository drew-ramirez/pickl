import type { RequestHandler } from './$types';
import {
  parseInhousePublicId,
  parseInteractionContext,
} from '$lib/server/discord/contract';
import { confirmInhousePreview } from '$lib/server/discord/integration-service';
import { serveDiscordInternalRequest } from '$lib/server/discord/internal-api';

export const POST: RequestHandler = async ({ request, url, params }) =>
  serveDiscordInternalRequest({
    request,
    pathname: url.pathname,
    parse: parseInteractionContext,
    handle: (body) =>
      confirmInhousePreview(
        body,
        parseInhousePublicId(params.publicId),
        url.origin,
      ),
  });
