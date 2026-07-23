import { DiscordInternalApiError } from './internal-api';

type JsonObject = Record<string, unknown>;

export type InteractionContext = {
  guildId: string;
  discordUserId: string;
  interactionId: string;
};

export type SetupLinkRequest = InteractionContext & { permissions: string };
export type InhousePreviewRequest = InteractionContext & {
  lobby: string;
  actorName?: string;
};
export type OptionsRequest = InteractionContext & {
  focused: 'player' | 'scope';
  query: string;
};
export type ProfileRequest = InteractionContext & {
  player: string;
  scope: string;
};

export function parseInhousePublicId(value: string | undefined): string {
  const publicId = value?.trim() ?? '';
  if (!/^[A-Za-z0-9_-]{8,32}$/u.test(publicId)) {
    return invalid('The in-house preview id is invalid.');
  }
  return publicId;
}

function invalid(message: string): never {
  throw new DiscordInternalApiError('invalid_request', message, 400);
}

function object(value: unknown): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return invalid('Request body must be a JSON object.');
  }
  return value as JsonObject;
}

function exactKeys(input: JsonObject, allowed: readonly string[]): void {
  const allowedKeys = new Set(allowed);
  if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
    invalid('Request body contains an unsupported field.');
  }
}

function snowflake(input: JsonObject, key: string): string {
  const value = input[key];
  if (typeof value !== 'string' || !/^\d{1,20}$/u.test(value)) {
    return invalid(`${key} must be a Discord snowflake string.`);
  }
  return value;
}

function boundedString(
  input: JsonObject,
  key: string,
  maxLength: number,
  options: { optional?: boolean; allowEmpty?: boolean } = {},
): string | undefined {
  const value = input[key];
  if (value === undefined && options.optional) return undefined;
  if (typeof value !== 'string') return invalid(`${key} must be a string.`);
  const trimmed = value.trim();
  if (!options.allowEmpty && !trimmed) return invalid(`${key} is required.`);
  if (value.length > maxLength) return invalid(`${key} is too long.`);
  return options.allowEmpty ? value.trim() : trimmed;
}

function context(input: JsonObject): InteractionContext {
  return {
    guildId: snowflake(input, 'guildId'),
    discordUserId: snowflake(input, 'discordUserId'),
    interactionId: snowflake(input, 'interactionId'),
  };
}

export function parseSetupLinkRequest(value: unknown): SetupLinkRequest {
  const input = object(value);
  exactKeys(input, [
    'guildId',
    'discordUserId',
    'interactionId',
    'permissions',
  ]);
  const permissions = boundedString(input, 'permissions', 24);
  if (!permissions || !/^\d+$/u.test(permissions)) {
    return invalid('permissions must be a decimal bit field.');
  }
  return { ...context(input), permissions };
}

export function parseInteractionContext(value: unknown): InteractionContext {
  const input = object(value);
  exactKeys(input, ['guildId', 'discordUserId', 'interactionId']);
  return context(input);
}

export function parseInhousePreviewRequest(
  value: unknown,
): InhousePreviewRequest {
  const input = object(value);
  exactKeys(input, [
    'guildId',
    'discordUserId',
    'interactionId',
    'lobby',
    'actorName',
  ]);
  return {
    ...context(input),
    lobby: boundedString(input, 'lobby', 4_000) ?? '',
    actorName: boundedString(input, 'actorName', 100, { optional: true }),
  };
}

export function parseOptionsRequest(value: unknown): OptionsRequest {
  const input = object(value);
  exactKeys(input, [
    'guildId',
    'discordUserId',
    'interactionId',
    'focused',
    'query',
  ]);
  const focused = boundedString(input, 'focused', 16);
  if (focused !== 'player' && focused !== 'scope') {
    return invalid('focused must be player or scope.');
  }
  return {
    ...context(input),
    focused,
    query: boundedString(input, 'query', 100, { allowEmpty: true }) ?? '',
  };
}

export function parseProfileRequest(value: unknown): ProfileRequest {
  const input = object(value);
  exactKeys(input, [
    'guildId',
    'discordUserId',
    'interactionId',
    'player',
    'scope',
  ]);
  return {
    ...context(input),
    player: boundedString(input, 'player', 100) ?? '',
    scope: boundedString(input, 'scope', 100, { allowEmpty: true }) ?? '',
  };
}
