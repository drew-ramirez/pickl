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
    objectivesArrayToRecord,
  } from './domain';

  import type {
    JsonObject,
    JsonValue,
    ParserResult,
    ScreenshotParserResult,
    ScreenshotDraftResult,
    DraftIdentityEnrichment,
    DraftRowResolution,
    PhysicalTeam,
    RowId,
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
  import ParserRunSection from './sections/ParserRunSection.svelte';
  import ReviewMatchSection from './sections/ReviewMatchSection.svelte';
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
    samePersistedParserDraft,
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
  import {
    createDraftRowResolutions,
    draftResolutionIssues,
    pendingParticipantIssues,
    projectScreenshotDraft,
    swapDraftPlacements,
  } from './draft-review';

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
  let parserDraft = $state<ScreenshotDraftResult | null>(null);
  let draftEnrichment = $state<DraftIdentityEnrichment | null>(null);
  let draftResolutions = $state<Record<RowId, DraftRowResolution>>(
    {} as Record<RowId, DraftRowResolution>,
  );
  let draftTeam1Side = $state<'Blue Side' | 'Red Side' | null>(null);
  let draftAssignmentConfirmed = $state(false);
  let draftBanResolutions = $state<
    Record<PhysicalTeam, Array<string | null | undefined>>
  >({ team1: Array(5).fill(undefined), team2: Array(5).fill(undefined) });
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
  const legacyUnresolvedChampionAssignments = $derived(
    hasUnresolvedChampionAssignments({ players, config }),
  );
  const draftReviewIssues = $derived(
    parserDraft
      ? draftResolutionIssues({
          draft: parserDraft,
          resolutions: draftResolutions,
          assignmentConfirmed: draftAssignmentConfirmed,
        })
      : [],
  );
  const draftBanUnresolved = $derived(
    parserDraft
      ? (['team1', 'team2'] as const).some((team) =>
          draftBanResolutions[team].some((value) => value === undefined),
        )
      : false,
  );
  const pendingReconciliationIssues = $derived(
    parserDraft && pendingMatch
      ? pendingParticipantIssues({
          resolutions: draftResolutions,
          team1Side: draftTeam1Side,
          pendingTeams: pendingMatch.teams,
        })
      : [],
  );
  const unresolvedChampionAssignments = $derived(
    parserDraft
      ? !draftTeam1Side || draftReviewIssues.length > 0 || draftBanUnresolved
      : legacyUnresolvedChampionAssignments,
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
      parserJobId: parserJob?.jobId ?? null,
      parserDraft,
      identityEnrichment: draftEnrichment,
      draftResolutions,
      draftTeam1Side,
      draftAssignmentConfirmed,
      draftBanResolutions,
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
      if (cached.parserDraft && cached.parserJobId) {
        parserDraft = cached.parserDraft;
        draftEnrichment = cached.identityEnrichment ?? null;
        draftResolutions =
          cached.draftResolutions ??
          createDraftRowResolutions({
            draft: cached.parserDraft,
            enrichment: cached.identityEnrichment,
          });
        draftTeam1Side = cached.draftTeam1Side ?? null;
        draftAssignmentConfirmed = cached.draftAssignmentConfirmed ?? false;
        draftBanResolutions =
          cached.draftBanResolutions ?? initialDraftBans(cached.parserDraft);
        parserJob = {
          jobId: cached.parserJobId,
          status: 'succeeded',
          queuePosition: null,
          result: cached.parserDraft,
          identityEnrichment: cached.identityEnrichment,
        };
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
      if (cached.parserJobId) void loadParserJob(cached.parserJobId);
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
    if (jobId) void loadParserJob(jobId);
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

  const resetDraftReview = () => {
    parserDraft = null;
    draftEnrichment = null;
    draftResolutions = {} as Record<RowId, DraftRowResolution>;
    draftTeam1Side = null;
    draftAssignmentConfirmed = false;
    draftBanResolutions = {
      team1: Array(5).fill(undefined),
      team2: Array(5).fill(undefined),
    };
  };

  const parserPoller = createParserJobPoller({
    poll: (jobId) => loadParserJob(jobId),
  });

  const clearParserPoll = () => parserPoller.stop();

  const scheduleParserPoll = (jobId: string) => {
    if (typeof window !== 'undefined') parserPoller.start(jobId);
  };

  const applyParserJob = (job: ParserJobState) => {
    const preserveRestoredReview =
      job.status === 'succeeded' &&
      job.result?.result_kind === 'screenshot_draft' &&
      samePersistedParserDraft({
        persistedJobId: parserJob?.jobId,
        persistedDraft: parserDraft,
        serverJobId: job.jobId,
        serverDraft: job.result,
      });
    parserJob = job;
    if (job.status === 'queued' || job.status === 'running') {
      scheduleParserPoll(job.jobId);
      return;
    }

    clearParserPoll();
    if (
      preserveRestoredReview &&
      job.result?.result_kind === 'screenshot_draft'
    ) {
      parserDraft = job.result;
      draftEnrichment = job.identityEnrichment ?? draftEnrichment;
      rebuildDraftProjection();
      regenExportPreview();
      return;
    }
    if (job.status === 'succeeded' && job.result) {
      populateFromParser(job.result, job.identityEnrichment ?? null);
    }
  };

  const loadParserJob = async (jobId: string) => {
    if (!collectionId || !jobId) return;
    const response = await getParserJob(collectionId, jobId);
    if (!response.ok) {
      parserError = response.error;
      clearParserPoll();
      return;
    }
    applyParserJob(response.data);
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
    draftTeam1Side = side;
    config = { ...config, team1_side: side };
    if (parserDraft) {
      rebuildDraftProjection();
      regenExportPreview();
    } else {
      persistLightState();
    }
  };

  const resetAfterScreenshotChange = () => {
    clearParserPoll();
    parserJob = null;
    parserResult = null;
    resetDraftReview();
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
      resetDraftReview();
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
    resetDraftReview();
    exportPreview = '';
    parserError = null;

    clearPersistedState();

    await deleteScreenshotSlots(storageKey, SLOT_COUNT);

    // re-store clean state
    persistLightState();
  };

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

    const formData = new FormData();
    if (pendingMatchId) formData.append('pendingMatchId', pendingMatchId);
    filledShots.forEach((shot) =>
      formData.append('images[]', shot.file, shot.name),
    );

    parserRunning = true;
    parserJob = null;
    parserResult = null;
    resetDraftReview();
    exportPreview = '';
    firstBloodId = null;

    try {
      const response = await submitParserJob(collectionId, formData);
      if (!response.ok) throw new Error(response.error);
      applyParserJob(response.data);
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
    resetDraftReview();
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

  const hydrateParserState = (
    payload: ScreenshotParserResult,
    identityEnrichment: DraftIdentityEnrichment | null = null,
  ) =>
    hydrateFromParser({
      payload,
      uuid,
      currentTeamObjectives: teamObjectives,
      identityEnrichment,
    });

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

  const initialDraftBans = (draft: ScreenshotDraftResult) => {
    const result = {
      team1: Array<string | null | undefined>(5).fill(undefined),
      team2: Array<string | null | undefined>(5).fill(undefined),
    };
    for (const physicalTeam of ['team1', 'team2'] as const) {
      const team = draft.physical_teams[physicalTeam];
      const bans =
        isJsonObject(team) && Array.isArray(team.bans) ? team.bans : [];
      result[physicalTeam] = Array.from({ length: 5 }, (_, index) => {
        const match = bans[index];
        if (!isJsonObject(match)) return undefined;
        if (match.status === 'empty') return null;
        return match.status === 'accepted' && typeof match.champion === 'string'
          ? match.champion
          : undefined;
      });
    }
    return result;
  };

  const sideForPhysical = (physicalTeam: PhysicalTeam): TeamSide => {
    const team1 = draftTeam1Side === 'Red Side' ? 'red' : 'blue';
    return physicalTeam === 'team1' ? team1 : team1 === 'blue' ? 'red' : 'blue';
  };

  const syncDraftReviewState = () => {
    if (!parserDraft) return;
    const existingById = new Map(players.map((player) => [player.id, player]));
    const nextAssignments = { ...playerStatAssignments };
    players = Object.values(draftResolutions)
      .map((resolution) => {
        const observed = parserDraft?.rows.find(
          (row) => row.row_id === resolution.rowId,
        );
        const existing = existingById.get(resolution.rowId);
        const team = sideForPhysical(resolution.placement.physicalTeam);
        const identity = resolution.selectedPuuid
          ? draftEnrichment?.options.find(
              (option) => option.puuid === resolution.selectedPuuid,
            )
          : null;
        const assignment = clonePayload(
          nextAssignments[resolution.rowId] ?? observed?.stats ?? {},
        );
        assignment.team = team === 'blue' ? 'Blue Side' : 'Red Side';
        assignment.summoner = resolution.displayName;
        assignment.champion = resolution.champion;
        if (identity) {
          assignment.identity = {
            puuid: identity.puuid,
            riotId: identity.riotId,
            gameName: identity.gameName,
            tagLine: identity.tagLine,
            platformId: identity.platformId,
          };
        } else {
          delete assignment.identity;
        }
        nextAssignments[resolution.rowId] = assignment;
        return {
          ...(existing ?? {
            id: resolution.rowId,
            kda: '',
            cs: '',
            gold: '',
            damage: '',
          }),
          id: resolution.rowId,
          team,
          slot: resolution.placement.slot + 1,
          summoner: resolution.displayName,
          champion: resolution.champion ?? '',
          selectedPuuid: resolution.selectedPuuid,
        } as PlayerRow;
      })
      .sort(
        (left, right) =>
          TEAM_ORDER.indexOf(left.team) - TEAM_ORDER.indexOf(right.team) ||
          left.slot - right.slot,
      );
    playerStatAssignments = nextAssignments;

    const nextObjectives = createDefaultObjectives();
    for (const physicalTeam of ['team1', 'team2'] as const) {
      const side = sideForPhysical(physicalTeam);
      const team = parserDraft.physical_teams[physicalTeam];
      const values =
        isJsonObject(team) &&
        Array.isArray(team.objectives_from_scoreboard_order)
          ? team.objectives_from_scoreboard_order.map((value) =>
              typeof value === 'number' ? value : undefined,
            )
          : undefined;
      nextObjectives[side] = values
        ? objectivesArrayToRecord(values as number[])
        : teamObjectives[side];
    }
    teamObjectives = nextObjectives;
    config = {
      ...config,
      team1_side: draftTeam1Side ?? 'Blue Side',
      blue_bans: draftBanResolutions[
        sideForPhysical('team1') === 'blue' ? 'team1' : 'team2'
      ].map((ban) => ban ?? ''),
      red_bans: draftBanResolutions[
        sideForPhysical('team1') === 'red' ? 'team1' : 'team2'
      ].map((ban) => ban ?? ''),
    };
  };

  const rebuildDraftProjection = () => {
    if (!parserDraft) return;
    syncDraftReviewState();
    parserResult = projectScreenshotDraft({
      draft: parserDraft,
      resolutions: draftResolutions,
      team1Side: draftTeam1Side ?? 'Blue Side',
      enrichment: draftEnrichment,
      banResolutions: {
        team1: draftBanResolutions.team1,
        team2: draftBanResolutions.team2,
      },
      statOverrides: playerStatAssignments,
      displayNames: teamDisplayNames,
    });
  };

  const populateFromParser = (
    payload: ScreenshotParserResult,
    identityEnrichment: DraftIdentityEnrichment | null = null,
  ) => {
    if (payload.result_kind === 'screenshot_draft') {
      parserDraft = payload;
      draftEnrichment = identityEnrichment;
      draftResolutions = createDraftRowResolutions({
        draft: payload,
        enrichment: identityEnrichment,
      });
      draftTeam1Side = payload.orientation.team1_side;
      draftAssignmentConfirmed = payload.stats_assignment.status === 'accepted';
      draftBanResolutions = initialDraftBans(payload);
      const hydrated = hydrateParserState(payload, identityEnrichment);
      applyHydratedState(hydrated);
      rebuildDraftProjection();
    } else {
      resetDraftReview();
      parserResult = payload;
      const hydrated = hydrateParserState(payload);
      applyHydratedState(hydrated);
    }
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
    if (parserDraft && (field === 'summoner' || field === 'champion')) {
      const rowId = id as RowId;
      const resolution = draftResolutions[rowId];
      if (resolution) {
        draftResolutions = {
          ...draftResolutions,
          [rowId]: {
            ...resolution,
            ...(field === 'summoner'
              ? {
                  displayName: value,
                  displayNameSource: 'user' as const,
                  nameConfirmed: Boolean(value.trim()),
                }
              : {
                  champion: value || null,
                  championSource: value
                    ? ('user' as const)
                    : ('unresolved' as const),
                }),
          },
        };
        rebuildDraftProjection();
      }
    }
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
      parserJobId: parserJob?.jobId ?? null,
      parserDraft,
      draftResolutions,
      draftTeam1Side,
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
    if (parserDraft) {
      draftResolutions = swapDraftPlacements(
        draftResolutions,
        pendingChampionSwap as RowId,
        id as RowId,
      );
      pendingChampionSwap = null;
      rebuildDraftProjection();
      regenExportPreview();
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

  const updateDraftResolution = (
    rowId: RowId,
    update: Partial<DraftRowResolution>,
  ) => {
    const current = draftResolutions[rowId];
    if (!current) return;
    draftResolutions = {
      ...draftResolutions,
      [rowId]: { ...current, ...update },
    };
    rebuildDraftProjection();
    regenExportPreview();
  };

  const setDraftIdentity = (rowId: RowId, puuid: string | null) => {
    const option = puuid
      ? draftEnrichment?.options.find((candidate) => candidate.puuid === puuid)
      : null;
    updateDraftResolution(rowId, {
      selectedPuuid: puuid,
      identitySource: puuid
        ? option?.source === 'pending-match'
          ? 'pending-match'
          : 'user'
        : null,
      ...(option
        ? {
            displayName: option.riotId,
            displayNameSource: 'identity' as const,
            nameConfirmed: true,
          }
        : {}),
    });
  };

  const moveDraftPlacement = (
    rowId: RowId,
    physicalTeam: PhysicalTeam,
    slot: number,
  ) => {
    const occupied = Object.values(draftResolutions).find(
      (resolution) =>
        resolution.placement.physicalTeam === physicalTeam &&
        resolution.placement.slot === slot,
    );
    if (!occupied || occupied.rowId === rowId) return;
    draftResolutions = swapDraftPlacements(
      draftResolutions,
      rowId,
      occupied.rowId,
    );
    rebuildDraftProjection();
    regenExportPreview();
  };
</script>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10">
  <ScreenshotUploadSection
    {screenshots}
    on:setScreenshot={({ detail }) => setScreenshot(detail.index, detail.entry)}
    on:remove={({ detail }) => removeScreenshot(detail.index)}
    on:clearAll={clearAllScreenshots}
  />

  <ParserRunSection
    {parserRunning}
    {parserError}
    {parserJob}
    canRun={screenshots.every((shot) => Boolean(shot))}
    on:run={submitToParser}
    on:submitAnother={submitAnotherGame}
  />

  {#if parserDraft && parserJob}
    <ReviewMatchSection
      draft={parserDraft}
      resolutions={draftResolutions}
      enrichment={draftEnrichment}
      team1Side={draftTeam1Side}
      assignmentConfirmed={draftAssignmentConfirmed}
      {collectionId}
      parserJobId={parserJob.jobId}
      championOptions={champions.map((champion) => champion.displayName)}
      banResolutions={draftBanResolutions}
      reconciliationIssues={pendingReconciliationIssues}
      on:setSide={({ detail }) => setTeam1Side(detail.side)}
      on:setName={({ detail }) =>
        updateDraftResolution(detail.rowId, {
          displayName: detail.value,
          displayNameSource: 'user',
          nameConfirmed: Boolean(detail.value.trim()),
        })}
      on:confirmName={({ detail }) =>
        updateDraftResolution(detail.rowId, {
          nameConfirmed: detail.confirmed,
        })}
      on:setIdentity={({ detail }) =>
        setDraftIdentity(detail.rowId, detail.puuid)}
      on:setChampion={({ detail }) =>
        updateDraftResolution(detail.rowId, {
          champion: detail.champion,
          championSource: detail.champion ? 'user' : 'unresolved',
        })}
      on:movePlacement={({ detail }) =>
        moveDraftPlacement(detail.rowId, detail.physicalTeam, detail.slot)}
      on:confirmAssignment={({ detail }) => {
        draftAssignmentConfirmed = detail.confirmed;
        persistLightState();
      }}
      on:setBan={({ detail }) => {
        const next = [...draftBanResolutions[detail.physicalTeam]];
        next[detail.slot] = detail.champion;
        draftBanResolutions = {
          ...draftBanResolutions,
          [detail.physicalTeam]: next,
        };
        rebuildDraftProjection();
        regenExportPreview();
      }}
    />
  {/if}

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
      advancedOpen={!parserDraft ||
        parserDraft.stats_assignment.status === 'review'}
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
        const hydrated = hydrateParserState(
          parserDraft ?? parserResult,
          draftEnrichment,
        );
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
