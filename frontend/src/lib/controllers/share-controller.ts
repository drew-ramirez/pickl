import { derived, get, writable } from 'svelte/store';
import type { Player, PlayerType, Role } from '$lib/types/player';
import { createManualDraftPlayer } from '$lib/utils/draft-page';
import {
  balanceInhouseTeams,
  defaultDraftLobbyState,
  lobbyIdentityKey,
  normalizeRiotId,
  rankBucketValues,
  type DraftLobbyState,
  type DraftMode,
  type InhouseBalanceResult,
  type InhouseParticipantCount,
  type RankBucket as InhouseRankBucket,
} from '$lib/utils/inhouse-draft';
import { rosterExport, type Team } from '$lib/utils/teams';
import {
  filterDraftPlayers,
  mergeDraftPlayerPool,
  sanitizeDraftSettings,
  validRanks,
  validRoles,
  validTypes,
  type DraftSettings,
  type RankFilter,
} from './share-controller/filtering';
import {
  clearLobbyPlayers as clearLobbyPlayersState,
  createInhouseTeams,
  importLobbyState,
  isCoreLobbyRole,
  removeLobbyPlayer as removeLobbyPlayerState,
  resetLobbyLevels,
  resetLobbyRoles,
  sanitizeDraftMode,
  sanitizeInhouseLobbyState,
  setLobbyParticipantCount as setLobbyParticipantCountState,
  setLobbyPlayerName,
  setLobbyPoints,
  setLobbyPrimaryRole,
  setLobbyRank,
  setLobbyRankPoint,
  setLobbyRegion,
  setLobbySecondaryRole,
  toggleLobbyRole,
} from './share-controller/inhouse-lobby';
import {
  hydrateIncomingTeams,
  hydratePersistedTeams,
  loadDraftSnapshot,
  persistDraftSnapshot,
  serializeTeamsForPersistence,
  type DraftSnapshot,
  type PersistedTeam,
} from './share-controller/persistence';
import {
  addTournamentTeam,
  assignTournamentSlot,
  autoBalanceTournamentTeams,
  buildInitialTournamentTeams,
  removeTournamentTeam,
  renameTournamentTeam,
} from './share-controller/tournament-draft';

type Mode = 'admin' | 'viewer';

export type { DraftSettings, RankFilter } from './share-controller/filtering';
export { mergeDraftPlayerPool } from './share-controller/filtering';

type ShareControllerOptions = {
  initialTeams?: Team[];
  collectionId?: string;
  tournamentId?: string | null;
  tournamentStageId?: string | null;
  isAdmin?: boolean;
  importedPlayers?: Player[];
  initialDraftMode?: DraftMode;
  initialLobby?: DraftLobbyState | null;
  sessionDraft?: boolean;
};

type ShareController = ReturnType<typeof createShareController>;

export const createShareController = (options?: ShareControllerOptions) => {
  const collectionId = options?.collectionId ?? 'default';
  const players = mergeDraftPlayerPool([], options?.importedPlayers ?? []);
  const playerByRiotId = new Map(
    players.map((player) => [lobbyIdentityKey(player.riotId), player] as const),
  );
  const initialDraftMode = sanitizeDraftMode(options?.initialDraftMode);
  const initialTournamentTeams = buildInitialTournamentTeams(options);
  const initialInhouseTeams = createInhouseTeams();

  const teams = writable<Team[]>(
    initialDraftMode === 'inhouse'
      ? initialInhouseTeams
      : initialTournamentTeams,
  );
  const settings = writable<DraftSettings>(sanitizeDraftSettings());
  const draftMode = writable<DraftMode>(initialDraftMode);
  const lobby = writable<DraftLobbyState>(
    options?.initialLobby
      ? sanitizeInhouseLobbyState(options.initialLobby)
      : defaultDraftLobbyState(),
  );
  const balanceSummary = writable<InhouseBalanceResult | null>(null);
  let tournamentTeamsCache = initialTournamentTeams;
  let inhouseTeamsCache = initialInhouseTeams;
  const canAdmin = options?.isAdmin ?? true;
  const mode = writable<Mode>(canAdmin ? 'admin' : 'viewer');
  const tournamentId = writable<string | null>(options?.tournamentId ?? null);
  const tournamentStageId = writable<string | null>(
    options?.tournamentStageId ?? null,
  );

  let isHydrating = false;
  let hasLoaded = false;
  let initialized = false;
  let persistTimer: ReturnType<typeof setTimeout> | null = null;

  const canEditPersistedDraft = () => canAdmin && get(mode) === 'admin';
  const canEditLobbyDraft = () =>
    get(draftMode) === 'inhouse' || canEditPersistedDraft();

  const assignedIds = derived(teams, ($teams) => {
    const ids = new Set<string>();
    for (const team of $teams) {
      for (const player of Object.values(team.slots)) {
        if (player?.riotId) ids.add(lobbyIdentityKey(player.riotId));
      }
    }
    return ids;
  });

  const filteredPlayers = derived(
    [assignedIds, settings],
    ([$assignedIds, $settings]) =>
      filterDraftPlayers(players, $assignedIds, $settings),
  );
  const exportJson = derived(teams, ($teams) => rosterExport($teams));

  const resolvePlayer = (
    riotId: string | null | undefined,
    lobbyPlayers = get(lobby).players,
    role: Role = 'N/A',
  ): Player | null => {
    if (!riotId) return null;
    const normalizedRiotId = normalizeRiotId(riotId);
    const key = lobbyIdentityKey(normalizedRiotId);
    return (
      lobbyPlayers.find((player) => lobbyIdentityKey(player.riotId) === key) ??
      playerByRiotId.get(key) ??
      createManualDraftPlayer(normalizedRiotId, role)
    );
  };

  const hydrateTeams = (payload: PersistedTeam[]): Team[] =>
    hydratePersistedTeams(
      payload,
      (riotId, role) => resolvePlayer(riotId, get(lobby).players, role),
      () => buildInitialTournamentTeams(options),
    );

  const serializeDraftBoardForPersistence = () => ({
    teams: serializeTeamsForPersistence(get(teams)),
    settings: sanitizeDraftSettings(get(settings)),
    tournamentId: get(tournamentId),
    tournamentStageId: get(tournamentStageId),
  });

  const persistDraftBoard = async (broadcast = false) => {
    if (typeof fetch === 'undefined') return;
    if (get(mode) !== 'admin' || get(draftMode) === 'inhouse') return;
    await persistDraftSnapshot(
      collectionId,
      serializeDraftBoardForPersistence(),
      broadcast,
    );
  };

  const schedulePersist = () => {
    if (isHydrating || !hasLoaded) return;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => void persistDraftBoard(), 400);
  };

  const loadDraftBoard = async () => {
    if (options?.sessionDraft) {
      hasLoaded = true;
      return;
    }
    if (typeof fetch === 'undefined') {
      hasLoaded = true;
      return;
    }
    const snapshot = await loadDraftSnapshot(collectionId);
    if (!snapshot) {
      hasLoaded = true;
      return;
    }
    isHydrating = true;
    try {
      if (Array.isArray(snapshot.teams)) {
        const hydratedTeams = hydrateTeams(snapshot.teams as PersistedTeam[]);
        teams.set(hydratedTeams);
        tournamentTeamsCache = hydratedTeams;
      }
      if (snapshot.settings) {
        settings.set(sanitizeDraftSettings(snapshot.settings));
      }
      if ('tournamentId' in snapshot) {
        tournamentId.set(snapshot.tournamentId ?? null);
      }
      if ('tournamentStageId' in snapshot) {
        tournamentStageId.set(snapshot.tournamentStageId ?? null);
      }
    } finally {
      isHydrating = false;
      hasLoaded = true;
    }
  };

  const start = () => {
    if (initialized) return () => {};
    initialized = true;
    void loadDraftBoard();
    return () => {
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = null;
      initialized = false;
    };
  };

  const resetTeams = () => {
    if (!canEditLobbyDraft()) return;
    teams.set(
      get(draftMode) === 'inhouse'
        ? createInhouseTeams()
        : buildInitialTournamentTeams(options),
    );
    balanceSummary.set(null);
  };

  const assignToSlot = (
    teamIndex: number,
    role: Role,
    player: Player | null,
  ) => {
    if (!canEditPersistedDraft()) return;
    teams.update((current) =>
      assignTournamentSlot(current, teamIndex, role, player),
    );
  };

  const addTeam = (name?: string) => {
    if (!canEditPersistedDraft()) return;
    teams.update((current) => addTournamentTeam(current, name));
  };

  const removeTeam = (index: number) => {
    if (!canEditPersistedDraft()) return;
    teams.update((current) => removeTournamentTeam(current, index));
  };

  const renameTeam = (index: number, nextName: string) => {
    if (!canEditPersistedDraft()) return;
    teams.update((current) => renameTournamentTeam(current, index, nextName));
  };

  const setSearchTerm = (value: string) => {
    settings.update((current) => ({ ...current, searchTerm: value }));
  };
  const setRoleFilter = (value: Role | 'All') => {
    if (validRoles.includes(value)) {
      settings.update((current) => ({ ...current, roleFilter: value }));
    }
  };
  const setTypeFilter = (value: PlayerType | 'All') => {
    if (validTypes.includes(value)) {
      settings.update((current) => ({ ...current, typeFilter: value }));
    }
  };
  const setRankFilter = (value: RankFilter) => {
    if (validRanks.includes(value)) {
      settings.update((current) => ({ ...current, rankFilter: value }));
    }
  };

  const setDraftMode = (value: DraftMode) => {
    const nextMode = sanitizeDraftMode(value);
    const currentMode = get(draftMode);
    if (nextMode === currentMode) return;
    const currentTeams = get(teams);
    if (currentMode === 'tournament') tournamentTeamsCache = currentTeams;
    else
      inhouseTeamsCache = currentTeams.length
        ? currentTeams
        : createInhouseTeams();
    draftMode.set(nextMode);
    teams.set(
      nextMode === 'inhouse'
        ? inhouseTeamsCache.length
          ? inhouseTeamsCache
          : createInhouseTeams()
        : tournamentTeamsCache.length
          ? tournamentTeamsCache
          : buildInitialTournamentTeams(options),
    );
    balanceSummary.set(null);
  };

  const updateLobby = (
    update: (current: DraftLobbyState) => DraftLobbyState,
    resetTeamsAfter = false,
  ) => {
    if (!canEditLobbyDraft()) return;
    lobby.update(update);
    if (resetTeamsAfter) teams.set(createInhouseTeams());
    balanceSummary.set(null);
  };

  const importLobbyText = (text: string) =>
    updateLobby((current) => importLobbyState(current, text, players));
  const setLobbyPlayerPrimaryRole = (lobbyId: string, role: Role) => {
    if (validRoles.includes(role)) {
      updateLobby((current) => setLobbyPrimaryRole(current, lobbyId, role));
    }
  };
  const setLobbyPlayerSecondaryRole = (lobbyId: string, role: Role) => {
    if (validRoles.includes(role)) {
      updateLobby((current) => setLobbySecondaryRole(current, lobbyId, role));
    }
  };
  const toggleLobbyPlayerRole = (lobbyId: string, role: Role) => {
    if (isCoreLobbyRole(role)) {
      updateLobby((current) => toggleLobbyRole(current, lobbyId, role));
    }
  };
  const setLobbyPlayerRank = (
    lobbyId: string,
    rankBucket: InhouseRankBucket,
  ) => {
    if (rankBucketValues.includes(rankBucket)) {
      updateLobby((current) => setLobbyRank(current, lobbyId, rankBucket));
    }
  };
  const setLobbyPlayerNameAt = (index: number, name: string) =>
    updateLobby((current) => setLobbyPlayerName(current, index, name));
  const setLobbyParticipantCount = (count: InhouseParticipantCount) =>
    updateLobby(
      (current) => setLobbyParticipantCountState(current, count),
      true,
    );
  const setLobbyPlayerPoints = (lobbyId: string, points: number) =>
    updateLobby((current) => setLobbyPoints(current, lobbyId, points));
  const removeLobbyPlayer = (lobbyId: string) =>
    updateLobby((current) => removeLobbyPlayerState(current, lobbyId));
  const clearLobbyPlayers = () =>
    updateLobby((current) => clearLobbyPlayersState(current), true);
  const resetLobbyPlayerRoles = () =>
    updateLobby((current) => resetLobbyRoles(current, playerByRiotId));
  const resetLobbyPlayerLevels = () =>
    updateLobby((current) => resetLobbyLevels(current, playerByRiotId));
  const setRankPoint = (rankBucket: InhouseRankBucket, points: number) => {
    if (rankBucketValues.includes(rankBucket) && Number.isFinite(points)) {
      updateLobby((current) => setLobbyRankPoint(current, rankBucket, points));
    }
  };
  const setOpggRegion = (value: string) =>
    updateLobby((current) => setLobbyRegion(current, value));

  const setTournament = (value: string | null) =>
    tournamentId.set(value?.trim().length ? value : null);
  const setTournamentStage = (value: string | null) =>
    tournamentStageId.set(value?.trim().length ? value : null);

  const applyDraftSnapshot = (snapshot: DraftSnapshot) => {
    if (!snapshot || typeof snapshot !== 'object') return;
    isHydrating = true;
    try {
      if (Array.isArray(snapshot.teams)) {
        const hydratedTeams = hydrateIncomingTeams(
          snapshot.teams,
          (riotId, role) => resolvePlayer(riotId, get(lobby).players, role),
          () => buildInitialTournamentTeams(options),
        );
        tournamentTeamsCache = hydratedTeams;
        if (get(draftMode) === 'tournament') teams.set(hydratedTeams);
      }
      if (snapshot.settings) {
        settings.set(sanitizeDraftSettings(snapshot.settings));
      }
      if ('tournamentId' in snapshot) {
        tournamentId.set(snapshot.tournamentId ?? null);
      }
      if ('tournamentStageId' in snapshot) {
        tournamentStageId.set(snapshot.tournamentStageId ?? null);
      }
    } finally {
      isHydrating = false;
    }
  };

  const broadcastDraftBoard = async () => {
    if (get(draftMode) !== 'inhouse') await persistDraftBoard(true);
  };

  const applyInhouseSessionSnapshot = (snapshot: {
    lobby?: DraftLobbyState | null;
    teams?: unknown[] | null;
  }) => {
    if (!options?.sessionDraft) return;
    isHydrating = true;
    try {
      if (snapshot.lobby) lobby.set(sanitizeInhouseLobbyState(snapshot.lobby));
      if (Array.isArray(snapshot.teams)) {
        const hydrated = hydrateIncomingTeams(
          snapshot.teams,
          (riotId, role) => resolvePlayer(riotId, get(lobby).players, role),
          createInhouseTeams,
        );
        if (hydrated.length === 2) teams.set(hydrated);
      }
    } finally {
      isHydrating = false;
    }
  };

  const serializeInhouseSessionSnapshot = () => ({
    lobby: sanitizeInhouseLobbyState(get(lobby)),
    teams: serializeTeamsForPersistence(get(teams)),
  });

  const getState = (self: ShareController) => ({
    collectionId,
    teams: get(self.teams),
    settings: get(self.settings),
    draftMode: get(self.draftMode),
    lobby: get(self.lobby),
    balanceSummary: get(self.balanceSummary),
    mode: get(self.mode),
    tournamentId: get(self.tournamentId),
    tournamentStageId: get(self.tournamentStageId),
    exportJson: get(self.exportJson),
  });

  const api = {
    teams,
    settings,
    draftMode,
    lobby,
    balanceSummary,
    mode,
    tournamentId,
    tournamentStageId,
    exportJson,
    playerPool: players,
    filteredPlayers,
    assignedIds,
    start,
    resetTeams,
    assignToSlot,
    autoBalance: () => {
      if (get(draftMode) === 'inhouse') {
        const currentLobby = get(lobby);
        const result = balanceInhouseTeams(currentLobby.players, {
          participantCount: currentLobby.participantCount,
        });
        balanceSummary.set(result);
        if (result.ok) teams.set(result.teams);
        return;
      }
      if (!canEditPersistedDraft()) return;
      teams.update((current) => autoBalanceTournamentTeams(current, players));
      balanceSummary.set(null);
    },
    setSearchTerm,
    setRoleFilter,
    setTypeFilter,
    setTournament,
    setTournamentStage,
    setDraftMode,
    importLobbyText,
    setLobbyPlayerPrimaryRole,
    setLobbyPlayerSecondaryRole,
    toggleLobbyPlayerRole,
    setLobbyPlayerRank,
    setLobbyPlayerNameAt,
    setLobbyParticipantCount,
    setLobbyPlayerPoints,
    removeLobbyPlayer,
    clearLobbyPlayers,
    resetLobbyPlayerRoles,
    resetLobbyPlayerLevels,
    setRankPoint,
    setOpggRegion,
    setRankFilter,
    addTeam,
    removeTeam,
    renameTeam,
    applyDraftSnapshot,
    applyInhouseSessionSnapshot,
    serializeInhouseSessionSnapshot,
    broadcastDraftBoard,
    serializeDraftBoardForPersistence,
    getState: () => getState(api),
  };

  teams.subscribe(() => {
    if (!isHydrating && get(draftMode) !== 'inhouse') schedulePersist();
  });
  settings.subscribe(() => {
    if (!isHydrating && get(draftMode) !== 'inhouse') schedulePersist();
  });
  tournamentId.subscribe(() => {
    if (!isHydrating) schedulePersist();
  });
  tournamentStageId.subscribe(() => {
    if (!isHydrating) schedulePersist();
  });

  return api;
};

export type { ShareController };
