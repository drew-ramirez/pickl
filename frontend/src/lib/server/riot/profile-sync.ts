import { env } from '$env/dynamic/private';
import type {
  TournamentTeamDocument,
  TournamentTeamPlayer,
} from '$lib/server/mongo/tournaments/repository';
import {
  DEFAULT_RIOT_PLATFORM_ID,
  accountRoutingRegionForPlatform,
  formatRiotId,
  normalizeCollectionPlayerRank,
  normalizeRiotPlatformId,
  type RiotAccountRegion,
  type RiotPlatformId,
} from '$lib/types/collection-player';

const RIOT_API_KEY = env.RIOT_API_KEY ?? null;
const DEFAULT_SUMMONER_PLATFORM =
  normalizeRiotPlatformId(env.RIOT_SUMMONER_PLATFORM) ??
  DEFAULT_RIOT_PLATFORM_ID;
const RIOT_ACCOUNT_REGION = normalizeAccountRegion(env.RIOT_ACCOUNT_REGION);
const PROFILE_TTL_MS = Number(env.RIOT_PROFILE_TTL_MS ?? 1000 * 60 * 60 * 12); //12 hours
// remember switch the default back to something like 1000 * 60 * 60 * 12 (12h) or longer to avoid hammering the riot api

export type RiotAccountResponse = {
  puuid: string;
  gameName?: string;
  tagLine?: string;
};

export type RiotSummonerResponse = {
  profileIconId: number;
};

export type RiotLeagueEntryResponse = {
  queueType?: string;
  tier?: string;
  rank?: string;
};

export type ResolvedRiotProfile = {
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: RiotPlatformId;
  accountRegion: RiotAccountRegion;
  profileIconId: number | null;
  currentRank: string | null;
  currentRankResolved: boolean;
};

function normalizeAccountRegion(value: unknown): RiotAccountRegion | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return normalized === 'americas' ||
    normalized === 'asia' ||
    normalized === 'europe' ||
    normalized === 'sea'
    ? normalized
    : null;
}

export function riotProfileApiConfigured(): boolean {
  return Boolean(RIOT_API_KEY);
}

export function defaultRiotProfilePlatform(): RiotPlatformId {
  return DEFAULT_SUMMONER_PLATFORM;
}

function isFresh(lastSyncedAt?: Date | null): boolean {
  if (!lastSyncedAt) return false;
  return Date.now() - lastSyncedAt.getTime() < PROFILE_TTL_MS;
}

export function splitRiotId(
  riotId: string | null,
): { gameName: string; tagLine: string } | null {
  if (!riotId) return null;
  const parts = riotId.split('#');
  if (parts.length !== 2) return null;
  const [gameName, tagLine] = parts.map((part) => part.trim());
  if (!gameName?.length || !tagLine?.length) return null;
  return { gameName, tagLine };
}

export async function fetchRiotAccountByRiotId(
  gameName: string,
  tagLine: string,
  accountRegion: RiotAccountRegion,
): Promise<RiotAccountResponse | null> {
  if (!RIOT_API_KEY) return null;
  const url = `https://${accountRegion}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(
    gameName,
  )}/${encodeURIComponent(tagLine)}`;
  const response = await fetch(url, {
    headers: { 'X-Riot-Token': RIOT_API_KEY },
  });
  if (!response.ok) return null;
  const payload = (await response.json()) as RiotAccountResponse;
  //info('[riot profile sync] account lookup', { gameName, tagLine, found: Boolean(payload?.puuid) });
  return payload;
}

export async function fetchRiotSummonerByPuuid(
  puuid: string,
  platformId: RiotPlatformId,
): Promise<RiotSummonerResponse | null> {
  if (!RIOT_API_KEY) return null;
  const url = `https://${platformId.toLowerCase()}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(
    puuid,
  )}`;
  const response = await fetch(url, {
    headers: { 'X-Riot-Token': RIOT_API_KEY },
  });
  if (!response.ok) return null;
  const payload = (await response.json()) as RiotSummonerResponse;
  //console.info('[riot profile sync] summoner lookup', {
  //	puuid,
  //	hasIcon: payload?.profileIconId !== undefined,
  //	iconId: payload?.profileIconId ?? null,
  //	raw: payload
  //});
  return payload;
}

export async function fetchRiotLeagueEntriesByPuuid(
  puuid: string,
  platformId: RiotPlatformId,
): Promise<RiotLeagueEntryResponse[] | null> {
  if (!RIOT_API_KEY) return null;
  const url = `https://${platformId.toLowerCase()}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(
    puuid,
  )}`;
  try {
    const response = await fetch(url, {
      headers: { 'X-Riot-Token': RIOT_API_KEY },
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    return Array.isArray(payload)
      ? payload.filter((entry): entry is RiotLeagueEntryResponse =>
          Boolean(entry && typeof entry === 'object'),
        )
      : null;
  } catch {
    return null;
  }
}

export function currentRankFromLeagueEntries(
  entries: readonly RiotLeagueEntryResponse[],
): string {
  for (const queueType of ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR']) {
    const entry = entries.find(
      (candidate) => candidate.queueType === queueType,
    );
    const rank = normalizeCollectionPlayerRank(entry?.tier);
    if (rank && rank !== 'Unranked') return rank;
  }
  return 'Unranked';
}

export async function resolveRiotProfileByRiotId(params: {
  gameName: string;
  tagLine: string;
  platformId?: RiotPlatformId | string | null;
}): Promise<ResolvedRiotProfile | null> {
  if (!RIOT_API_KEY) return null;

  const platformId =
    normalizeRiotPlatformId(params.platformId) ?? DEFAULT_SUMMONER_PLATFORM;
  const accountRegion =
    RIOT_ACCOUNT_REGION && !params.platformId
      ? RIOT_ACCOUNT_REGION
      : accountRoutingRegionForPlatform(platformId);
  const account = await fetchRiotAccountByRiotId(
    params.gameName,
    params.tagLine,
    accountRegion,
  );
  if (!account?.puuid) return null;

  const gameName = account.gameName?.trim() || params.gameName.trim();
  const tagLine = account.tagLine?.trim() || params.tagLine.trim();
  const [summoner, leagueEntries] = await Promise.all([
    fetchRiotSummonerByPuuid(account.puuid, platformId),
    fetchRiotLeagueEntriesByPuuid(account.puuid, platformId),
  ]);
  const currentRankResolved = leagueEntries !== null;

  return {
    puuid: account.puuid,
    riotId: formatRiotId(gameName, tagLine),
    gameName,
    tagLine,
    platformId,
    accountRegion,
    profileIconId:
      typeof summoner?.profileIconId === 'number' &&
      Number.isFinite(summoner.profileIconId)
        ? summoner.profileIconId
        : null,
    currentRank: currentRankResolved
      ? currentRankFromLeagueEntries(leagueEntries)
      : null,
    currentRankResolved,
  };
}

async function enrichPlayer(
  player: TournamentTeamPlayer,
): Promise<TournamentTeamPlayer> {
  if (!RIOT_API_KEY) return player;

  const profile: TournamentTeamPlayer = { ...player };
  if (!player.riotId) return profile;
  if (isFresh(player.lastSyncedAt ?? null) && player.profileIconId)
    return profile;

  const riotIdParts = splitRiotId(player.riotId);
  if (!riotIdParts) return profile;

  try {
    //console.info('[riot profile sync] refreshing player', { riotId: player.riotId });
    const profileData = await resolveRiotProfileByRiotId({
      gameName: riotIdParts.gameName,
      tagLine: riotIdParts.tagLine,
      platformId: DEFAULT_SUMMONER_PLATFORM,
    });
    if (!profileData?.puuid) {
      //console.warn('[riot profile sync] account not found', { riotId: player.riotId });
      return { ...profile, lastSyncedAt: new Date() };
    }

    profile.puuid = profileData.puuid;
    profile.summonerName = profileData.gameName ?? player.summonerName ?? null;
    profile.tagLine = profileData.tagLine ?? player.tagLine ?? null;
    profile.profileIconId =
      profileData.profileIconId ?? player.profileIconId ?? null;

    profile.lastSyncedAt = new Date();
    return profile;
  } catch (error) {
    //console.warn('[riot profile sync] failed', { riotId: player.riotId, error });
    return { ...profile, lastSyncedAt: new Date() };
  }
}

export async function enrichTournamentTeams(
  teams: TournamentTeamDocument[],
): Promise<TournamentTeamDocument[]> {
  if (!RIOT_API_KEY) return teams;

  const result: TournamentTeamDocument[] = [];
  for (const team of teams) {
    const enrichedPlayers: TournamentTeamPlayer[] = [];
    for (const player of team.players ?? []) {
      enrichedPlayers.push(await enrichPlayer(player));
    }
    result.push({
      ...team,
      players: enrichedPlayers,
    });
  }
  return result;
}

export async function maybeRefreshTournamentTeams(
  teams: TournamentTeamDocument[],
): Promise<{ teams: TournamentTeamDocument[]; updated: boolean }> {
  if (!RIOT_API_KEY) {
    return { teams, updated: false };
  }

  const needsUpdate = teams.some((team) =>
    (team.players ?? []).some(
      (player) => player.riotId && !isFresh(player.lastSyncedAt ?? null),
    ),
  );

  if (!needsUpdate) return { teams, updated: false };

  const enriched = await enrichTournamentTeams(teams);
  return { teams: enriched, updated: true };
}
