<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { get } from 'svelte/store';
  import InhouseDraftBoard from './_components/InhouseDraftBoard.svelte';
  import InhouseMatchModal from './_components/InhouseMatchModal.svelte';
  import SaveDraftTournamentModal from './_components/SaveDraftTournamentModal.svelte';
  import TournamentDraftBoard from './_components/TournamentDraftBoard.svelte';
  import { createShareController } from '$lib/controllers/share-controller';
  import type { Player, Role } from '$lib/types/player';
  import { coreRoles } from '$lib/utils/teams';
  import {
    balanceInhouseTeams,
    lobbyIdentityKey,
    rankBucketOptions,
    sanitizeLobbyText,
    type DraftMode,
    type InhouseParticipantCount,
    type RankBucket as InhouseRankBucket,
  } from '$lib/utils/inhouse-draft';
  import {
    assignedCount,
    buildTournamentTeamsPayload,
    draftPlayerDisplayName,
    normalizeStageId,
    sanitizeName,
    type RankFilter,
  } from '$lib/utils/draft-page';
  import {
    buildInhouseBalanceSummaryForTeams,
    buildInhouseMatchSummary,
    swapInhousePlayersInTeams,
    type InhouseSwapTarget,
  } from '$lib/utils/inhouse-match';

  export let data: {
    collection: { collectionId: string; name: string };
    tournaments: Array<{
      tournamentId: string;
      name: string;
      stages: Array<{ stageId: string; name: string; format?: string }>;
      teams?: Array<{
        id: string;
        name: string;
        players: Array<{
          role: string;
          riotId: string | null;
          twitchUsername: string | null;
          puuid?: string | null;
          profileIconId?: number | null;
          summonerName?: string | null;
          tagLine?: string | null;
        }>;
      }>;
    }>;
    importedPlayers?: Player[];
    initialDraftMode?: DraftMode;
    viewer?: { isCollectionAdmin?: boolean };
  };

  const collectionId = data.collection.collectionId;
  const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

  const share = createShareController({
    collectionId,
    isAdmin: isCollectionAdmin,
    importedPlayers: data.importedPlayers ?? [],
    initialDraftMode: data.initialDraftMode ?? 'inhouse',
  });

  const {
    teams,
    settings,
    draftMode,
    lobby,
    balanceSummary,
    mode,
    assignedIds,

    // team actions
    assignToSlot,
    resetTeams,
    addTeam,
    removeTeam,
    renameTeam,

    // controller filters (rank handled locally below)
    setSearchTerm,
    setDraftMode,
    importLobbyText,
    toggleLobbyPlayerRole,
    setLobbyPlayerRank,
    setLobbyPlayerNameAt,
    setLobbyParticipantCount,
    removeLobbyPlayer,
    clearLobbyPlayers,
    resetLobbyPlayerRoles,
    resetLobbyPlayerLevels,
    setRankPoint,
    setOpggRegion,
    applyDraftSnapshot,
    broadcastDraftBoard,

    start,
  } = share;
  const playerPool = share.playerPool;

  const visibleRankBucketOptions = rankBucketOptions.filter(
    (option) => option.value !== 'Unranked',
  );

  onMount(() => {
    start();
    if (get(draftMode) !== requestedDraftMode) {
      setDraftMode(requestedDraftMode);
    }
    connectToDraftStream();
    return () => {
      eventSource?.close();
      if (inhouseCopyTimer) clearTimeout(inhouseCopyTimer);
    };
  });

  const stageFormatOptions = [
    { value: 'single-elim', label: 'Single Elimination' },
    { value: 'double-elim', label: 'Double Elimination' },
    { value: 'round-robin', label: 'Round Robin' },
    { value: 'swiss', label: 'Swiss' },
  ] as const;

  let showSaveDraftModal = false;
  let tournamentName = '';
  let stageName = 'Main Stage';
  let stageFormat: (typeof stageFormatOptions)[number]['value'] =
    stageFormatOptions[0].value;
  let savingTournament = false;
  let saveError: string | null = null;
  let saveSuccess = false;
  let createdTournamentId: string | null = null;
  let lobbyImportText = '';
  let showLobbyImport = false;
  let showInhouseMatchModal = false;
  let inhouseCopyStatus = '';
  let inhouseCopyTimer: ReturnType<typeof setTimeout> | null = null;
  let localDraftModeOverride: DraftMode | null = null;
  let requestedDraftMode: DraftMode = data.initialDraftMode ?? 'inhouse';
  let inhouseBalanceVariation = 0;

  $: allTeamsFilled =
    isCollectionAdmin &&
    $draftMode === 'tournament' &&
    $teams.length > 0 &&
    $teams.every((team) =>
      coreRoles.every((role) => Boolean(team.slots[role])),
    );

  $: requestedDraftMode =
    $page.url.searchParams.get('mode') === 'tournament'
      ? 'tournament'
      : 'inhouse';
  $: draftedTeamCount = $teams.length;
  $: canEditDraft = isCollectionAdmin && $mode === 'admin';
  $: activeDraftMode = canEditDraft
    ? $draftMode
    : (localDraftModeOverride ?? $draftMode);
  $: canEditInhouse = activeDraftMode === 'inhouse';
  $: if (canEditDraft && localDraftModeOverride) {
    localDraftModeOverride = null;
  }
  $: if (canEditDraft && $draftMode !== requestedDraftMode) {
    setDraftMode(requestedDraftMode);
    void broadcastDraftBoard();
  }
  $: if (!canEditDraft && localDraftModeOverride !== requestedDraftMode) {
    localDraftModeOverride = requestedDraftMode;
  }
  $: canManageTournamentTeams = canEditDraft && $draftMode === 'tournament';
  $: lobbyUniqueCount = new Set(
    $lobby.players.map((player) => lobbyIdentityKey(player.riotId)),
  ).size;
  $: canAutoBalanceInhouse =
    activeDraftMode === 'inhouse' &&
    $lobby.players.length === $lobby.participantCount &&
    lobbyUniqueCount === $lobby.participantCount &&
    $lobby.players.every(
      (player) =>
        player.rankBucket !== 'Unranked' && Number.isFinite(player.draftPoints),
    );
  $: inhouseTeamsForDisplay = $teams.length >= 2 ? $teams.slice(0, 2) : $teams;
  $: inhouseBalancedReady =
    activeDraftMode === 'inhouse' &&
    inhouseTeamsForDisplay.length === 2 &&
    inhouseTeamsForDisplay.every(
      (team) => assignedCount(team) === $lobby.participantCount / 2,
    );
  $: if (showInhouseMatchModal && !inhouseBalancedReady) {
    showInhouseMatchModal = false;
  }

  function resetModalState() {
    saveError = null;
    saveSuccess = false;
    savingTournament = false;
    createdTournamentId = null;
  }

  function openSaveDraftModal() {
    if (!allTeamsFilled) return;
    resetModalState();
    showSaveDraftModal = true;
    if (!tournamentName) {
      tournamentName = sanitizeName(
        `${data.collection.name} Draft ${new Date().getFullYear()}`,
      );
    }
  }

  function closeSaveDraftModal() {
    showSaveDraftModal = false;
  }

  async function saveDraftAsTournament() {
    if (!allTeamsFilled || savingTournament) return;
    saveError = null;
    saveSuccess = false;
    savingTournament = true;

    const sanitizedTournamentName =
      sanitizeName(tournamentName) || 'Drafted Tournament';
    const sanitizedStageName = sanitizeName(stageName) || 'Main Stage';
    const stageId = normalizeStageId(sanitizedStageName);

    const payload = {
      name: sanitizedTournamentName,
      stages: [
        {
          name: sanitizedStageName,
          stageId,
          format: stageFormat,
          order: 1,
        },
      ],
      teams: buildTournamentTeamsPayload(get(teams)),
    };

    try {
      const response = await fetch(
        `/api/collections/${collectionId}/tournaments`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result?.error ?? 'Failed to save tournament.');
      }

      const result = (await response.json()) as {
        data?: { tournamentId?: string | null; name: string };
      };

      saveSuccess = true;
      createdTournamentId = result?.data?.tournamentId ?? null;
    } catch (error) {
      console.error('[draft-board] Failed to create tournament', error);
      saveError =
        error instanceof Error ? error.message : 'Failed to save tournament.';
    } finally {
      savingTournament = false;
    }
  }

  let roleSelected: Role[] = [];
  let rankSelected: RankFilter[] = [];

  $: tournamentAvailablePlayers = playerPool
    .filter((player) => !$assignedIds.has(lobbyIdentityKey(player.riotId)))
    .filter((player) =>
      [draftPlayerDisplayName(player), player.riotId]
        .join(' ')
        .toLowerCase()
        .includes($settings.searchTerm.toLowerCase()),
    );

  function setTournamentRoleFilters(roles: Role[]) {
    roleSelected = roles;
  }

  function setTournamentRankFilters(ranks: RankFilter[]) {
    rankSelected = ranks;
  }

  function setTournamentStageFormat(value: string) {
    stageFormat = stageFormatOptions.some((option) => option.value === value)
      ? (value as typeof stageFormat)
      : stageFormatOptions[0].value;
  }

  function dragStart(
    player: Player &
      Partial<{
        lobbyId: string;
        displayName: string;
        source: string;
        rankBucket: string;
        draftPoints: number;
        matchedRiotId: string | null;
      }>,
    e: DragEvent,
  ) {
    const dt = e.dataTransfer;
    if (!dt) return;
    dt.setData(
      'application/x-player',
      JSON.stringify({
        timestamp: player.timestamp ?? '',
        riotId: player.riotId,
        twitchUsername: player.twitchUsername,
        peakRank: player.peakRank,
        lastRank: player.lastRank,
        primaryRole: player.primaryRole,
        secondaryRole: player.secondaryRole,
        roles: player.roles ?? [],
        playerType: player.playerType ?? 'Primary Player',
        availableDuringSchedule: player.availableDuringSchedule ?? true,
        // include wantsCaptain so the drop target can read it if needed
        wantsCaptain: player.wantsCaptain,
        lobbyId: player.lobbyId,
        displayName: player.displayName,
        source: player.source,
        rankBucket: player.rankBucket,
        draftPoints: player.draftPoints,
        matchedRiotId: player.matchedRiotId,
        puuid: player.puuid ?? null,
        profileIconId: player.profileIconId ?? null,
        summonerName: player.summonerName ?? null,
        tagLine: player.tagLine ?? null,
        platformId: player.platformId ?? null,
        accountRegion: player.accountRegion ?? null,
      }),
    );
    dt.setData('text/plain', player.riotId);
  }

  function setInhousePlayerRole(lobbyId: string, role: Role) {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    toggleLobbyPlayerRole(lobbyId, role);
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function setInhousePlayerRank(
    lobbyId: string,
    rankBucket: InhouseRankBucket,
  ) {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    setLobbyPlayerRank(lobbyId, rankBucket);
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function updateInhouseRankPoint(
    rankBucket: InhouseRankBucket,
    points: number,
  ) {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    setRankPoint(rankBucket, points);
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function updateInhouseParticipantCount(count: InhouseParticipantCount) {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    setLobbyParticipantCount(count);
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function updateInhouseRegion(region: string) {
    if (!canEditInhouse) return;
    setOpggRegion(region);
    if (canEditDraft) void broadcastDraftBoard();
  }

  function resetInhousePositions() {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    resetLobbyPlayerRoles();
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function resetInhouseLevels() {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    resetLobbyPlayerLevels();
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function removeInhousePlayer(lobbyId: string) {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    removeLobbyPlayer(lobbyId);
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function updateInhousePlayerName(index: number, value: string) {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    const trimmed = sanitizeLobbyText(value);
    setLobbyPlayerNameAt(index, trimmed);
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function applyLocalInhouseBalance(variation: number) {
    const result = balanceInhouseTeams($lobby.players, {
      participantCount: $lobby.participantCount,
      variation,
    });
    balanceSummary.set(result);
    if (result.ok) {
      teams.set(result.teams);
      inhouseBalanceVariation = result.variationIndex ?? variation;
    }
    return result;
  }

  function swapInhousePlayers(
    source: InhouseSwapTarget,
    target: InhouseSwapTarget,
  ) {
    if (!inhouseBalancedReady) return;
    if (source.teamIndex === target.teamIndex && source.role === target.role)
      return;

    teams.update((current) =>
      swapInhousePlayersInTeams(current, source, target),
    );

    const nextTeams = get(teams).slice(0, 2);
    if (nextTeams.length === 2) {
      balanceSummary.set(
        buildInhouseBalanceSummaryForTeams(
          nextTeams,
          get(balanceSummary)?.variationIndex ?? inhouseBalanceVariation,
          get(balanceSummary)?.variationCount ?? 1,
        ),
      );
    }

    if (canEditDraft) void broadcastDraftBoard();
  }

  function copyTextFallback(text: string) {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  }

  async function copyInhouseMatchSummary() {
    const text = buildInhouseMatchSummary(inhouseTeamsForDisplay);
    if (!text) return;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (!copyTextFallback(text)) {
        throw new Error('Clipboard unavailable');
      }
      inhouseCopyStatus = 'Copied';
    } catch (error) {
      console.error('[draft-board] Failed to copy inhouse match', error);
      inhouseCopyStatus = 'Copy failed';
    }

    if (inhouseCopyTimer) clearTimeout(inhouseCopyTimer);
    inhouseCopyTimer = setTimeout(() => {
      inhouseCopyStatus = '';
    }, 1800);
  }

  function importLobbyPlayers() {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    importLobbyText(lobbyImportText);
    if (canEditDraft) void broadcastDraftBoard();
  }

  function clearInhouseLobby() {
    if (!canEditInhouse) return;
    inhouseBalanceVariation = 0;
    clearLobbyPlayers();
    lobbyImportText = '';
    showInhouseMatchModal = false;
    if (canEditDraft) void broadcastDraftBoard();
  }

  function addDraftTeam() {
    if (!canManageTournamentTeams) return;
    addTeam();
    void broadcastDraftBoard();
  }

  function removeDraftTeam(index: number) {
    if (!canManageTournamentTeams || $teams.length <= 1) return;
    removeTeam(index);
    void broadcastDraftBoard();
  }

  function renameDraftTeam(index: number, value: string) {
    if (!canManageTournamentTeams) return;
    const fallback = `Team ${index + 1}`;
    renameTeam(index, sanitizeName(value) || fallback);
    void broadcastDraftBoard();
  }

  function removeLastDraftTeam() {
    removeDraftTeam(Math.max(0, $teams.length - 1));
  }

  function resetDraftBoard() {
    if (activeDraftMode === 'inhouse') {
      if (!canEditInhouse) return;
      resetTeams();
      showInhouseMatchModal = false;
      return;
    }
    if (!canEditDraft) return;
    resetTeams();
    showInhouseMatchModal = false;
    void broadcastDraftBoard();
  }

  function autoBalanceDraftBoard() {
    if (activeDraftMode === 'inhouse') {
      if (!canAutoBalanceInhouse) return;
      const variation = showInhouseMatchModal
        ? inhouseBalanceVariation + 1
        : inhouseBalanceVariation;

      if (canEditDraft) {
        const result = balanceInhouseTeams($lobby.players, {
          participantCount: $lobby.participantCount,
          variation,
        });
        balanceSummary.set(result);
        if (result.ok) {
          teams.set(result.teams);
          inhouseBalanceVariation = result.variationIndex ?? variation;
        }
        showInhouseMatchModal = Boolean(get(balanceSummary)?.ok);
        void broadcastDraftBoard();
        return;
      }

      const result = applyLocalInhouseBalance(variation);
      showInhouseMatchModal = result.ok;
      return;
    }
  }

  let eventSource: EventSource | null = null;

  function connectToDraftStream() {
    const url = `/api/collections/${collectionId}/draft/stream`;
    const es = new EventSource(url);
    eventSource = es;

    es.onmessage = (event) => {
      if (!event.data) return;
      try {
        const msg = JSON.parse(event.data);
        if (msg?.type === 'draft-updated') {
          applyDraftSnapshot(msg);
        }
      } catch (err) {
        console.error('[draft-board] failed to parse event', err);
      }
    };

    es.onerror = (err) => {
      console.warn('[draft-board] stream error, will retry', err);
      es.close();
      // optional: basic retry
      setTimeout(connectToDraftStream, 3000);
    };
  }
</script>

<section
  class="draft-page-shell"
  class:inhouse-shell={activeDraftMode === 'inhouse'}
>
  {#if activeDraftMode === 'tournament'}
    <TournamentDraftBoard
      teams={$teams}
      players={tournamentAvailablePlayers}
      {playerPool}
      settings={$settings}
      canEdit={canEditDraft}
      canSaveTournament={allTeamsFilled}
      selectedRoles={roleSelected}
      selectedRanks={rankSelected}
      onAddTeam={addDraftTeam}
      onRemoveLastTeam={removeLastDraftTeam}
      onRemoveTeam={removeDraftTeam}
      onRenameTeam={renameDraftTeam}
      onReset={resetDraftBoard}
      onSave={openSaveDraftModal}
      onAssign={(teamIndex, role, player) => {
        assignToSlot(teamIndex, role, player);
        void broadcastDraftBoard();
      }}
      onSearchChange={setSearchTerm}
      onRoleChange={setTournamentRoleFilters}
      onRankChange={setTournamentRankFilters}
      onDragStart={dragStart}
    />
  {:else}
    <InhouseDraftBoard
      lobby={$lobby}
      canEdit={canEditInhouse}
      showImport={showLobbyImport}
      importText={lobbyImportText}
      rankOptions={visibleRankBucketOptions}
      canFindMatch={canAutoBalanceInhouse}
      findTitle={canAutoBalanceInhouse
        ? 'Make teams'
        : `Load ${$lobby.participantCount} unique players and choose a visible rank for each player`}
      onClearAll={clearInhouseLobby}
      onResetPositions={resetInhousePositions}
      onResetLevels={resetInhouseLevels}
      onRegionChange={updateInhouseRegion}
      onParticipantCountChange={updateInhouseParticipantCount}
      onToggleImport={() => {
        showLobbyImport = !showLobbyImport;
      }}
      onImportTextChange={(value) => {
        lobbyImportText = value;
      }}
      onImportSubmit={importLobbyPlayers}
      onRankPointChange={updateInhouseRankPoint}
      onNameCommit={updateInhousePlayerName}
      onRemovePlayer={removeInhousePlayer}
      onRoleChange={setInhousePlayerRole}
      onRankChange={setInhousePlayerRank}
      onFindMatch={autoBalanceDraftBoard}
    />
  {/if}
</section>

{#if showInhouseMatchModal && inhouseBalancedReady}
  <InhouseMatchModal
    teams={inhouseTeamsForDisplay}
    opggRegion={$lobby.opggRegion}
    copyStatus={inhouseCopyStatus}
    onClose={() => {
      showInhouseMatchModal = false;
    }}
    onCopy={copyInhouseMatchSummary}
    onRebalance={autoBalanceDraftBoard}
    onSwap={swapInhousePlayers}
  />
{/if}

<SaveDraftTournamentModal
  open={showSaveDraftModal}
  {draftedTeamCount}
  {collectionId}
  {tournamentName}
  {stageName}
  {stageFormat}
  {stageFormatOptions}
  saving={savingTournament}
  success={saveSuccess}
  error={saveError}
  {createdTournamentId}
  onClose={closeSaveDraftModal}
  onSubmit={saveDraftAsTournament}
  onTournamentNameChange={(value) => {
    tournamentName = value;
  }}
  onStageNameChange={(value) => {
    stageName = value;
  }}
  onStageFormatChange={setTournamentStageFormat}
/>

<style>
  .draft-page-shell {
    display: grid;
    gap: 1.25rem;
    margin-inline: auto;
    width: 100%;
    max-width: 1480px;
    color: var(--text-default);
  }

  .draft-page-shell.inhouse-shell {
    max-width: 1480px;
  }
</style>
