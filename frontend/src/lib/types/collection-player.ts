import type { Player, Role } from '$lib/types/player';

export const RIOT_PLATFORM_IDS = [
  'BR1',
  'EUN1',
  'EUW1',
  'JP1',
  'KR',
  'LA1',
  'LA2',
  'ME1',
  'NA1',
  'OC1',
  'PH2',
  'RU',
  'SG2',
  'TH2',
  'TR1',
  'TW2',
  'VN2',
] as const;

export type RiotPlatformId = (typeof RIOT_PLATFORM_IDS)[number];
export type RiotAccountRegion = 'americas' | 'asia' | 'europe' | 'sea';

export const DEFAULT_RIOT_PLATFORM_ID: RiotPlatformId = 'NA1';

export const COLLECTION_PLAYER_PLATFORM_OPTIONS: ReadonlyArray<{
  value: RiotPlatformId;
  label: string;
}> = [
  { value: 'NA1', label: 'North America' },
  { value: 'ME1', label: 'Middle East' },
  { value: 'EUW1', label: 'Europe West' },
  { value: 'EUN1', label: 'Europe Nordic & East' },
  { value: 'OC1', label: 'Oceania' },
  { value: 'KR', label: 'Korea' },
  { value: 'JP1', label: 'Japan' },
];

export const COLLECTION_PLAYER_PLATFORM_IDS =
  COLLECTION_PLAYER_PLATFORM_OPTIONS.map((option) => option.value);

const PLATFORM_ACCOUNT_REGIONS: Record<RiotPlatformId, RiotAccountRegion> = {
  BR1: 'americas',
  LA1: 'americas',
  LA2: 'americas',
  NA1: 'americas',
  JP1: 'asia',
  KR: 'asia',
  EUN1: 'europe',
  EUW1: 'europe',
  ME1: 'europe',
  RU: 'europe',
  TR1: 'europe',
  OC1: 'sea',
  PH2: 'sea',
  SG2: 'sea',
  TH2: 'sea',
  TW2: 'sea',
  VN2: 'sea',
};

export interface CollectionPlayerAlias {
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId?: RiotPlatformId | null;
  addedAt: Date;
  source?: string | null;
}

export interface CollectionPlayerLocalAlias {
  name: string;
  normalizedName: string;
  addedAt: Date;
  source?: string | null;
}

export interface CollectionPlayerImportSource {
  type: 'bulk-import' | string;
  importedBy?: string | null;
  importedByName?: string | null;
  input?: string | null;
}

export interface CollectionPlayerDocument {
  collectionId: string;
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: RiotPlatformId;
  accountRegion: RiotAccountRegion;
  profileIconId?: number | null;
  aliases?: CollectionPlayerAlias[];
  localAliases?: CollectionPlayerLocalAlias[];
  discordUserId?: string | null;
  peakRank?: string | null;
  lastRank?: string | null;
  primaryRole?: Role | null;
  secondaryRole?: Role | null;
  importSource?: CollectionPlayerImportSource | null;
  createdAt?: Date;
  updatedAt?: Date;
  lastImportedAt?: Date;
  lastSyncedAt?: Date | null;
}

export type CollectionPlayerJson = Omit<
  CollectionPlayerDocument,
  | 'createdAt'
  | 'updatedAt'
  | 'lastImportedAt'
  | 'lastSyncedAt'
  | 'aliases'
  | 'localAliases'
> & {
  createdAt: string | null;
  updatedAt: string | null;
  lastImportedAt: string | null;
  lastSyncedAt: string | null;
  aliases: Array<
    Omit<CollectionPlayerAlias, 'addedAt'> & { addedAt: string | null }
  >;
  localAliases: Array<
    Omit<CollectionPlayerLocalAlias, 'addedAt'> & { addedAt: string | null }
  >;
};

export const COLLECTION_PLAYER_RANK_OPTIONS = [
  'Unranked',
  'Iron',
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Emerald',
  'Diamond',
  'Master',
  'Grandmaster',
  'Challenger',
] as const;

const COLLECTION_PLAYER_ROLE_OPTIONS: Role[] = [
  'N/A',
  'Top',
  'Jungle',
  'Middle',
  'Bot',
  'Support',
];

export function normalizeCollectionPlayerRank(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.length) return null;
  const match = COLLECTION_PLAYER_RANK_OPTIONS.find(
    (option) => option.toLowerCase() === trimmed.toLowerCase(),
  );
  return match ?? null;
}

export function normalizeCollectionPlayerPeakRank(
  value: unknown,
): string | null {
  const rank = normalizeCollectionPlayerRank(value);
  return rank === 'Unranked' ? null : rank;
}

export function normalizeCollectionPlayerRole(value: unknown): Role | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return COLLECTION_PLAYER_ROLE_OPTIONS.includes(trimmed as Role)
    ? (trimmed as Role)
    : null;
}

export function normalizeCollectionPlayerAliasName(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u200B-\u200D\uFEFF\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function collectionPlayerAliasKey(value: unknown): string {
  return normalizeCollectionPlayerAliasName(value).toLowerCase();
}

export function normalizeRiotPlatformId(value: unknown): RiotPlatformId | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toUpperCase();
  return (RIOT_PLATFORM_IDS as readonly string[]).includes(normalized)
    ? (normalized as RiotPlatformId)
    : null;
}

export function normalizeCollectionPlayerPlatformId(
  value: unknown,
): RiotPlatformId | null {
  const platformId = normalizeRiotPlatformId(value);
  return platformId && COLLECTION_PLAYER_PLATFORM_IDS.includes(platformId)
    ? platformId
    : null;
}

export function accountRoutingRegionForPlatform(
  platformId: RiotPlatformId,
): RiotAccountRegion {
  return PLATFORM_ACCOUNT_REGIONS[platformId];
}

export function formatRiotId(gameName: string, tagLine: string): string {
  return `${gameName.trim()}#${tagLine.trim()}`;
}

export function collectionPlayerToDraftPlayer(
  player: CollectionPlayerDocument,
): Player {
  const peakRank =
    normalizeCollectionPlayerPeakRank(player.peakRank) ?? 'Unranked';
  const lastRank = normalizeCollectionPlayerRank(player.lastRank) ?? 'Unranked';
  const primaryRole =
    normalizeCollectionPlayerRole(player.primaryRole) ?? 'N/A';
  const secondaryRole =
    normalizeCollectionPlayerRole(player.secondaryRole) ?? 'N/A';

  return {
    timestamp: player.createdAt?.toISOString() ?? '',
    twitchUsername: player.gameName,
    riotId: player.riotId,
    peakRank,
    lastRank,
    primaryRole,
    secondaryRole,
    playerType: 'Primary Player',
    availableDuringSchedule: true,
    wantsCaptain: false,
    puuid: player.puuid,
    profileIconId: player.profileIconId ?? null,
    summonerName: player.gameName,
    tagLine: player.tagLine,
    platformId: player.platformId,
    accountRegion: player.accountRegion,
  };
}

function safeArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

export function serializeCollectionPlayer(
  player: CollectionPlayerDocument,
): CollectionPlayerJson {
  return {
    ...player,
    profileIconId: player.profileIconId ?? null,
    aliases: safeArray(player.aliases).map((alias) => ({
      ...alias,
      addedAt:
        alias.addedAt instanceof Date ? alias.addedAt.toISOString() : null,
    })),
    localAliases: safeArray(player.localAliases).map((alias) => ({
      ...alias,
      addedAt:
        alias.addedAt instanceof Date ? alias.addedAt.toISOString() : null,
    })),
    discordUserId: player.discordUserId ?? null,
    peakRank: normalizeCollectionPlayerPeakRank(player.peakRank),
    lastRank: normalizeCollectionPlayerRank(player.lastRank) ?? null,
    primaryRole: normalizeCollectionPlayerRole(player.primaryRole) ?? 'N/A',
    secondaryRole: normalizeCollectionPlayerRole(player.secondaryRole) ?? 'N/A',
    createdAt:
      player.createdAt instanceof Date ? player.createdAt.toISOString() : null,
    updatedAt:
      player.updatedAt instanceof Date ? player.updatedAt.toISOString() : null,
    lastImportedAt:
      player.lastImportedAt instanceof Date
        ? player.lastImportedAt.toISOString()
        : null,
    lastSyncedAt:
      player.lastSyncedAt instanceof Date
        ? player.lastSyncedAt.toISOString()
        : null,
  };
}
