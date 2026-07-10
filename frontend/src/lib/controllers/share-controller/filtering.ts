import type { Player, PlayerType, Role } from '$lib/types/player';
import { coreRoles } from '$lib/utils/teams';
import { lobbyIdentityKey, normalizeRiotId } from '$lib/utils/inhouse-draft';

export type RankFilter =
  | 'All'
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Emerald'
  | 'Diamond'
  | 'Master'
  | 'Grandmaster'
  | 'Challenger';

export type DraftSettings = {
  searchTerm: string;
  roleFilter: Role | 'All';
  typeFilter: PlayerType | 'All';
  rankFilter: RankFilter;
};

export const validRoles: Array<Role | 'All'> = ['All', ...coreRoles];
export const validTypes: Array<PlayerType | 'All'> = [
  'All',
  'Primary Player',
  'Substitute Player',
];
export const validRanks: RankFilter[] = [
  'All',
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Emerald',
  'Diamond',
  'Master',
  'Grandmaster',
  'Challenger',
];

export const defaultDraftSettings: DraftSettings = {
  searchTerm: '',
  roleFilter: 'All',
  typeFilter: 'All',
  rankFilter: 'All',
};

const rankWeights: Record<RankFilter, number> = {
  All: 0,
  Bronze: 1,
  Silver: 2,
  Gold: 3,
  Platinum: 4,
  Emerald: 5,
  Diamond: 6,
  Master: 7,
  Grandmaster: 8,
  Challenger: 9,
};

export function sanitizeDraftSettings(
  settings?: DraftSettings | null,
): DraftSettings {
  return {
    searchTerm:
      typeof settings?.searchTerm === 'string'
        ? settings.searchTerm
        : defaultDraftSettings.searchTerm,
    roleFilter: validRoles.includes(settings?.roleFilter as Role | 'All')
      ? (settings?.roleFilter as Role | 'All')
      : defaultDraftSettings.roleFilter,
    typeFilter: validTypes.includes(settings?.typeFilter as PlayerType | 'All')
      ? (settings?.typeFilter as PlayerType | 'All')
      : defaultDraftSettings.typeFilter,
    rankFilter: validRanks.includes(settings?.rankFilter as RankFilter)
      ? (settings?.rankFilter as RankFilter)
      : defaultDraftSettings.rankFilter,
  };
}

export function normalizeDraftRank(player: Player): RankFilter {
  const candidate = player as Player &
    Partial<Record<'rank' | 'tier' | 'elo' | 'highestRank', string | null>>;
  const raw =
    candidate.rank ??
    candidate.tier ??
    candidate.elo ??
    candidate.highestRank ??
    player.peakRank ??
    player.lastRank ??
    '';
  const rank = String(raw).trim().toLowerCase();
  if (!rank) return 'All';
  if (rank.startsWith('bronze')) return 'Bronze';
  if (rank.startsWith('silver')) return 'Silver';
  if (rank.startsWith('gold')) return 'Gold';
  if (rank.startsWith('plat')) return 'Platinum';
  if (rank.startsWith('emerald')) return 'Emerald';
  if (rank.startsWith('diamond')) return 'Diamond';
  if (rank.startsWith('master')) return 'Master';
  if (rank.startsWith('grand') || rank === 'gm' || rank.startsWith('gm')) {
    return 'Grandmaster';
  }
  if (rank.startsWith('chall')) return 'Challenger';
  return 'All';
}

export const draftRankScore = (player: Player): number =>
  rankWeights[normalizeDraftRank(player)] ?? 0;

export function serpentineOrder(size: number): number[] {
  const order: number[] = [];
  let left = 0;
  let right = size - 1;
  while (left <= right) {
    order.push(left);
    if (left !== right) order.push(right);
    left += 1;
    right -= 1;
  }
  return order.slice(0, size);
}

export function mergeDraftPlayerPool(
  basePlayers: Player[],
  importedPlayers: Player[] = [],
): Player[] {
  const byKey = new Map<string, Player>();
  for (const player of basePlayers) {
    if (!player.riotId) continue;
    byKey.set(lobbyIdentityKey(player.riotId), {
      ...player,
      riotId: normalizeRiotId(player.riotId),
    });
  }
  for (const player of importedPlayers) {
    if (!player.riotId) continue;
    const key = lobbyIdentityKey(player.riotId);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...player, riotId: normalizeRiotId(player.riotId) });
      continue;
    }
    byKey.set(key, {
      ...existing,
      riotId: normalizeRiotId(player.riotId),
      puuid: player.puuid ?? existing.puuid ?? null,
      profileIconId: player.profileIconId ?? existing.profileIconId ?? null,
      summonerName: player.summonerName ?? existing.summonerName ?? null,
      tagLine: player.tagLine ?? existing.tagLine ?? null,
      platformId: player.platformId ?? existing.platformId ?? null,
      accountRegion: player.accountRegion ?? existing.accountRegion ?? null,
    });
  }
  return [...byKey.values()];
}

export function filterDraftPlayers(
  players: Player[],
  assignedIds: Set<string>,
  settings: DraftSettings,
): Player[] {
  const search = settings.searchTerm.toLowerCase();
  return players
    .filter((player) => !assignedIds.has(lobbyIdentityKey(player.riotId)))
    .filter((player) =>
      [player.twitchUsername, player.riotId]
        .join(' ')
        .toLowerCase()
        .includes(search),
    )
    .filter(
      (player) =>
        settings.roleFilter === 'All' ||
        player.primaryRole === settings.roleFilter,
    )
    .filter(
      (player) =>
        settings.typeFilter === 'All' ||
        player.playerType === settings.typeFilter,
    )
    .filter(
      (player) =>
        settings.rankFilter === 'All' ||
        normalizeDraftRank(player) === settings.rankFilter,
    );
}
