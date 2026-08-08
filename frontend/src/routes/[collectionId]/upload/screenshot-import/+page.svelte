<script lang="ts">
  import { champions } from '$lib/data/champions';
  import { page } from '$app/stores';
  import { onMount } from 'svelte';
  import {
    createDefaultConfig,
    createEmptyPlayers,
    TEAM_ORDER,
    DEFAULT_TEAM_NAMES,
    clonePayload,
    numericFromString,
    createDefaultObjectives,
    hasUnresolvedChampionAssignments,
    sanitizeUserText,
  } from './domain';

  import type {
    JsonObject,
    JsonValue,
    ParserResult,
    PlayerRow,
    ScreenshotEntry,
    ScreenshotConfig,
    TeamSide,
    ObjectiveKey,
    TeamObjectives,
  } from './types';
  import { isJsonObject } from './types';
  import type {
    TournamentSummary,
    TournamentStageDocument,
  } from '$lib/server/mongo/tournaments/repository';

  import ScreenshotUploadSection from './sections/ScreenshotUploadSection.svelte';
  import ConfigScoreboardSection from './sections/ConfigScoreboardSection.svelte';
  import ParserRunSection from './sections/ParserRunSection.svelte';
  import VerifyAssignmentsSection from './sections/VerifyAssignmentsSection.svelte';
  import {
    swapPlayersWithAssignments,
    swapStatsWithAssignments,
  } from '../shared/editor-helpers';
  import {
    BOOLEAN_FIELDS,
    NUMERIC_FIELDS,
    STAT_FIELD_MAP,
    buildEditablePlayers,
    buildEditableTeams,
  } from './editable-match';
  import {
    clearPersistedScreenshotImportState,
    deleteScreenshotSlots,
    persistLightScreenshotImportState,
    persistScreenshotSlot,
    persistScreenshotsHeavy as persistScreenshotFiles,
    restoreScreenshotImportState,
  } from './storage';
  import {
    hydrateFromParser,
    type HydratedParserState,
  } from './parser-hydration';
  import {
    applyScreenshotOverridesToPayload,
    buildScreenshotGamePayload,
  } from './payload';
  import {
    createParserJobPoller,
    getParserJob,
    submitParserJob,
    type ParserJobState,
  } from './parser-jobs-client';
  import { unlinkedPendingPlayerNames } from '$lib/domain/pending-match';
  import PlayerLinkWarningModal from '$lib/components/inhouse/PlayerLinkWarningModal.svelte';

  // ---------------------------------------------------------------------------
  // constants / ids
  // ---------------------------------------------------------------------------
  const uuid = () =>
    crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;
  const TOTAL_ROWS = 10;

  import type { PageData } from './$types';

  const props = $props<{ data: PageData }>();
  const data = $derived(props.data);
  const collectionPlayers = $derived(data?.rosterPlayers ?? []);
  const pendingMatch = $derived(data?.pendingMatch ?? null);
  const pendingMatchId = $derived(pendingMatch?.pendingMatchId ?? '');
  const knownUnlinkedPlayers = $derived(
    pendingMatch ? unlinkedPendingPlayerNames(pendingMatch.teams) : [],
  );

  const collectionId = $derived($page.params.collectionId ?? '');
  const storageKey = $derived(
    collectionId
      ? `screenshot-import:${collectionId}${pendingMatchId ? `:${pendingMatchId}` : ''}`
      : 'screenshot-import:default',
  );

  const SLOT_COUNT = 4;
  const emptyScreens = () =>
    Array.from({ length: SLOT_COUNT }, () => null as ScreenshotEntry | null);

  // ---------------------------------------------------------------------------
  // state
  // ---------------------------------------------------------------------------
  let screenshots = $state<Array<ScreenshotEntry | null>>(emptyScreens());
  let players = $state<PlayerRow[]>(createEmptyPlayers(uuid));
  let teamNames = $state<Record<TeamSide, string>>({ ...DEFAULT_TEAM_NAMES });
  let teamDisplayNames = $state<Record<TeamSide, string>>({
    ...DEFAULT_TEAM_NAMES,
  });
  let teamObjectives = $state<Record<TeamSide, TeamObjectives>>(
    createDefaultObjectives(),
  );
  let config = $state<ScreenshotConfig>(createDefaultConfig());

  let pendingChampionSwap = $state<string | null>(null);
  let pendingStatsSwap = $state<string | null>(null);
  let playerStatAssignments = $state<Record<string, JsonObject>>({});
  let firstBloodId = $state<string | null>(null);

  let parserRunning = $state(false);
  let parserError = $state<string | null>(null);
  let parserJob = $state<ParserJobState | null>(null);
  let parserResult = $state<ParserResult | null>(null);
  let exportPreview = $state('');
  let copyFeedback = $state('');
  let saveScope = $state<'pickup' | 'tournament'>('pickup');
  let saveTournamentId = $state('');
  let saveTournamentStage = $state('');
  let saveSlug = $state('');
  let saveError = $state<string | null>(null);
  let saveSuccess = $state<string | null>(null);
  let saveRunning = $state(false);
  let unlinkedWarningOpen = $state(false);
  let unlinkedWarningPlayers = $state<string[]>([]);
  let importWarningPlayers = $state<string[]>([]);
  const tournaments = $derived(
    (props.data?.tournaments ?? []) as TournamentSummary[],
  );
  const selectedTournament = $derived<TournamentSummary | null>(
    tournaments.find(
      (t: TournamentSummary) => t.tournamentId === saveTournamentId,
    ) ?? null,
  );
  const selectedStage = $derived<TournamentStageDocument | null>(
    selectedTournament?.stages?.find(
      (s: TournamentStageDocument) => s.stageId === saveTournamentStage,
    ) ?? null,
  );

  const editablePlayers = $derived(
    buildEditablePlayers({ players, playerStatAssignments, firstBloodId }),
  );
  const editableTeams = $derived(
    buildEditableTeams({
      editablePlayers,
      teamNames,
      teamDisplayNames,
      teamObjectives,
    }),
  );
  const unresolvedChampionAssignments = $derived(
    hasUnresolvedChampionAssignments({ players, config }),
  );

  const handleEditableStatChange = (
    playerId: string,
    field: string,
    value: string | number | boolean,
  ) => {
    const path = STAT_FIELD_MAP[field] ?? field;
    const isNumeric = NUMERIC_FIELDS.has(field);
    const isBoolean = BOOLEAN_FIELDS.has(field);

    const next = clonePayload(playerStatAssignments[playerId] ?? {});
    const segments = path.split('.');
    let cursor: JsonObject = next;
    for (let i = 0; i < segments.length - 1; i += 1) {
      const key = segments[i];
      if (!isJsonObject(cursor[key])) {
        cursor[key] = {};
      }
      cursor = cursor[key] as JsonObject;
    }
    const leaf = segments[segments.length - 1];
    let updated: JsonValue = value;
    if (isBoolean) {
      updated = Boolean(value);
    } else if (isNumeric) {
      updated =
        numericFromString(
          typeof value === 'string' || typeof value === 'number'
            ? value
            : undefined,
          0,
        ) ?? 0;
    }
    cursor[leaf] = updated;

    if (field === 'combat.firstblood') {
      const combat = isJsonObject(next.combat) ? next.combat : {};
      const misc = isJsonObject(next.misc) ? next.misc : {};
      combat.first_blood = updated;
      misc.firstblood = updated;
      next.combat = combat;
      next.misc = misc;
      firstBloodId = updated
        ? playerId
        : firstBloodId === playerId
          ? null
          : firstBloodId;
    }

    playerStatAssignments = { ...playerStatAssignments, [playerId]: next };

    // keep the lightweight player row in sync for quick editing elsewhere
    players = players.map((p) => {
      if (p.id !== playerId) return p;
      if (field === 'combat.kda') return { ...p, kda: String(value ?? '') };
      if (field === 'incomeAndMinions.minionsKilled')
        return { ...p, cs: String(value ?? '') };
      if (field === 'incomeAndMinions.goldEarned')
        return { ...p, gold: String(value ?? '') };
      if (field === 'damageDealt.totalToChampions')
        return { ...p, damage: String(value ?? '') };
      return p;
    });

    if (parserResult) regenExportPreview();
    else persistLightState();
  };

  const persistLightState = () => {
    persistLightScreenshotImportState(storageKey, {
      parserResult,
      players,
      teamNames,
      teamDisplayNames,
      teamObjectives,
      playerStatAssignments,
      firstBloodId,
      config,
      screenshots,
    });
  };

  const persistScreenshotsHeavy = async () => {
    await persistScreenshotFiles(storageKey, screenshots);
  };

  const restorePersistedState = async () => {
    try {
      const cached = await restoreScreenshotImportState({
        storageKey,
        uuid,
        totalRows: TOTAL_ROWS,
        currentTeamObjectives: teamObjectives,
      });
      if (!cached) return false;

      if (cached.parserResult) {
        parserResult = cached.parserResult;
      }
      if (cached.players) {
        players = cached.players;
      }
      if (cached.teamNames) {
        teamNames = cached.teamNames;
      }
      if (cached.teamDisplayNames) {
        teamDisplayNames = cached.teamDisplayNames;
      }
      if (cached.teamObjectives) {
        teamObjectives = cached.teamObjectives;
      }
      if (cached.playerStatAssignments) {
        playerStatAssignments = cached.playerStatAssignments;
      }
      if (typeof cached.firstBloodId === 'string') {
        firstBloodId = cached.firstBloodId;
      }
      if (cached.config) {
        config = cached.config;
      }
      if (cached.screenshots) {
        screenshots = cached.screenshots;
      }

      if (parserResult) {
        regenExportPreview();
      }
      return true;
    } catch {
      clearPersistedState();
      return false;
    }
  };

  const prefillPendingMatch = () => {
    if (!pendingMatch) return;
    const seeded = pendingMatch.teams.flatMap(
      (team: (typeof pendingMatch.teams)[number], teamIndex: number) =>
        team.players.map(
          (player: (typeof team.players)[number], playerIndex: number) => ({
            id: uuid(),
            team: teamIndex === 0 ? ('blue' as const) : ('red' as const),
            slot: playerIndex + 1,
            champion: '',
            summoner: player.displayName,
            kda: '',
            cs: '',
            gold: '',
            damage: '',
          }),
        ),
    );
    if (seeded.length === TOTAL_ROWS) players = seeded;
    teamNames = { ...DEFAULT_TEAM_NAMES };
    teamDisplayNames = {
      blue: pendingMatch.teams[0]?.name || DEFAULT_TEAM_NAMES.blue,
      red: pendingMatch.teams[1]?.name || DEFAULT_TEAM_NAMES.red,
    };
    config = createDefaultConfig();
    persistLightState();
  };

  const initializePage = async () => {
    const restored = await restorePersistedState();
    if (!restored) prefillPendingMatch();
    const jobId = $page.url.searchParams.get('jobId');
    if (jobId) void loadParserJob(jobId, true);
  };

  onMount(() => {
    void initializePage();
    return () => {
      clearParserPoll();
    };
  });

  const clearPersistedState = () => {
    clearPersistedScreenshotImportState(storageKey);
  };

  const parserPoller = createParserJobPoller({
    poll: (jobId) => loadParserJob(jobId, false),
  });

  const clearParserPoll = () => parserPoller.stop();

  const scheduleParserPoll = (jobId: string) => {
    if (typeof window !== 'undefined') parserPoller.start(jobId);
  };

  const applyParserJob = (job: ParserJobState, hydrateOnSuccess: boolean) => {
    parserJob = job;
    if (job.status === 'queued' || job.status === 'running') {
      scheduleParserPoll(job.jobId);
      return;
    }

    clearParserPoll();
    if (job.status === 'succeeded' && hydrateOnSuccess && job.result) {
      populateFromParser(job.result);
    }
  };

  const loadParserJob = async (jobId: string, hydrateOnSuccess: boolean) => {
    if (!collectionId || !jobId) return;
    const response = await getParserJob(collectionId, jobId);
    if (!response.ok) {
      parserError = response.error;
      clearParserPoll();
      return;
    }
    applyParserJob(response.data, hydrateOnSuccess);
  };

  // ---------------------------------------------------------------------------
  // shared handlers
  // ---------------------------------------------------------------------------
  const updateConfigBan = (side: TeamSide, index: number, value: string) => {
    const next = side === 'blue' ? [...config.blue_bans] : [...config.red_bans];
    next[index] = value;
    config =
      side === 'blue'
        ? { ...config, blue_bans: next }
        : { ...config, red_bans: next };
    persistLightState();
  };

  const setTeam1Side = (side: 'Blue Side' | 'Red Side') => {
    config = { ...config, team1_side: side };
    persistLightState();
  };

  const resetAfterScreenshotChange = () => {
    clearParserPoll();
    parserJob = null;
    parserResult = null;
    exportPreview = '';
    parserError = null;
    playerStatAssignments = {};
    teamObjectives = createDefaultObjectives();
    teamDisplayNames = { ...DEFAULT_TEAM_NAMES };
    persistLightState();
  };

  const setScreenshot = (index: number, entry: ScreenshotEntry | null) => {
    if (index < 0 || index >= SLOT_COUNT) return;
    const next = [...screenshots];
    const prev = next[index];
    if (prev) URL.revokeObjectURL(prev.previewUrl);
    next[index] = entry;
    screenshots = next;

    if (!entry && next.every((shot) => !shot)) {
      // fully cleared via individual removes
      players = createEmptyPlayers(uuid);
      teamNames = { ...DEFAULT_TEAM_NAMES };
      teamObjectives = createDefaultObjectives();
      playerStatAssignments = {};
      parserJob = null;
      parserResult = null;
      exportPreview = '';
      parserError = null;
      clearPersistedState();
      void deleteScreenshotSlots(storageKey, SLOT_COUNT);
    } else {
      resetAfterScreenshotChange();
      persistLightState();

      if (entry) {
        // write just this slot
        void persistScreenshotSlot(storageKey, index, entry);
      } else {
        // remove this slot
        void persistScreenshotSlot(storageKey, index, null);
      }

      // if all 4 filled now, persist all heavy
      if (next.every((shot) => !!shot)) {
        void persistScreenshotsHeavy();
      }
    }
  };

  const removeScreenshot = (index: number) => {
    setScreenshot(index, null);
  };

  // clear-all handler (called from upload section)
  const clearAllScreenshots = async () => {
    clearParserPoll();
    // revoke current objectURLs
    screenshots.forEach((shot) => {
      if (shot) URL.revokeObjectURL(shot.previewUrl);
    });
    screenshots = emptyScreens();

    // reset everything just like when all slots are empty
    players = createEmptyPlayers(uuid);
    teamNames = { ...DEFAULT_TEAM_NAMES };
    teamObjectives = createDefaultObjectives();
    playerStatAssignments = {};
    firstBloodId = null;
    parserJob = null;
    parserResult = null;
    exportPreview = '';
    parserError = null;

    clearPersistedState();

    await deleteScreenshotSlots(storageKey, SLOT_COUNT);

    // re-store clean state
    persistLightState();
  };

  const buildParserConfig = () => ({
    team1_side: config.team1_side,
    blue_bans: config.blue_bans,
    red_bans: config.red_bans,
    roster: players.map((p) => ({
      team: p.team === 'blue' ? 'Blue Side' : 'Red Side',
      summoner: p.summoner,
      champion: p.champion.trim() || null,
    })),
  });

  const submitToParser = async () => {
    parserError = null;
    copyFeedback = '';

    const filledShots = screenshots.filter((shot): shot is ScreenshotEntry =>
      Boolean(shot),
    );
    if (filledShots.length !== SLOT_COUNT) {
      parserError = 'Upload all four screenshots before running the parser.';
      return;
    }

    const cfg = buildParserConfig();
    if (cfg.roster.filter((r) => r.summoner).length !== TOTAL_ROWS) {
      parserError =
        'Fill team and summoner for all 10 players before running the parser.';
      return;
    }

    const formData = new FormData();
    formData.append('config', JSON.stringify(cfg));
    if (pendingMatchId) formData.append('pendingMatchId', pendingMatchId);
    filledShots.forEach((shot) =>
      formData.append('images[]', shot.file, shot.name),
    );

    parserRunning = true;
    parserJob = null;
    parserResult = null;
    exportPreview = '';
    firstBloodId = null;

    try {
      const response = await submitParserJob(collectionId, formData);
      if (!response.ok) throw new Error(response.error);
      applyParserJob(response.data, false);
      // after success, persist light & heavy
      persistLightState();
      await persistScreenshotsHeavy();
    } catch (err) {
      parserError = err instanceof Error ? err.message : 'Unknown error';
    } finally {
      parserRunning = false;
    }
  };

  const submitAnotherGame = async () => {
    clearParserPoll();
    screenshots.forEach((shot) => {
      if (shot) URL.revokeObjectURL(shot.previewUrl);
    });
    screenshots = emptyScreens();
    parserJob = null;
    parserResult = null;
    exportPreview = '';
    parserError = null;
    copyFeedback = '';
    saveError = null;
    saveSuccess = null;
    playerStatAssignments = {};
    teamObjectives = createDefaultObjectives();
    teamDisplayNames = { ...DEFAULT_TEAM_NAMES };
    firstBloodId = null;
    await deleteScreenshotSlots(storageKey, SLOT_COUNT);
    persistLightState();
  };

  const reviewParserJob = async () => {
    if (!parserJob) return;
    if (parserJob.status === 'succeeded' && parserJob.result) {
      populateFromParser(parserJob.result);
      return;
    }
    await loadParserJob(parserJob.jobId, true);
  };

  const hydrateParserState = (payload: ParserResult) =>
    hydrateFromParser({ payload, uuid, currentTeamObjectives: teamObjectives });

  const deriveFirstBloodId = (hydrated: HydratedParserState) => {
    for (const player of hydrated.players) {
      const assignment = hydrated.assignments[player.id];
      const combat = isJsonObject(assignment?.combat) ? assignment.combat : {};
      const misc = isJsonObject(assignment?.misc) ? assignment.misc : {};
      if (
        combat.firstblood === true ||
        combat.first_blood === true ||
        misc.firstblood === true ||
        misc.first_blood === true
      ) {
        return player.id;
      }
    }
    return null;
  };

  const applyHydratedState = (hydrated: HydratedParserState) => {
    players = hydrated.players;
    teamNames = hydrated.teamNames;
    teamDisplayNames = hydrated.displayNames;
    pendingChampionSwap = null;
    pendingStatsSwap = null;
    playerStatAssignments = hydrated.assignments;
    teamObjectives = hydrated.objectives;
    config = {
      ...config,
      blue_bans: hydrated.bans.blue,
      red_bans: hydrated.bans.red,
    };
    firstBloodId = deriveFirstBloodId(hydrated);
  };

  const applyOverridesToPayload = (basePayload: ParserResult) => {
    return applyScreenshotOverridesToPayload({
      basePayload,
      players,
      playerStatAssignments,
      teamNames,
      teamDisplayNames,
      teamObjectives,
      firstBloodId,
      config,
    });
  };

  const populateFromParser = (payload: ParserResult) => {
    parserResult = payload;
    const hydrated = hydrateParserState(payload);
    applyHydratedState(hydrated);
    regenExportPreview();
  };

  const regenExportPreview = () => {
    if (!parserResult) {
      exportPreview = '';
      clearPersistedState();
      return;
    }

    const clone = applyOverridesToPayload(parserResult);
    exportPreview = JSON.stringify(clone, null, 2);
    persistLightState();
  };

  const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
    players = players.map((p) => (p.id === id ? { ...p, [field]: value } : p));
    if (parserResult) regenExportPreview();
    else persistLightState();
  };

  const updateObjective = (
    side: TeamSide,
    key: ObjectiveKey,
    value: string,
  ) => {
    const sanitized = sanitizeUserText(value);
    teamObjectives = {
      ...teamObjectives,
      [side]: {
        ...teamObjectives[side],
        [key]: sanitized,
      },
    };
    if (parserResult) regenExportPreview();
    else persistLightState();
  };

  const copyExport = async () => {
    if (!exportPreview || typeof navigator === 'undefined') return;
    await navigator.clipboard.writeText(exportPreview);
    copyFeedback = 'Copied!';
    setTimeout(() => (copyFeedback = ''), 1600);
  };

  const setFirstBlood = (id: string | null) => {
    firstBloodId = id;
    if (parserResult) regenExportPreview();
    else persistLightState();
  };

  const applyScope = (scope: 'pickup' | 'tournament') => {
    saveScope = scope;
    if (scope !== 'tournament') {
      saveTournamentId = '';
      saveTournamentStage = '';
      return;
    }
    // default to first tournament when entering tournament mode
    if (!saveTournamentId && tournaments.length) {
      saveTournamentId = tournaments[0].tournamentId;
      saveTournamentStage = tournaments[0].stages?.[0]?.stageId ?? '';
    }
  };

  const applyTournament = (id: string) => {
    saveTournamentId = id;
    const match = tournaments.find((t) => t.tournamentId === id);
    if (match) {
      // keep stage if still valid, otherwise default to first stage
      const stillValid = match.stages?.some(
        (s) => s.stageId === saveTournamentStage,
      );
      saveTournamentStage = stillValid
        ? saveTournamentStage
        : (match.stages?.[0]?.stageId ?? '');
    } else {
      saveTournamentStage = '';
    }
  };

  const applyStage = (stageId: string) => {
    saveTournamentStage = stageId;
  };

  const applyTeamDisplayName = (side: TeamSide, value: string) => {
    const sanitized = sanitizeUserText(value);
    teamDisplayNames = { ...teamDisplayNames, [side]: sanitized };
    if (parserResult) regenExportPreview();
    else persistLightState();
  };

  const buildGamePayload = () => {
    return buildScreenshotGamePayload({
      parserResult,
      collectionId,
      saveScope,
      selectedTournament,
      selectedStage,
      saveSlug,
      players,
      playerStatAssignments,
      teamNames,
      teamDisplayNames,
      teamObjectives,
      firstBloodId,
      config,
      pendingMatchId,
    });
  };

  const performSaveGame = async (acknowledgeUnlinkedPlayers: boolean) => {
    saveError = null;
    saveSuccess = null;
    importWarningPlayers = [];

    if (!parserResult) {
      saveError = 'Run the parser and verify assignments before saving.';
      return;
    }
    if (unresolvedChampionAssignments) {
      saveError = 'Review or correct every champion and ban before saving.';
      return;
    }

    const payload = buildGamePayload();
    if (!payload) {
      saveError = 'No payload to save.';
      return;
    }
    if (acknowledgeUnlinkedPlayers) {
      payload.acknowledgeUnlinkedPlayers = true;
    }

    saveRunning = true;
    try {
      const res = await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as {
        slug?: string;
        error?: string;
        code?: string;
        players?: unknown;
        warnings?: Array<{ code?: string; players?: unknown }>;
      };
      if (!res.ok) {
        if (body.code === 'unlinked_players_confirmation_required') {
          unlinkedWarningPlayers = Array.isArray(body.players)
            ? body.players.filter(
                (player): player is string =>
                  typeof player === 'string' && Boolean(player.trim()),
              )
            : knownUnlinkedPlayers;
          unlinkedWarningOpen = true;
          return;
        }
        throw new Error(body?.error ?? 'Failed to save game');
      }
      saveSuccess = body?.slug ? `Saved as ${body.slug}` : 'Saved';
      const importWarning = body.warnings?.find(
        (warning) => warning.code === 'players_not_added',
      );
      importWarningPlayers = Array.isArray(importWarning?.players)
        ? importWarning.players.filter(
            (player): player is string =>
              typeof player === 'string' && Boolean(player.trim()),
          )
        : [];
    } catch (err) {
      saveError = err instanceof Error ? err.message : 'Failed to save game';
    } finally {
      saveRunning = false;
    }
  };

  const saveGame = async () => {
    saveError = null;
    saveSuccess = null;
    if (pendingMatchId && knownUnlinkedPlayers.length) {
      unlinkedWarningPlayers = [...knownUnlinkedPlayers];
      unlinkedWarningOpen = true;
      return;
    }
    await performSaveGame(false);
  };

  const confirmSaveWithUnlinkedPlayers = () => {
    unlinkedWarningOpen = false;
    void performSaveGame(true);
  };

  const toggleSwap = (id: string) => {
    if (!pendingChampionSwap) {
      pendingChampionSwap = id;
      return;
    }
    if (pendingChampionSwap === id) {
      pendingChampionSwap = null;
      return;
    }
    const { players: nextPlayers, assignments } = swapPlayersWithAssignments(
      players,
      playerStatAssignments,
      pendingChampionSwap,
      id,
    );
    players = nextPlayers;
    playerStatAssignments = assignments;
    pendingChampionSwap = null;
    if (parserResult) regenExportPreview();
    else persistLightState();
  };

  const toggleStatsSwap = (id: string) => {
    if (!pendingStatsSwap) {
      pendingStatsSwap = id;
      return;
    }
    if (pendingStatsSwap === id) {
      pendingStatsSwap = null;
      return;
    }

    const { players: nextPlayers, assignments } = swapStatsWithAssignments(
      players,
      playerStatAssignments,
      pendingStatsSwap,
      id,
    );
    players = nextPlayers;
    playerStatAssignments = assignments;
    pendingStatsSwap = null;
    if (parserResult) regenExportPreview();
    else persistLightState();
  };
</script>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10">
  <ScreenshotUploadSection
    {screenshots}
    on:setScreenshot={({ detail }) => setScreenshot(detail.index, detail.entry)}
    on:remove={({ detail }) => removeScreenshot(detail.index)}
    on:clearAll={clearAllScreenshots}
  />

  <ConfigScoreboardSection
    {players}
    {config}
    {teamNames}
    teamOrder={TEAM_ORDER}
    {champions}
    {collectionPlayers}
    objectives={teamObjectives}
    on:updatePlayer={({ detail }) =>
      updatePlayer(detail.id, detail.field, detail.value)}
    on:updateBan={({ detail }) =>
      updateConfigBan(detail.side, detail.index, detail.value)}
    on:setTeam1Side={({ detail }) => setTeam1Side(detail.side)}
    {pendingChampionSwap}
    {pendingStatsSwap}
    on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
    on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
    on:updateObjective={({ detail }) =>
      updateObjective(detail.side, detail.key, detail.value)}
  />

  <ParserRunSection
    {parserRunning}
    {parserError}
    {parserJob}
    on:run={submitToParser}
    on:submitAnother={submitAnotherGame}
    on:reviewJob={reviewParserJob}
  />

  {#if parserResult}
    <VerifyAssignmentsSection
      {players}
      {teamNames}
      team1Side={config.team1_side}
      {teamDisplayNames}
      {teamObjectives}
      teamOrder={TEAM_ORDER}
      {exportPreview}
      {copyFeedback}
      {pendingChampionSwap}
      {pendingStatsSwap}
      {editablePlayers}
      {editableTeams}
      {firstBloodId}
      {tournaments}
      {saveScope}
      {saveTournamentId}
      {saveTournamentStage}
      {saveSlug}
      {saveRunning}
      {saveError}
      {saveSuccess}
      blockedByUnresolved={unresolvedChampionAssignments}
      on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
      on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
      on:statChange={({ detail }) =>
        handleEditableStatChange(detail.id, detail.field, detail.value)}
      on:copy={copyExport}
      on:setFirstBlood={({ detail }) => setFirstBlood(detail.id)}
      on:setScope={({ detail }) => applyScope(detail.scope)}
      on:setTeamDisplayName={({ detail }) =>
        applyTeamDisplayName(detail.side, detail.value)}
      on:setObjective={({ detail }) =>
        updateObjective(detail.side, detail.key, detail.value)}
      on:setTournamentId={({ detail }) => applyTournament(detail.value)}
      on:setTournamentStage={({ detail }) => applyStage(detail.value)}
      on:setSlug={({ detail }) => (saveSlug = detail.value)}
      on:save={saveGame}
      on:clear={() => {
        if (!parserResult) return;
        const hydrated = hydrateParserState(parserResult);
        applyHydratedState(hydrated);
        regenExportPreview();
      }}
    />
  {/if}
</div>

<PlayerLinkWarningModal
  open={unlinkedWarningOpen}
  kind="unlinked"
  players={unlinkedWarningPlayers}
  {collectionId}
  onClose={() => (unlinkedWarningOpen = false)}
  onConfirm={confirmSaveWithUnlinkedPlayers}
/>

<PlayerLinkWarningModal
  open={importWarningPlayers.length > 0}
  kind="import-failed"
  players={importWarningPlayers}
  {collectionId}
  onClose={() => (importWarningPlayers = [])}
/>
