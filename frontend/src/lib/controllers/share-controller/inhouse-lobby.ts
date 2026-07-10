import type { Player, Role } from '$lib/types/player';
import {
  createManualLobbyPlayer,
  createPlaceholderLobbyPlayer,
  defaultDraftLobbyState,
  defaultRankPoints,
  fillLobbyPlayers,
  lobbyIdentityKey,
  lobbyPlayerRoles,
  normalizeLobbyRoles,
  normalizeRiotId,
  parseInhouseLobbyText,
  rankBucketForPlayer,
  rankBucketValues,
  sanitizeInhouseParticipantCount,
  withLobbyRoles,
  type DraftLobbyPlayer,
  type DraftLobbyState,
  type DraftMode,
  type InhouseParticipantCount,
  type RankBucket,
} from '$lib/utils/inhouse-draft';
import { coreRoles, createEmptyTeam, type Team } from '$lib/utils/teams';

export const sanitizeDraftMode = (value: unknown): DraftMode =>
  value === 'inhouse' || value === 'tournament' ? value : 'tournament';

export const createInhouseTeams = (): Team[] => [
  createEmptyTeam('Blue Side', 'inhouse-blue'),
  createEmptyTeam('Red Side', 'inhouse-red'),
];

export function sanitizeRankPoints(value: unknown): Record<RankBucket, number> {
  const next = { ...defaultRankPoints };
  if (!value || typeof value !== 'object') return next;
  const candidate = value as Record<string, unknown>;
  for (const rank of rankBucketValues) {
    const raw = candidate[rank];
    const points = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(points)) {
      next[rank] = Math.min(99, Math.max(0, Math.round(points)));
    }
  }
  return next;
}

export function sanitizeInhouseLobbyState(
  value?: DraftLobbyState | null,
): DraftLobbyState {
  const defaults = defaultDraftLobbyState();
  const rankPoints = sanitizeRankPoints(value?.rankPoints);
  const participantCount = sanitizeInhouseParticipantCount(
    value?.participantCount,
  );
  const players = Array.isArray(value?.players)
    ? value.players
        .filter((player): player is DraftLobbyPlayer => Boolean(player?.riotId))
        .map((player) => ({
          ...player,
          riotId: normalizeRiotId(player.riotId),
          lobbyId: player.lobbyId || lobbyIdentityKey(player.riotId),
          roles: lobbyPlayerRoles(player),
          rankBucket: rankBucketValues.includes(player.rankBucket)
            ? player.rankBucket
            : 'Unranked',
          draftPoints: Number.isFinite(player.draftPoints)
            ? Math.min(99, Math.max(0, Math.round(player.draftPoints)))
            : (rankPoints[player.rankBucket] ?? 0),
        }))
        .slice(0, participantCount)
    : [];
  return {
    players: fillLobbyPlayers(players, participantCount, rankPoints),
    rankPoints,
    opggRegion: value?.opggRegion?.trim() || defaults.opggRegion,
    participantCount,
  };
}

const updatePlayer = (
  state: DraftLobbyState,
  lobbyId: string,
  update: (player: DraftLobbyPlayer) => DraftLobbyPlayer,
): DraftLobbyState => ({
  ...state,
  players: state.players.map((player) =>
    player.lobbyId === lobbyId ? update(player) : player,
  ),
});

export function importLobbyState(
  state: DraftLobbyState,
  text: string,
  players: Player[],
): DraftLobbyState {
  const parsed = parseInhouseLobbyText(text, players, state.rankPoints).slice(
    0,
    state.participantCount,
  );
  const existingByKey = new Map(
    state.players.map(
      (player) => [lobbyIdentityKey(player.riotId), player] as const,
    ),
  );
  const nextPlayers = parsed.map((player) => {
    const existing =
      existingByKey.get(lobbyIdentityKey(player.riotId)) ??
      (player.matchedRiotId
        ? existingByKey.get(lobbyIdentityKey(player.matchedRiotId))
        : undefined);
    return existing
      ? {
          ...player,
          primaryRole: existing.primaryRole,
          secondaryRole: existing.secondaryRole,
          roles: lobbyPlayerRoles(existing),
          rankBucket: existing.rankBucket,
          draftPoints: existing.draftPoints,
          wantsCaptain: existing.wantsCaptain,
        }
      : player;
  });
  return {
    ...state,
    players: fillLobbyPlayers(
      nextPlayers,
      state.participantCount,
      state.rankPoints,
    ),
  };
}

export const setLobbyPrimaryRole = (
  state: DraftLobbyState,
  lobbyId: string,
  role: Role,
): DraftLobbyState =>
  updatePlayer(state, lobbyId, (player) =>
    withLobbyRoles(player, role === 'N/A' ? [] : [role]),
  );

export const setLobbySecondaryRole = (
  state: DraftLobbyState,
  lobbyId: string,
  role: Role,
): DraftLobbyState =>
  updatePlayer(state, lobbyId, (player) => {
    const roles = lobbyPlayerRoles(player);
    const primary =
      roles[0] ?? (player.primaryRole !== 'N/A' ? player.primaryRole : null);
    return withLobbyRoles(
      player,
      normalizeLobbyRoles(role === 'N/A' ? [primary] : [primary, role]),
    );
  });

export const toggleLobbyRole = (
  state: DraftLobbyState,
  lobbyId: string,
  role: Role,
): DraftLobbyState =>
  updatePlayer(state, lobbyId, (player) => {
    const roles = lobbyPlayerRoles(player);
    return withLobbyRoles(
      player,
      roles.includes(role)
        ? roles.filter((selectedRole) => selectedRole !== role)
        : [...roles, role],
    );
  });

export const setLobbyRank = (
  state: DraftLobbyState,
  lobbyId: string,
  rankBucket: RankBucket,
): DraftLobbyState =>
  updatePlayer(state, lobbyId, (player) => ({
    ...player,
    rankBucket,
    peakRank: rankBucket,
    lastRank: rankBucket,
    draftPoints: state.rankPoints[rankBucket] ?? player.draftPoints,
  }));

export function setLobbyPlayerName(
  state: DraftLobbyState,
  index: number,
  name: string,
): DraftLobbyState {
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= state.participantCount
  ) {
    return state;
  }
  const players = state.players.slice(0, state.participantCount);
  const existing = players[index];
  const nextPlayer = createManualLobbyPlayer(name, state.rankPoints);
  if (!nextPlayer) {
    players[index] = createPlaceholderLobbyPlayer(index, state.rankPoints);
  } else {
    if (existing) {
      const roles = lobbyPlayerRoles(existing);
      nextPlayer.primaryRole = roles[0] ?? 'N/A';
      nextPlayer.secondaryRole = roles[1] ?? 'N/A';
      nextPlayer.roles = roles;
      nextPlayer.rankBucket = existing.rankBucket;
      nextPlayer.peakRank = existing.rankBucket;
      nextPlayer.lastRank = existing.rankBucket;
      nextPlayer.draftPoints = existing.draftPoints;
      nextPlayer.wantsCaptain = existing.wantsCaptain;
    }
    players[index] = nextPlayer;
  }
  return {
    ...state,
    players: fillLobbyPlayers(
      players,
      state.participantCount,
      state.rankPoints,
    ),
  };
}

export const setLobbyParticipantCount = (
  state: DraftLobbyState,
  count: InhouseParticipantCount,
): DraftLobbyState => {
  const participantCount = sanitizeInhouseParticipantCount(count);
  return {
    ...state,
    participantCount,
    players: fillLobbyPlayers(
      state.players,
      participantCount,
      state.rankPoints,
    ),
  };
};

export const setLobbyPoints = (
  state: DraftLobbyState,
  lobbyId: string,
  points: number,
): DraftLobbyState =>
  updatePlayer(state, lobbyId, (player) => ({
    ...player,
    draftPoints: Number.isFinite(points)
      ? Math.min(99, Math.max(0, Math.round(points)))
      : 0,
  }));

export const removeLobbyPlayer = (
  state: DraftLobbyState,
  lobbyId: string,
): DraftLobbyState => ({
  ...state,
  players: state.players.map((player, index) =>
    player.lobbyId === lobbyId
      ? createPlaceholderLobbyPlayer(index, state.rankPoints)
      : player,
  ),
});

export const clearLobbyPlayers = (state: DraftLobbyState): DraftLobbyState => ({
  ...state,
  players: fillLobbyPlayers([], state.participantCount, state.rankPoints),
});

const knownPlayer = (
  player: DraftLobbyPlayer,
  playersByRiotId: Map<string, Player>,
) =>
  playersByRiotId.get(lobbyIdentityKey(player.matchedRiotId ?? player.riotId));

export const resetLobbyRoles = (
  state: DraftLobbyState,
  playersByRiotId: Map<string, Player>,
): DraftLobbyState => ({
  ...state,
  players: state.players.map((player) =>
    withLobbyRoles(
      player,
      knownPlayer(player, playersByRiotId)
        ? lobbyPlayerRoles(knownPlayer(player, playersByRiotId)!)
        : [],
    ),
  ),
});

export function resetLobbyLevels(
  state: DraftLobbyState,
  playersByRiotId: Map<string, Player>,
): DraftLobbyState {
  const rankPoints = { ...defaultRankPoints };
  return {
    ...state,
    rankPoints,
    players: state.players.map((player) => {
      const known = knownPlayer(player, playersByRiotId);
      const rankBucket = known ? rankBucketForPlayer(known) : 'Silver';
      return {
        ...player,
        peakRank: rankBucket,
        lastRank: rankBucket,
        rankBucket,
        draftPoints: rankPoints[rankBucket] ?? 0,
      };
    }),
  };
}

export function setLobbyRankPoint(
  state: DraftLobbyState,
  rankBucket: RankBucket,
  points: number,
): DraftLobbyState {
  const nextPoints = Math.min(99, Math.max(0, Math.round(points)));
  return {
    ...state,
    rankPoints: { ...state.rankPoints, [rankBucket]: nextPoints },
    players: state.players.map((player) =>
      player.rankBucket === rankBucket
        ? { ...player, draftPoints: nextPoints }
        : player,
    ),
  };
}

export const setLobbyRegion = (
  state: DraftLobbyState,
  value: string,
): DraftLobbyState => ({
  ...state,
  opggRegion: value.trim() || 'na',
});

export const isCoreLobbyRole = (role: Role): boolean =>
  coreRoles.includes(role);
