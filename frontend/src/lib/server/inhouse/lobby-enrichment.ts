import {
  extractLobbyParticipantNames,
  lobbyParticipantKey,
} from '$lib/domain/inhouse-lobby';
import {
  sanitizeInhouseSessionSeed,
  type InhouseSessionParticipant,
  type InhouseSessionSeed,
} from '$lib/domain/inhouse-session';
import { createCollectionPlayerIdentityResolver } from '$lib/server/collection-players/identity-resolver';
import { parseRiotIdForImport } from '$lib/server/collection-players/importer';
import { listCollectionPlayers } from '$lib/server/mongo/collections/players-repository';
import {
  resolveRiotProfileByRiotId,
  riotProfileApiConfigured,
  type ResolvedRiotProfile,
} from '$lib/server/riot/profile-sync';
import {
  collectionPlayerToDraftPlayer,
  normalizeCollectionPlayerPeakRank,
  normalizeCollectionPlayerRank,
  type CollectionPlayerDocument,
  type RiotPlatformId,
} from '$lib/types/collection-player';
import {
  defaultRankPoints,
  lobbyPlayerRoles,
  opggRegionOptions,
  rankBucketForPlayer,
  rankBucketValues,
  type InhouseParticipantCount,
  type RankBucket,
} from '$lib/utils/inhouse-draft';

export type EnrichedLobbyResult =
  | { ok: true; seed: InhouseSessionSeed }
  | { ok: false; error: string };

function participantFromPlayer(
  player: CollectionPlayerDocument,
): InhouseSessionParticipant {
  const draftPlayer = collectionPlayerToDraftPlayer(player);
  const rankBucket = rankBucketForPlayer(draftPlayer);
  return {
    displayName: player.riotId,
    riotId: player.riotId,
    puuid: player.puuid,
    profileIconId: player.profileIconId ?? null,
    peakRank: normalizeCollectionPlayerPeakRank(player.peakRank),
    lastRank: normalizeCollectionPlayerRank(player.lastRank),
    roles: lobbyPlayerRoles(draftPlayer),
    rankBucket,
    draftPoints: defaultRankPoints[rankBucket],
  };
}

function participantFromBareName(name: string): InhouseSessionParticipant {
  return {
    displayName: name,
    riotId: name,
    puuid: null,
    peakRank: null,
    lastRank: null,
    roles: [],
    rankBucket: 'Unranked',
    draftPoints: defaultRankPoints.Unranked,
  };
}

function participantFromVerifiedProfile(
  profile: ResolvedRiotProfile,
): InhouseSessionParticipant {
  const lastRank = profile.currentRankResolved
    ? normalizeCollectionPlayerRank(profile.currentRank)
    : null;
  const rankBucket =
    lastRank && rankBucketValues.includes(lastRank as RankBucket)
      ? (lastRank as RankBucket)
      : 'Unranked';
  return {
    displayName: profile.riotId,
    riotId: profile.riotId,
    puuid: profile.puuid,
    profileIconId: profile.profileIconId,
    peakRank: null,
    lastRank,
    roles: [],
    rankBucket,
    draftPoints: defaultRankPoints[rankBucket],
    verifiedRiotIdentity: {
      puuid: profile.puuid,
      riotId: profile.riotId,
      gameName: profile.gameName,
      tagLine: profile.tagLine,
      platformId: profile.platformId,
      accountRegion: profile.accountRegion,
      profileIconId: profile.profileIconId,
      lastRank,
    },
  };
}

export async function enrichInhouseLobby(input: {
  rawText: string;
  collectionId: string;
  platformId: RiotPlatformId;
}): Promise<EnrichedLobbyResult> {
  const names = extractLobbyParticipantNames(input.rawText);
  if (![6, 8, 10].includes(names.length)) {
    return {
      ok: false,
      error: 'Enter exactly 6, 8, or 10 unique lobby participants.',
    };
  }

  const players = await listCollectionPlayers(input.collectionId);
  const resolver = createCollectionPlayerIdentityResolver(players);
  const playersByPuuid = new Map(
    players.map((player) => [player.puuid, player]),
  );
  const participants: InhouseSessionParticipant[] = [];
  const seenIdentities = new Set<string>();

  function appendParticipant(participant: InhouseSessionParticipant): boolean {
    const key = participant.puuid
      ? `puuid:${participant.puuid}`
      : `guest:${lobbyParticipantKey(participant.riotId)}`;
    if (seenIdentities.has(key)) return false;
    seenIdentities.add(key);
    participants.push(participant);
    return true;
  }

  for (const name of names) {
    const collectionMatch = resolver.lookup(name);
    if (collectionMatch.status === 'ambiguous') {
      return {
        ok: false,
        error: `${name} matches multiple collection players. Use a full Riot ID in the form Game Name#TAG.`,
      };
    }
    if (collectionMatch.status === 'resolved') {
      if (
        !appendParticipant(
          participantFromPlayer(collectionMatch.identity.player),
        )
      ) {
        return {
          ok: false,
          error: `${name} duplicates another lobby participant.`,
        };
      }
      continue;
    }

    const riotId = parseRiotIdForImport(name);
    if (riotId) {
      if (!riotProfileApiConfigured()) {
        return {
          ok: false,
          error: `Riot lookup is unavailable for ${riotId.riotId}.`,
        };
      }
      const profile = await resolveRiotProfileByRiotId({
        gameName: riotId.gameName,
        tagLine: riotId.tagLine,
        platformId: input.platformId,
      });
      if (!profile) {
        return {
          ok: false,
          error: `Riot account ${riotId.riotId} was not found.`,
        };
      }
      const existingByPuuid = playersByPuuid.get(profile.puuid);
      const participant = existingByPuuid
        ? participantFromPlayer(existingByPuuid)
        : participantFromVerifiedProfile(profile);
      if (!appendParticipant(participant)) {
        return {
          ok: false,
          error: `${name} duplicates another lobby participant.`,
        };
      }
      continue;
    }

    if (!appendParticipant(participantFromBareName(name))) {
      return {
        ok: false,
        error: `${name} duplicates another lobby participant.`,
      };
    }
  }

  return {
    ok: true,
    seed: sanitizeInhouseSessionSeed({
      participants,
      participantCount: names.length as InhouseParticipantCount,
      region:
        opggRegionOptions.find((option) => option.label === input.platformId)
          ?.value ?? 'na',
      rankPoints: defaultRankPoints,
    }),
  };
}
