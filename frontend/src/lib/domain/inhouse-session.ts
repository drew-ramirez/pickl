import type { Role } from '$lib/types/player';
import {
  accountRoutingRegionForPlatform,
  normalizeCollectionPlayerPeakRank,
  normalizeCollectionPlayerRank,
  normalizeRiotPlatformId,
  type RiotAccountRegion,
  type RiotPlatformId,
} from '$lib/types/collection-player';
import {
  defaultRankPoints,
  lobbyIdentityKey,
  rankBucketValues,
  sanitizeInhouseParticipantCount,
  sanitizeLobbyText,
  type DraftLobbyState,
  type InhouseParticipantCount,
  type RankBucket,
} from '$lib/utils/inhouse-draft';

export type VerifiedRiotIdentitySnapshot = {
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: RiotPlatformId;
  accountRegion: RiotAccountRegion;
  profileIconId: number | null;
  lastRank?: string | null;
};

export type InhouseSessionParticipant = {
  displayName: string;
  riotId: string;
  puuid: string | null;
  profileIconId?: number | null;
  peakRank?: string | null;
  lastRank?: string | null;
  primaryRole?: Role | null;
  secondaryRole?: Role | null;
  roles?: Role[];
  rankBucket?: RankBucket;
  draftPoints?: number;
  verifiedRiotIdentity?: VerifiedRiotIdentitySnapshot | null;
};

export type InhouseSessionSeed = {
  participants: InhouseSessionParticipant[];
  participantCount: InhouseParticipantCount;
  region: string;
  rankPoints: Record<RankBucket, number>;
};

function sanitizedRankPoints(value: unknown): Record<RankBucket, number> {
  const input =
    value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : {};
  return Object.fromEntries(
    rankBucketValues.map((rank) => {
      const raw = Number(input[rank]);
      return [
        rank,
        Number.isFinite(raw)
          ? Math.min(99, Math.max(0, Math.round(raw)))
          : defaultRankPoints[rank],
      ];
    }),
  ) as Record<RankBucket, number>;
}

function sanitizedParticipant(
  value: unknown,
): InhouseSessionParticipant | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  const riotId = sanitizeLobbyText(
    String(input.riotId ?? input.displayName ?? ''),
  );
  const displayName = sanitizeLobbyText(String(input.displayName ?? riotId));
  if (!riotId || !displayName) return null;
  const roles = Array.isArray(input.roles)
    ? input.roles.filter((role): role is Role =>
        ['Top', 'Jungle', 'Middle', 'Bot', 'Support'].includes(String(role)),
      )
    : [];
  const rankBucket = rankBucketValues.includes(input.rankBucket as RankBucket)
    ? (input.rankBucket as RankBucket)
    : 'Unranked';
  const points = Number(input.draftPoints);
  const puuid =
    typeof input.puuid === 'string' && input.puuid.trim()
      ? input.puuid.trim()
      : null;
  const verifiedInput =
    input.verifiedRiotIdentity &&
    typeof input.verifiedRiotIdentity === 'object' &&
    !Array.isArray(input.verifiedRiotIdentity)
      ? (input.verifiedRiotIdentity as Record<string, unknown>)
      : null;
  let verifiedRiotIdentity: VerifiedRiotIdentitySnapshot | null = null;
  if (verifiedInput && puuid) {
    const verifiedPuuid = String(verifiedInput.puuid ?? '').trim();
    const verifiedRiotId = sanitizeLobbyText(
      String(verifiedInput.riotId ?? ''),
    );
    const gameName = sanitizeLobbyText(String(verifiedInput.gameName ?? ''));
    const tagLine = sanitizeLobbyText(String(verifiedInput.tagLine ?? ''));
    const platformId = normalizeRiotPlatformId(verifiedInput.platformId);
    const accountRegion = String(verifiedInput.accountRegion ?? '').trim();
    const profileIconId =
      typeof verifiedInput.profileIconId === 'number' &&
      Number.isFinite(verifiedInput.profileIconId)
        ? verifiedInput.profileIconId
        : null;
    const verifiedLastRank = normalizeCollectionPlayerRank(
      verifiedInput.lastRank,
    );
    if (
      verifiedPuuid === puuid &&
      lobbyIdentityKey(verifiedRiotId) === lobbyIdentityKey(riotId) &&
      lobbyIdentityKey(verifiedRiotId) ===
        lobbyIdentityKey(`${gameName}#${tagLine}`) &&
      platformId &&
      accountRegion === accountRoutingRegionForPlatform(platformId)
    ) {
      verifiedRiotIdentity = {
        puuid,
        riotId: verifiedRiotId,
        gameName,
        tagLine,
        platformId,
        accountRegion,
        profileIconId,
        lastRank: verifiedLastRank,
      };
    }
  }

  return {
    displayName,
    riotId,
    puuid,
    profileIconId:
      typeof input.profileIconId === 'number' &&
      Number.isFinite(input.profileIconId)
        ? input.profileIconId
        : null,
    peakRank: normalizeCollectionPlayerPeakRank(input.peakRank),
    lastRank: normalizeCollectionPlayerRank(input.lastRank),
    primaryRole: roles[0] ?? 'N/A',
    secondaryRole: roles[1] ?? 'N/A',
    roles,
    rankBucket,
    draftPoints: Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0,
    verifiedRiotIdentity,
  };
}

export function sanitizeInhouseSessionSeed(value: unknown): InhouseSessionSeed {
  const input =
    value && typeof value === 'object'
      ? (value as Record<string, unknown>)
      : {};
  const participantCount = sanitizeInhouseParticipantCount(
    input.participantCount,
  );
  const seen = new Set<string>();
  const participants = (
    Array.isArray(input.participants) ? input.participants : []
  )
    .map(sanitizedParticipant)
    .filter((participant): participant is InhouseSessionParticipant => {
      if (!participant) return false;
      const key = lobbyIdentityKey(participant.riotId);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, participantCount);

  return {
    participants,
    participantCount,
    region:
      sanitizeLobbyText(String(input.region ?? 'na')).toLowerCase() || 'na',
    rankPoints: sanitizedRankPoints(input.rankPoints),
  };
}

export function buildInhouseDraftAutosaveKey(
  publicId: string,
  discordUserId: string,
): string {
  return `inhouse-draft:${encodeURIComponent(publicId)}:${encodeURIComponent(discordUserId)}`;
}

export function canSavePendingMatch(
  participantCount: number,
  teamCount: number,
  teamSizes: number[],
): boolean {
  return (
    participantCount === 10 &&
    teamCount === 2 &&
    teamSizes.length === 2 &&
    teamSizes.every((size) => size === 5)
  );
}

export function seedToDraftLobbyState(
  seed: InhouseSessionSeed,
): DraftLobbyState {
  return {
    participantCount: seed.participantCount,
    opggRegion: seed.region,
    rankPoints: { ...seed.rankPoints },
    players: seed.participants.map((participant) => ({
      timestamp: '',
      twitchUsername: participant.displayName,
      riotId: participant.riotId,
      peakRank: participant.peakRank ?? 'Unranked',
      lastRank: participant.lastRank ?? participant.rankBucket ?? 'Unranked',
      primaryRole: participant.roles?.[0] ?? 'N/A',
      secondaryRole: participant.roles?.[1] ?? 'N/A',
      roles: participant.roles ?? [],
      playerType: 'Primary Player',
      availableDuringSchedule: true,
      wantsCaptain: false,
      puuid: participant.puuid,
      profileIconId: participant.profileIconId ?? null,
      lobbyId: lobbyIdentityKey(participant.riotId),
      displayName: participant.displayName,
      source: participant.verifiedRiotIdentity
        ? 'verified'
        : participant.puuid
          ? 'known'
          : 'lobby',
      rankBucket: participant.rankBucket ?? 'Unranked',
      draftPoints: participant.draftPoints ?? 0,
      matchedRiotId: participant.puuid ? participant.riotId : null,
    })),
  };
}
