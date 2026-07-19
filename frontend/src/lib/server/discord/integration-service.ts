import { env } from '$env/dynamic/private';
import { canManageMatches } from '$lib/permissions/collection-permissions';
import { enrichInhouseLobby } from '$lib/server/inhouse/lobby-enrichment';
import { createCollectionPlayerIdentityResolver } from '$lib/server/collection-players/identity-resolver';
import {
  activateInhouseDraftSession,
  createInhouseDraftPreview,
  dismissInhouseDraftPreview,
  getInhouseDraftSession,
  getInhouseDraftSessionBySourceInteractionId,
} from '$lib/server/mongo/draft/inhouse-sessions-repository';
import { getDiscordGuildBinding } from '$lib/server/mongo/discord/repository';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import { listTournaments } from '$lib/server/mongo/tournaments/repository';
import { getUserById } from '$lib/server/mongo/users/identity-repository';
import { loadPickupSeasons, loadStats } from '$lib/server/stats-aggregator';
import { collectionPlayerAliasKey } from '$lib/types/collection-player';
import { createSignedDiscordSetupToken } from './setup-token';
import type {
  InhousePreviewRequest,
  InteractionContext,
  OptionsRequest,
  ProfileRequest,
  SetupLinkRequest,
} from './contract';
import { DiscordInternalApiError } from './internal-api';

const MANAGE_GUILD = 1n << 5n;
const MAX_CHOICES = 25;

function applicationOrigin(fallback: string): string {
  const configured =
    process.env.PUBLIC_APP_URL?.trim() || env.ORIGIN?.trim() || fallback;
  try {
    const url = new URL(configured);
    if (url.protocol === 'https:' || url.protocol === 'http:')
      return url.origin;
  } catch {
    // The deployment configuration is checked below.
  }
  throw new DiscordInternalApiError(
    'service_unavailable',
    'Discord integration is unavailable.',
    503,
    true,
  );
}

function setupSecret(): string {
  return (
    env.DISCORD_SETUP_SECRET?.trim() ||
    env.PICKL_INTERNAL_API_SECRET?.trim() ||
    env.SESSION_SECRET?.trim() ||
    ''
  );
}

async function requireBinding(context: InteractionContext) {
  const binding = await getDiscordGuildBinding(context.guildId);
  if (!binding) {
    throw new DiscordInternalApiError(
      'guild_not_bound',
      'This server is not connected to a PickL collection.',
      404,
    );
  }
  return binding;
}

async function requireManager(context: InteractionContext) {
  const binding = await requireBinding(context);
  const user = await getUserById(context.discordUserId);
  if (!user || !canManageMatches(user, binding.collectionId)) {
    throw new DiscordInternalApiError(
      'collection_manager_required',
      'Collection manager permissions are required.',
      403,
    );
  }
  return binding;
}

function parseProfileScope(value: string) {
  if (!value || value === 'all') return undefined;
  if (value === 'inhouse-only' || value === 'pickups') {
    return { scope: 'pickup' as const };
  }
  const [kind, id, stageId, extra] = value
    .split(':')
    .map((part) => part.trim());
  if (!id || extra) {
    throw new DiscordInternalApiError(
      'invalid_request',
      'The requested profile scope is invalid.',
      400,
    );
  }
  if (kind === 'inhouse' && !stageId) {
    return { scope: 'pickup' as const, inhouseSeason: id };
  }
  if (kind === 'tournament') {
    return {
      scope: 'tournament' as const,
      tournamentId: id,
      tournamentStageId: stageId || undefined,
    };
  }
  throw new DiscordInternalApiError(
    'invalid_request',
    'The requested profile scope is invalid.',
    400,
  );
}

function previewDto(session: {
  publicId: string;
  expiresAt: Date;
  seed: {
    participantCount: number;
    participants: Array<{ displayName: string }>;
  };
}) {
  return {
    publicId: session.publicId,
    participantCount: session.seed.participantCount,
    roster: session.seed.participants.map(
      (participant) => participant.displayName,
    ),
    expiresAt: session.expiresAt.toISOString(),
  };
}

export function createSetupLink(
  request: SetupLinkRequest,
  fallbackOrigin: string,
) {
  let permissions: bigint;
  try {
    permissions = BigInt(request.permissions);
  } catch {
    permissions = 0n;
  }
  if ((permissions & MANAGE_GUILD) === 0n) {
    throw new DiscordInternalApiError(
      'collection_manager_required',
      'Discord Manage Server permission is required.',
      403,
    );
  }
  const secret = setupSecret();
  if (secret.length < 32) {
    throw new DiscordInternalApiError(
      'service_unavailable',
      'Discord setup is unavailable.',
      503,
      true,
    );
  }
  const expiresAt = Date.now() + 10 * 60 * 1_000;
  const token = createSignedDiscordSetupToken(
    {
      guildId: request.guildId,
      userId: request.discordUserId,
      canManageGuild: true,
      expiresAt,
    },
    secret,
  );
  const setupUrl = new URL(
    '/integrations/discord/setup',
    applicationOrigin(fallbackOrigin),
  );
  setupUrl.searchParams.set('token', token);
  return {
    setupUrl: setupUrl.toString(),
    expiresAt: new Date(expiresAt).toISOString(),
  };
}

export async function getInhouseAccess(context: InteractionContext) {
  await requireManager(context);
  return { allowed: true };
}

export async function createInhousePreview(request: InhousePreviewRequest) {
  const binding = await requireManager(request);
  const existing = await getInhouseDraftSessionBySourceInteractionId(
    request.interactionId,
  );
  if (
    existing &&
    existing.guildId === binding.guildId &&
    existing.creatorDiscordUserId === request.discordUserId
  ) {
    return previewDto(existing);
  }
  const enriched = await enrichInhouseLobby({
    rawText: request.lobby,
    collectionId: binding.collectionId,
    platformId: binding.defaultPlatformId,
  });
  if (!enriched.ok) {
    const riotUnavailable = enriched.error
      .toLowerCase()
      .includes('unavailable');
    throw new DiscordInternalApiError(
      riotUnavailable ? 'riot_unavailable' : 'invalid_lobby',
      enriched.error,
      riotUnavailable ? 503 : 400,
      riotUnavailable,
    );
  }
  const preview = await createInhouseDraftPreview({
    collectionId: binding.collectionId,
    guildId: binding.guildId,
    creatorDiscordUserId: request.discordUserId,
    platformId: binding.defaultPlatformId,
    sourceInteractionId: request.interactionId,
    seed: enriched.seed,
  });
  return previewDto(preview);
}

export async function confirmInhousePreview(
  request: InteractionContext,
  publicId: string,
  fallbackOrigin: string,
) {
  const binding = await requireManager(request);
  const activation = await activateInhouseDraftSession({
    publicId,
    guildId: binding.guildId,
  });
  if (!activation) {
    throw new DiscordInternalApiError(
      'preview_expired',
      'This in-house preview expired or is no longer available.',
      410,
    );
  }
  const { session, alreadyActive } = activation;
  const draftUrl = new URL(
    `/d/${encodeURIComponent(session.publicId)}`,
    applicationOrigin(fallbackOrigin),
  ).toString();
  return { ...previewDto(session), draftUrl, alreadyActive };
}

export async function dismissInhousePreview(
  request: InteractionContext,
  publicId: string,
) {
  const binding = await requireManager(request);
  const existing = await getInhouseDraftSession(publicId);
  if (!existing || existing.guildId !== binding.guildId) {
    throw new DiscordInternalApiError(
      'preview_expired',
      'This in-house preview expired or is no longer available.',
      410,
    );
  }
  const session = await dismissInhouseDraftPreview(publicId, binding.guildId);
  return { publicId, state: session?.state ?? existing.state };
}

export async function getProfileOptions(request: OptionsRequest) {
  const binding = await requireBinding(request);
  const query = request.query.toLowerCase();
  let choices: Array<{ name: string; value: string }>;
  if (request.focused === 'scope') {
    const [tournaments, seasons] = await Promise.all([
      listTournaments(binding.collectionId),
      loadPickupSeasons(binding.collectionId),
    ]);
    choices = [
      { name: 'All collection games', value: 'all' },
      { name: 'All customs', value: 'inhouse-only' },
      ...seasons.map((season) => ({
        name: `Customs · ${season.label}`,
        value: `inhouse:${season.id}`,
      })),
      ...tournaments.flatMap((tournament) => [
        {
          name: `Tournament · ${tournament.name}`,
          value: `tournament:${tournament.tournamentId}`,
        },
        ...(tournament.stages ?? []).map((stage) => ({
          name: `${tournament.name} · ${stage.name}`,
          value: `tournament:${tournament.tournamentId}:${stage.stageId}`,
        })),
      ]),
    ];
  } else {
    const players = await listCollectionPlayers(binding.collectionId);
    choices = players.flatMap((player) => [
      { name: player.riotId, value: player.riotId },
      ...(player.localAliases ?? []).map((alias) => ({
        name: `${alias.name} → ${player.riotId}`,
        value: alias.name,
      })),
    ]);
  }
  const deduped = new Map<string, { name: string; value: string }>();
  for (const choice of choices) {
    if (query && !choice.name.toLowerCase().includes(query)) continue;
    const key = choice.value.toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, {
        name: choice.name.slice(0, 100),
        value: choice.value.slice(0, 100),
      });
    }
  }
  return { choices: Array.from(deduped.values()).slice(0, MAX_CHOICES) };
}

function matchingPuuids(
  requested: string,
  players: Awaited<ReturnType<typeof listCollectionPlayers>>,
): Set<string> {
  const key = collectionPlayerAliasKey(requested);
  const matches = new Set<string>();
  for (const player of players) {
    const aliases = [
      player.riotId,
      player.gameName,
      ...(player.aliases ?? []).flatMap((alias) => [
        alias.riotId,
        alias.gameName,
      ]),
      ...(player.localAliases ?? []).map((alias) => alias.name),
    ];
    if (aliases.some((alias) => collectionPlayerAliasKey(alias) === key)) {
      matches.add(player.puuid);
    }
  }
  return matches;
}

export async function getProfile(
  request: ProfileRequest,
  fallbackOrigin: string,
) {
  const binding = await requireBinding(request);
  const players = await listCollectionPlayers(binding.collectionId);
  const matches = matchingPuuids(request.player, players);
  if (matches.size === 0) {
    throw new DiscordInternalApiError(
      'player_not_found',
      'That player was not found. Use autocomplete to choose an exact identity.',
      404,
    );
  }
  if (matches.size > 1) {
    throw new DiscordInternalApiError(
      'player_ambiguous',
      'That player name is ambiguous. Use autocomplete to choose an exact identity.',
      409,
    );
  }
  const resolved = createCollectionPlayerIdentityResolver(players).resolve(
    request.player,
  );
  if (!resolved) {
    throw new DiscordInternalApiError(
      'player_ambiguous',
      'That player name is ambiguous. Use autocomplete to choose an exact identity.',
      409,
    );
  }
  const scope = parseProfileScope(request.scope);
  const stats = await loadStats(binding.collectionId, scope, {
    sections: ['players'],
  });
  const row = stats.playerDetails.find(
    (player) =>
      player.name.toLowerCase() === resolved.displayName.toLowerCase(),
  );
  const dashboardUrl = new URL(
    `/${encodeURIComponent(binding.collectionId)}/dashboard/players`,
    applicationOrigin(fallbackOrigin),
  );
  if (request.scope && request.scope !== 'all') {
    dashboardUrl.searchParams.set('scope', request.scope);
  }
  const player = resolved.player;
  return {
    displayName: resolved.displayName,
    dashboardUrl: dashboardUrl.toString(),
    roles: [player.primaryRole, player.secondaryRole].filter(
      (role): role is NonNullable<typeof role> =>
        Boolean(role && role !== 'N/A'),
    ),
    rank:
      player.peakRank && player.peakRank !== 'Unranked'
        ? player.peakRank
        : player.lastRank || null,
    stats: {
      games: row?.games ?? 0,
      wins: row?.wins ?? 0,
      losses: row?.losses ?? 0,
      winRate: row?.winRate ?? '0%',
      kda: row?.kda ?? '--',
      damagePerMin: row?.damagePerMin ?? '--',
      goldPerMin: row?.goldPerMin ?? '--',
      csPerMin: row?.csPerMin ?? '--',
      visionScorePerGame: row?.visionScorePerGame ?? '--',
      signatureChampion: row?.signatureChampion ?? '--',
    },
  };
}
