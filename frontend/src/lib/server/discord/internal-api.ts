import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { json } from '@sveltejs/kit';

export const INTERNAL_DISCORD_SERVICE = 'discord-bot';
export const INTERNAL_DISCORD_BODY_LIMIT = 16 * 1024;
const SIGNATURE_VERSION = 'v1';
const FRESHNESS_SECONDS = 60;

export type DiscordInternalErrorCode =
  | 'invalid_request'
  | 'invalid_signature'
  | 'replayed_request'
  | 'guild_not_bound'
  | 'collection_manager_required'
  | 'invalid_lobby'
  | 'riot_unavailable'
  | 'player_not_found'
  | 'player_ambiguous'
  | 'preview_expired'
  | 'service_unavailable';

export class DiscordInternalApiError extends Error {
  constructor(
    readonly code: DiscordInternalErrorCode,
    message: string,
    readonly status: number,
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'DiscordInternalApiError';
  }
}

export type DiscordInternalHeaders = {
  service: string;
  timestamp: string;
  requestId: string;
  signature: string;
};

function bodyDigest(body: string): string {
  return createHash('sha256').update(body, 'utf8').digest('hex');
}

export function discordInternalSigningPayload(input: {
  method: string;
  pathname: string;
  timestamp: string;
  requestId: string;
  body: string;
}): string {
  return [
    input.method.toUpperCase(),
    input.pathname,
    input.timestamp,
    input.requestId,
    bodyDigest(input.body),
  ].join('\n');
}

export function createDiscordInternalSignature(
  input: Parameters<typeof discordInternalSigningPayload>[0],
  secret: string,
): string {
  if (secret.length < 32) {
    throw new Error(
      'PICKL_INTERNAL_API_SECRET must contain at least 32 characters.',
    );
  }
  const digest = createHmac('sha256', secret)
    .update(discordInternalSigningPayload(input), 'utf8')
    .digest('hex');
  return `${SIGNATURE_VERSION}=${digest}`;
}

function secureSignatureMatch(received: string, expected: string): boolean {
  const receivedBytes = Buffer.from(received, 'utf8');
  const expectedBytes = Buffer.from(expected, 'utf8');
  return (
    receivedBytes.length === expectedBytes.length &&
    timingSafeEqual(receivedBytes, expectedBytes)
  );
}

function requestHeaders(request: Request): DiscordInternalHeaders {
  return {
    service: request.headers.get('x-pickl-service')?.trim() ?? '',
    timestamp: request.headers.get('x-pickl-timestamp')?.trim() ?? '',
    requestId: request.headers.get('x-pickl-request-id')?.trim() ?? '',
    signature: request.headers.get('x-pickl-signature')?.trim() ?? '',
  };
}

export async function readDiscordInternalBody(
  request: Request,
  maxBytes = INTERNAL_DISCORD_BODY_LIMIT,
): Promise<string> {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new DiscordInternalApiError(
      'invalid_request',
      'Request body exceeds 16 KiB.',
      413,
    );
  }

  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new DiscordInternalApiError(
        'invalid_request',
        'Request body exceeds 16 KiB.',
        413,
      );
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new DiscordInternalApiError(
      'invalid_request',
      'Request body must be valid UTF-8.',
      400,
    );
  }
}

export async function authenticateDiscordInternalRequest(input: {
  request: Request;
  pathname: string;
  body: string;
  secret: string;
  nowMs?: number;
  claimRequestId?: (service: string, requestId: string) => Promise<boolean>;
}): Promise<DiscordInternalHeaders> {
  const headers = requestHeaders(input.request);
  if (input.secret.length < 32) {
    throw new DiscordInternalApiError(
      'service_unavailable',
      'Discord integration is unavailable.',
      503,
      true,
    );
  }
  if (headers.service !== INTERNAL_DISCORD_SERVICE) {
    throw new DiscordInternalApiError(
      'invalid_signature',
      'Request authentication failed.',
      401,
    );
  }
  if (!/^[A-Za-z0-9._:-]{8,128}$/u.test(headers.requestId)) {
    throw new DiscordInternalApiError(
      'invalid_signature',
      'Request authentication failed.',
      401,
    );
  }
  const timestampSeconds = Number(headers.timestamp);
  const nowMs = input.nowMs ?? Date.now();
  if (
    !/^\d{10,13}$/u.test(headers.timestamp) ||
    !Number.isSafeInteger(timestampSeconds) ||
    Math.abs(nowMs - timestampSeconds * 1_000) > FRESHNESS_SECONDS * 1_000
  ) {
    throw new DiscordInternalApiError(
      'invalid_signature',
      'Request timestamp is stale.',
      401,
    );
  }
  const expected = createDiscordInternalSignature(
    {
      method: input.request.method,
      pathname: input.pathname,
      timestamp: headers.timestamp,
      requestId: headers.requestId,
      body: input.body,
    },
    input.secret,
  );
  if (!secureSignatureMatch(headers.signature, expected)) {
    throw new DiscordInternalApiError(
      'invalid_signature',
      'Request authentication failed.',
      401,
    );
  }
  const claim =
    input.claimRequestId ??
    (await import('$lib/server/mongo/discord/service-request-repository'))
      .claimDiscordServiceRequest;
  if (!(await claim(headers.service, headers.requestId))) {
    throw new DiscordInternalApiError(
      'replayed_request',
      'Request id was already used.',
      409,
    );
  }
  return headers;
}

function errorResponse(error: DiscordInternalApiError): Response {
  return json(
    {
      error: {
        code: error.code,
        message: error.message,
        retryable: error.retryable,
      },
    },
    { status: error.status },
  );
}

export async function serveDiscordInternalRequest<T>(input: {
  request: Request;
  pathname: string;
  parse: (value: unknown) => T;
  handle: (value: T) => Promise<unknown>;
}): Promise<Response> {
  try {
    const body = await readDiscordInternalBody(input.request);
    await authenticateDiscordInternalRequest({
      request: input.request,
      pathname: input.pathname,
      body,
      secret: process.env.PICKL_INTERNAL_API_SECRET?.trim() ?? '',
    });
    let raw: unknown;
    try {
      raw = JSON.parse(body);
    } catch {
      throw new DiscordInternalApiError(
        'invalid_request',
        'Request body must be valid JSON.',
        400,
      );
    }
    const parsed = input.parse(raw);
    return json({ data: await input.handle(parsed) });
  } catch (error) {
    if (error instanceof DiscordInternalApiError) return errorResponse(error);
    console.error('[discord-internal] Request failed', {
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
    return errorResponse(
      new DiscordInternalApiError(
        'service_unavailable',
        'Discord integration is temporarily unavailable.',
        503,
        true,
      ),
    );
  }
}
