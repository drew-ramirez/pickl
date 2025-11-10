<script lang="ts">
  export const ssr = false;
  export const csr = true;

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
    buildObjectiveArray,
    objectivesArrayToRecord,
    sanitizeUserText
  } from './domain';

  import type {
    PlayerRow,
    ScreenshotEntry,
    ScreenshotConfig,
    TeamSide,
    ObjectiveKey,
    TeamObjectives
  } from './types';

  import ScreenshotUploadSection from './sections/ScreenshotUploadSection.svelte';
  import ConfigScoreboardSection from './sections/ConfigScoreboardSection.svelte';
  import ParserRunSection from './sections/ParserRunSection.svelte';
  import VerifyAssignmentsSection from './sections/VerifyAssignmentsSection.svelte';

  const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;

  const TOTAL_ROWS = 10;

  const collectionId = $derived($page.params.collectionId ?? '');
  const storageKey = $derived(
    collectionId ? `screenshot-import:${collectionId}` : 'screenshot-import:default'
  );

  const SLOT_COUNT = 4;
  const emptyScreens = () => Array.from({ length: SLOT_COUNT }, () => null as ScreenshotEntry | null);
  let screenshots = $state<Array<ScreenshotEntry | null>>(emptyScreens());
  let players = $state<PlayerRow[]>(createEmptyPlayers(uuid));
  let teamNames = $state<Record<TeamSide, string>>({ ...DEFAULT_TEAM_NAMES });
  let teamObjectives = $state<Record<TeamSide, TeamObjectives>>(createDefaultObjectives());
  let config = $state<ScreenshotConfig>(createDefaultConfig());

  let pendingChampionSwap = $state<string | null>(null);
  let pendingStatsSwap = $state<string | null>(null);
  let playerStatAssignments = $state<Record<string, any>>({});

  let parserRunning = $state(false);
  let parserError = $state<string | null>(null);
  let parserResult = $state<Record<string, any> | null>(null);
  let exportPreview = $state('');
  let copyFeedback = $state('');

  // for persisting screenshots as data URLs
  type PersistedScreenshot = {
    name: string;
    type: string;
    dataUrl: string;
  };

  const fileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const dataUrlToScreenshotEntry = async (item: PersistedScreenshot): Promise<ScreenshotEntry> => {
    const res = await fetch(item.dataUrl);
    const blob = await res.blob();
    const file = new File([blob], item.name, { type: item.type });
    return {
      id: uuid(),
      name: file.name,
      size: file.size,
      previewUrl: URL.createObjectURL(file),
      file
    };
  };

  const persistState = async () => {
    if (typeof localStorage === 'undefined') return;
    try {
      const persistedScreens: Array<PersistedScreenshot | null> = await Promise.all(
        screenshots.map(async (shot) => {
          if (!shot) return null;
          const dataUrl = await fileToDataUrl(shot.file);
          return {
            name: shot.name,
            type: shot.file.type || 'image/png',
            dataUrl
          };
        })
      );

      const payload = {
        parserResult,
        players,
        teamNames,
        teamObjectives,
        playerStatAssignments,
        screenshots: persistedScreens
      };
      // storageKey is $derived now, so this always uses current collectionId
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  };

  const restorePersistedState = async () => {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const cached = JSON.parse(raw);

      if (cached?.parserResult) {
        parserResult = cached.parserResult;
      }
      if (Array.isArray(cached.players) && cached.players.length === TOTAL_ROWS) {
        players = cached.players;
      }
      if (cached.teamNames && typeof cached.teamNames === 'object') {
        teamNames = { ...DEFAULT_TEAM_NAMES, ...cached.teamNames };
      }
      if (cached.teamObjectives && typeof cached.teamObjectives === 'object') {
        teamObjectives = { ...teamObjectives, ...cached.teamObjectives };
      }
      if (cached.playerStatAssignments && typeof cached.playerStatAssignments === 'object') {
        playerStatAssignments = cached.playerStatAssignments;
      }

      if (Array.isArray(cached.screenshots)) {
        const restored: Array<ScreenshotEntry | null> = await Promise.all(
          cached.screenshots.map(async (item: PersistedScreenshot | null) => {
            if (!item) return null;
            try {
              return await dataUrlToScreenshotEntry(item);
            } catch {
              return null;
            }
          })
        );
        screenshots = restored;
      }

      if (parserResult) {
        regenExportPreview();
      }
    } catch {
      clearPersistedState();
    }
  };

  onMount(() => {
    void restorePersistedState();
  });

  const clearPersistedState = () => {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  const updateConfigBan = (side: TeamSide, index: number, value: string) => {
    const next = side === 'blue' ? [...config.blue_bans] : [...config.red_bans];
    next[index] = value;
    config =
      side === 'blue'
        ? { ...config, blue_bans: next }
        : { ...config, red_bans: next };
  };

  const setTeam1Side = (side: 'Blue Side' | 'Red Side') => {
    config = { ...config, team1_side: side };
  };

  const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
    players = players.map((p) => (p.id === id ? { ...p, [field]: value } : p));
    if (parserResult) regenExportPreview();
  };

  const resetAfterScreenshotChange = () => {
    parserResult = null;
    exportPreview = '';
    parserError = null;
    playerStatAssignments = {};
    teamObjectives = createDefaultObjectives();
    clearPersistedState();
  };

  const setScreenshot = (index: number, entry: ScreenshotEntry | null) => {
    const next = [...screenshots];
    const prev = next[index];
    if (prev) URL.revokeObjectURL(prev.previewUrl);
    next[index] = entry;
    screenshots = next;

    if (!entry && next.every((shot) => !shot)) {
      players = createEmptyPlayers(uuid);
      teamNames = { ...DEFAULT_TEAM_NAMES };
      teamObjectives = createDefaultObjectives();
      playerStatAssignments = {};
      parserResult = null;
      exportPreview = '';
      parserError = null;
      clearPersistedState();
    } else {
      resetAfterScreenshotChange();
      void persistState();
    }
  };

  const removeScreenshot = (index: number) => {
    setScreenshot(index, null);
  };

  const buildParserConfig = () => ({
    team1_side: config.team1_side,
    blue_bans: config.blue_bans,
    red_bans: config.red_bans,
    roster: players.map((p) => ({
      team: p.team === 'blue' ? 'Blue Side' : 'Red Side',
      summoner: p.summoner,
      champion: p.champion
    }))
  });

  const submitToParser = async () => {
    parserError = null;
    copyFeedback = '';

    const filledShots = screenshots.filter((shot): shot is ScreenshotEntry => Boolean(shot));
    if (filledShots.length !== SLOT_COUNT) {
      parserError = 'Upload all four screenshots before running the parser.';
      return;
    }

    const cfg = buildParserConfig();
    if (cfg.roster.filter((r) => r.champion && r.summoner).length !== TOTAL_ROWS) {
      parserError = 'Fill champion and summoner for all 10 players before running the parser.';
      return;
    }

    const formData = new FormData();
    formData.append('config', JSON.stringify(cfg));
    filledShots.forEach((shot) => formData.append('images[]', shot.file, shot.name));

    parserRunning = true;
    parserResult = null;
    exportPreview = '';

    try {
      const runPath = collectionId ? `/${collectionId}/upload/screenshot-import/run` : '/upload/screenshot-import/run';
      const res = await fetch(runPath, { method: 'POST', body: formData });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error ?? 'Parser run failed');
      populateFromParser(payload);
      await persistState();
    } catch (err) {
      parserError = err instanceof Error ? err.message : 'Unknown error';
    } finally {
      parserRunning = false;
    }
  };

  const hydrateFromParser = (payload: Record<string, any>) => {
    const template = createEmptyPlayers(uuid);
    const names = { ...DEFAULT_TEAM_NAMES };
    const teams = Array.isArray(payload?.teams) ? payload.teams : [];
    const statAssignments: Record<string, any> = {};
    const objectivesDraft = createDefaultObjectives();

    teams.slice(0, TEAM_ORDER.length).forEach((team, index) => {
      const side = TEAM_ORDER[index];
      if (team?.name) names[side] = team.name;
      objectivesDraft[side] = objectivesArrayToRecord(team?.objectives_from_scoreboard_order);
      const roster = Array.isArray(team?.players) ? team.players.slice(0, 5) : [];
      roster.forEach((entry: any, slotIndex: number) => {
        const abs = side === 'blue' ? slotIndex : 5 + slotIndex;
        const row = {
          id: uuid(),
          team: side,
          slot: slotIndex + 1,
          champion: entry?.champion ?? '',
          summoner: entry?.summoner ?? '',
          kda: entry?.combat?.kda ?? '',
          cs: entry?.income_and_minions?.minions_killed?.toString?.() ?? '',
          gold: entry?.income_and_minions?.gold_earned?.toString?.() ?? '',
          damage: entry?.damage_dealt?.total_to_champions?.toString?.() ?? ''
        };
        template[abs] = row;
        statAssignments[row.id] = clonePayload(entry ?? {});
      });
    });
    return { players: template, teamNames: names, assignments: statAssignments, objectives: objectivesDraft };
  };

  const applyHydratedState = (hydrated: {
    players: PlayerRow[];
    teamNames: Record<TeamSide, string>;
    assignments: Record<string, any>;
    objectives: Record<TeamSide, TeamObjectives>;
  }) => {
    players = hydrated.players;
    teamNames = hydrated.teamNames;
    pendingChampionSwap = null;
    pendingStatsSwap = null;
    playerStatAssignments = hydrated.assignments;
    teamObjectives = hydrated.objectives;
  };

  const populateFromParser = (payload: Record<string, any>) => {
    parserResult = payload;
    const hydrated = hydrateFromParser(payload);
    applyHydratedState(hydrated);
    regenExportPreview();
  };

  const regenExportPreview = () => {
    if (!parserResult) {
      exportPreview = '';
      clearPersistedState();
      return;
    }

    const clone = clonePayload(parserResult);
    const playersByTeam = new Map<string, PlayerRow[]>();
    players.forEach((p) => {
      const label = teamNames[p.team];
      if (!playersByTeam.has(label)) playersByTeam.set(label, []);
      playersByTeam.get(label)!.push(p);
    });

    if (Array.isArray(clone.teams)) {
      clone.teams = clone.teams.map((team: any, idx: number) => {
        const overrides = playersByTeam.get(team?.name ?? '');
        if (!overrides) return team;
        const sorted = [...overrides].sort((a, b) => a.slot - b.slot);
        const updatedPlayers = (team.players ?? []).map((entry: any, i: number) => {
          const override = sorted[i];
          if (!override) return entry;
          const assigned = playerStatAssignments[override.id] ?? entry;
          const base = clonePayload(assigned ?? {});
          return {
            ...base,
            team: team?.name ?? base.team,
            summoner: override.summoner,
            champion: override.champion,
            combat: {
              ...(base.combat ?? {}),
              kda: override.kda || base.combat?.kda
            },
            income_and_minions: {
              ...(base.income_and_minions ?? {}),
              gold_earned: numericFromString(override.gold, base.income_and_minions?.gold_earned),
              minions_killed: numericFromString(override.cs, base.income_and_minions?.minions_killed)
            },
            damage_dealt: {
              ...(base.damage_dealt ?? {}),
              total_to_champions: numericFromString(override.damage, base.damage_dealt?.total_to_champions)
            }
          };
        });
        const sideKey = TEAM_ORDER[idx];
        const objectiveInput = sideKey ? teamObjectives[sideKey] : undefined;
        const objectivesArray = objectiveInput
          ? buildObjectiveArray(objectiveInput, team.objectives_from_scoreboard_order)
          : team.objectives_from_scoreboard_order;
        return { ...team, players: updatedPlayers, objectives_from_scoreboard_order: objectivesArray };
      });
    }

    exportPreview = JSON.stringify(clone, null, 2);
    void persistState();
  };

  const updateObjective = (side: TeamSide, key: ObjectiveKey, value: string) => {
    const sanitized = sanitizeUserText(value);
    teamObjectives = {
      ...teamObjectives,
      [side]: {
        ...teamObjectives[side],
        [key]: sanitized
      }
    };
    if (parserResult) regenExportPreview();
  };

  const copyExport = async () => {
    if (!exportPreview || typeof navigator === 'undefined') return;
    await navigator.clipboard.writeText(exportPreview);
    copyFeedback = 'Copied!';
    setTimeout(() => (copyFeedback = ''), 1600);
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
    const firstIndex = players.findIndex((p) => p.id === pendingChampionSwap);
    const secondIndex = players.findIndex((p) => p.id === id);
    if (firstIndex === -1 || secondIndex === -1) {
      pendingChampionSwap = null;
      return;
    }
    const nextPlayers = [...players];
    const first = nextPlayers[firstIndex];
    const second = nextPlayers[secondIndex];
    nextPlayers[firstIndex] = { ...first, champion: second.champion, summoner: second.summoner };
    nextPlayers[secondIndex] = { ...second, champion: first.champion, summoner: first.summoner };
    players = nextPlayers;
    const nextAssignments = { ...playerStatAssignments };
    const firstBlock = nextAssignments[first.id];
    const secondBlock = nextAssignments[second.id];
    nextAssignments[first.id] = secondBlock;
    nextAssignments[second.id] = firstBlock;
    playerStatAssignments = nextAssignments;
    pendingChampionSwap = null;
    if (parserResult) regenExportPreview();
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
    const first = players.find((p) => p.id === pendingStatsSwap);
    const second = players.find((p) => p.id === id);
    if (!first || !second) {
      pendingStatsSwap = null;
      return;
    }
    players = players.map((p) => {
      if (p.id === first.id)
        return { ...p, kda: second.kda, cs: second.cs, gold: second.gold, damage: second.damage };
      if (p.id === second.id)
        return { ...p, kda: first.kda, cs: first.cs, gold: first.gold, damage: first.damage };
      return p;
    });
    const nextAssignments = { ...playerStatAssignments };
    const firstBlock = nextAssignments[first.id];
    const secondBlock = nextAssignments[second.id];
    nextAssignments[first.id] = secondBlock;
    nextAssignments[second.id] = firstBlock;
    playerStatAssignments = nextAssignments;
    pendingStatsSwap = null;
    if (parserResult) regenExportPreview();
  };
</script>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10 px-6 py-10">
  <ScreenshotUploadSection
    {screenshots}
    on:setScreenshot={({ detail }) => setScreenshot(detail.index, detail.entry)}
    on:remove={({ detail }) => removeScreenshot(detail.index)}
  />

  <ConfigScoreboardSection
    {players}
    {config}
    {teamNames}
    teamOrder={TEAM_ORDER}
    {champions}
    objectives={teamObjectives}
    on:updatePlayer={({ detail }) => updatePlayer(detail.id, detail.field, detail.value)}
    on:updateBan={({ detail }) => updateConfigBan(detail.side, detail.index, detail.value)}
    on:setTeam1Side={({ detail }) => setTeam1Side(detail.side)}
    {pendingChampionSwap}
    {pendingStatsSwap}
    on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
    on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
    on:updateObjective={({ detail }) => updateObjective(detail.side, detail.key, detail.value)}
  />

  <ParserRunSection
    {parserRunning}
    {parserError}
    on:run={submitToParser}
  />

  {#if parserResult}
    <VerifyAssignmentsSection
      {players}
      {teamNames}
      teamOrder={TEAM_ORDER}
      {exportPreview}
      {copyFeedback}
      {pendingChampionSwap}
      {pendingStatsSwap}
      on:updatePlayer={({ detail }) => updatePlayer(detail.id, detail.field, detail.value)}
      on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
      on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
      on:copy={copyExport}
      on:clear={() => {
        if (!parserResult) return;
        const hydrated = hydrateFromParser(parserResult);
        applyHydratedState(hydrated);
        regenExportPreview();
      }}
    />
  {/if}
</div>
