import type { Player, Role } from '$lib/types/player';
import { coreRoles, type Team } from './teams';
import {
  formatRiotIdForDisplay,
  sanitizeRiotText,
  splitRiotId,
} from './riot-links';

export type RankFilter =
  | 'All'
  | 'Iron'
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Emerald'
  | 'Diamond'
  | 'Master'
  | 'Grandmaster'
  | 'Challenger';

export const rankFilterOptions: RankFilter[] = [
  'All',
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
];

export function sanitizeName(value: string) {
  return String(value ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^a-zA-Z0-9\s\-'&_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeStageId(value: string) {
  return (
    String(value ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'stage-1'
  );
}

export function canonicalRank(value: string | null | undefined): RankFilter {
  const normalized = String(value ?? '').toLowerCase();
  if (normalized.startsWith('chal')) return 'Challenger';
  if (normalized.startsWith('grand')) return 'Grandmaster';
  if (normalized.startsWith('mast')) return 'Master';
  if (normalized.startsWith('diam')) return 'Diamond';
  if (normalized.startsWith('emer')) return 'Emerald';
  if (normalized.startsWith('plat')) return 'Platinum';
  if (normalized.startsWith('gold')) return 'Gold';
  if (normalized.startsWith('silv')) return 'Silver';
  if (normalized.startsWith('bron')) return 'Bronze';
  if (normalized.startsWith('iron')) return 'Iron';
  return 'All';
}

export function rankAbbreviation(value: string | null | undefined): string {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (!normalized) return '--';
  if (normalized.startsWith('unrank') || normalized.startsWith('never'))
    return 'UR';

  const canonical = canonicalRank(value);
  if (canonical === 'Challenger') return 'CH';
  if (canonical === 'Grandmaster') return 'GM';
  if (canonical === 'Master') return 'M';
  if (canonical === 'Diamond') return 'D';
  if (canonical === 'Emerald') return 'E';
  if (canonical === 'Platinum') return 'P';
  if (canonical === 'Gold') return 'G';
  if (canonical === 'Silver') return 'S';
  if (canonical === 'Bronze') return 'B';
  if (canonical === 'Iron') return 'I';
  return String(value).trim().slice(0, 2).toUpperCase() || '--';
}

export function rankBadgeClasses(rank?: string | null) {
  const normalized = (rank ?? '').toLowerCase();
  if (normalized.includes('challenger'))
    return 'border-blue-400 bg-blue-700/30 text-blue-200';
  if (normalized.includes('grandmaster'))
    return 'border-rose-500 bg-rose-700/30 text-rose-200';
  if (normalized.includes('master'))
    return 'border-purple-500 bg-purple-700/30 text-purple-200';
  if (normalized.includes('diamond'))
    return 'border-sky-500 bg-sky-700/30 text-sky-200';
  if (normalized.includes('emerald'))
    return 'border-emerald-500 bg-emerald-700/25 text-emerald-200';
  if (normalized.includes('platinum'))
    return 'border-teal-500 bg-teal-700/30 text-teal-200';
  if (normalized.includes('gold'))
    return 'border-yellow-600 bg-yellow-700/30 text-yellow-200';
  if (normalized.includes('silver'))
    return 'border-stone-500 bg-stone-700/40 text-stone-200';
  if (normalized.includes('bronze'))
    return 'border-orange-800 bg-orange-900/40 text-orange-200';
  if (normalized.includes('iron'))
    return 'border-zinc-600 bg-zinc-900/60 text-zinc-200';
  return 'border-[var(--border-default)] bg-black/40 text-white/60';
}

function normalizeDraftPlayerSearch(value: string | null | undefined): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function draftPlayerDisplayName(
  player: Player | null | undefined,
): string {
  if (!player) return '';
  const riotId = formatRiotIdForDisplay(player.riotId);
  return riotId || player.twitchUsername?.trim() || '';
}

function draftPlayerSearchTerms(player: Player): string[] {
  const riotId = sanitizeRiotText(player.riotId ?? '');
  const { name } = splitRiotId(riotId);
  return [
    draftPlayerDisplayName(player),
    riotId,
    name,
    player.twitchUsername,
    player.summonerName ?? '',
  ].filter((term): term is string => Boolean(term?.trim()));
}

export function getDraftPlayerSuggestions(
  players: Player[],
  query: string,
  limit = 6,
): Player[] {
  const normalizedQuery = normalizeDraftPlayerSearch(query);
  if (!normalizedQuery) return players.slice(0, limit);

  const starts: Player[] = [];
  const includes: Player[] = [];
  const seen = new Set<string>();

  for (const player of players) {
    const terms = draftPlayerSearchTerms(player)
      .map(normalizeDraftPlayerSearch)
      .filter(Boolean);
    if (!terms.length) continue;
    const key = normalizeDraftPlayerSearch(player.riotId) || terms[0];
    if (seen.has(key)) continue;
    if (terms.some((term) => term.startsWith(normalizedQuery))) {
      seen.add(key);
      starts.push(player);
      continue;
    }
    if (terms.some((term) => term.includes(normalizedQuery))) {
      seen.add(key);
      includes.push(player);
    }
  }

  return [...starts, ...includes].slice(0, limit);
}

export function findDraftPlayerSuggestion(
  players: Player[],
  value: string,
): Player | null {
  const normalizedValue = normalizeDraftPlayerSearch(value);
  if (!normalizedValue) return null;

  return (
    players.find((player) =>
      draftPlayerSearchTerms(player).some(
        (term) => normalizeDraftPlayerSearch(term) === normalizedValue,
      ),
    ) ?? null
  );
}

export function findDraftPlayerByExactRiotId(
  players: Player[],
  value: string,
): Player | null {
  const normalizedValue = normalizeDraftPlayerSearch(value);
  if (!normalizedValue) return null;

  return (
    players.find((player) => {
      const riotId = sanitizeRiotText(player.riotId ?? '');
      return [riotId, formatRiotIdForDisplay(riotId)].some(
        (term) => normalizeDraftPlayerSearch(term) === normalizedValue,
      );
    }) ?? null
  );
}

export function createManualDraftPlayer(
  value: string,
  role: Role,
): Player | null {
  const riotId = sanitizeRiotText(value);
  if (!riotId) return null;
  const { name, tag } = splitRiotId(riotId);

  return {
    timestamp: '',
    twitchUsername: name || riotId,
    riotId,
    peakRank: 'Unranked',
    lastRank: 'Unranked',
    primaryRole: coreRoles.includes(role) ? role : 'N/A',
    secondaryRole: 'N/A',
    playerType: 'Primary Player',
    availableDuringSchedule: true,
    wantsCaptain: false,
    summonerName: tag ? name : null,
    tagLine: tag,
  };
}

export function isCaptainFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return (
      normalized === 'yes' ||
      normalized === 'true' ||
      normalized === 'y' ||
      normalized === '1'
    );
  }
  if (typeof value === 'number') return value === 1;
  return false;
}

export function captainOf(team: Team): Player | null {
  for (const role of coreRoles) {
    const player = team.slots[role] as
      | (Player & { wantsCaptain?: unknown })
      | null;
    if (player && isCaptainFlag(player.wantsCaptain)) return player;
  }
  return null;
}

export function assignedCount(team: Team) {
  return coreRoles.reduce(
    (count, role) => count + (team.slots[role] ? 1 : 0),
    0,
  );
}

export function teamPointTotal(team: Team) {
  return coreRoles.reduce((sum, role) => {
    const points = Number(
      (team.slots[role] as (Player & { draftPoints?: number }) | null)
        ?.draftPoints ?? 0,
    );
    return sum + (Number.isFinite(points) ? points : 0);
  }, 0);
}

export function buildTournamentTeamsPayload(teams: Team[]) {
  return teams.map((team) => ({
    id: team.id,
    name: sanitizeName(team.name) || team.name,
    players: coreRoles
      .map((role) => {
        const player = team.slots[role];
        if (!player) return null;
        const riotId =
          typeof player.riotId === 'string' ? player.riotId.trim() : null;
        const twitchUsername =
          typeof player.twitchUsername === 'string'
            ? player.twitchUsername.trim()
            : null;
        return {
          role,
          riotId: riotId && riotId.length ? riotId : null,
          twitchUsername:
            twitchUsername && twitchUsername.length ? twitchUsername : null,
          puuid:
            typeof player.puuid === 'string' && player.puuid.trim().length
              ? player.puuid.trim()
              : null,
          summonerName:
            typeof player.summonerName === 'string' &&
            player.summonerName.trim().length
              ? player.summonerName.trim()
              : null,
          tagLine:
            typeof player.tagLine === 'string' && player.tagLine.trim().length
              ? player.tagLine.trim()
              : null,
          profileIconId:
            typeof player.profileIconId === 'number' &&
            Number.isFinite(player.profileIconId)
              ? player.profileIconId
              : null,
        };
      })
      .filter(
        (
          player,
        ): player is {
          role: Role;
          riotId: string | null;
          twitchUsername: string | null;
          puuid: string | null;
          summonerName: string | null;
          tagLine: string | null;
          profileIconId: number | null;
        } => Boolean(player),
      ),
  }));
}
