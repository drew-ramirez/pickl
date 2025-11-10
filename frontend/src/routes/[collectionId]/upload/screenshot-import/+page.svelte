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

  // ---------------------------------------------------------------------------
  // constants / ids
  // ---------------------------------------------------------------------------
  const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;
  const TOTAL_ROWS = 10;

  import type { PageData } from './$types';

  const props = $props<{ data: PageData }>();
  const data = $derived(props.data);
  const collectionPlayers = $derived(data?.rosterPlayers ?? []);

  const collectionId = $derived($page.params.collectionId ?? '');
  const storageKey = $derived(
    collectionId ? `screenshot-import:${collectionId}` : 'screenshot-import:default'
  );

  const SLOT_COUNT = 4;
  const emptyScreens = () => Array.from({ length: SLOT_COUNT }, () => null as ScreenshotEntry | null);

  // indexedDB constants
  const DB_NAME = 'tiewhy-screenshot-import';
  const DB_VERSION = 1;
  const DB_STORE = 'screenshots';

  // ---------------------------------------------------------------------------
  // state
  // ---------------------------------------------------------------------------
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

  // keep db handle
  let db: IDBDatabase | null = null;

  // ---------------------------------------------------------------------------
  // indexedDB helpers
  // ---------------------------------------------------------------------------
  const openDB = (): Promise<IDBDatabase> => {
    if (db) return Promise.resolve(db);
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not available'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(DB_STORE)) {
          database.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = () => {
        db = req.result;
        resolve(req.result);
      };
      req.onerror = () => reject(req.error ?? new Error('indexedDB open error'));
    });
  };

  const idbPutScreenshot = async (slotKey: string, file: File) => {
    const database = await openDB();
    return new Promise<void>((resolve, reject) => {
      const tx = database.transaction(DB_STORE, 'readwrite');
      const store = tx.objectStore(DB_STORE);
      const req = store.put(file, slotKey);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('idb put failed'));
    });
  };

  const idbGetScreenshot = async (slotKey: string): Promise<File | null> => {
    const database = await openDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(DB_STORE, 'readonly');
      const store = tx.objectStore(DB_STORE);
      const req = store.get(slotKey);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error ?? new Error('idb get failed'));
    });
  };

  const idbDeleteScreenshot = async (slotKey: string) => {
    const database = await openDB();
    return new Promise<void>((resolve, reject) => {
      const tx = database.transaction(DB_STORE, 'readwrite');
      const store = tx.objectStore(DB_STORE);
      const req = store.delete(slotKey);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('idb delete failed'));
    });
  };

  const slotKey = (index: number) => `${storageKey}:slot-${index}`;

  // ---------------------------------------------------------------------------
  // persistence: light (LS) vs heavy (IDB)
  // ---------------------------------------------------------------------------
  const persistLightState = () => {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload = {
        parserResult,
        players,
        teamNames,
        teamObjectives,
        playerStatAssignments,
        config,
        screenshotsMeta: screenshots.map((shot, index) =>
          shot
            ? {
                index,
                name: shot.name,
                type: shot.file.type || 'image/png'
              }
            : null
        )
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  };

  const persistScreenshotsHeavy = async () => {
    const existing = screenshots
      .map((shot, index) => ({ shot, index }))
      .filter((x) => x.shot !== null) as Array<{ shot: ScreenshotEntry; index: number }>;
    if (!existing.length) return;
    for (const { shot, index } of existing) {
      try {
        await idbPutScreenshot(slotKey(index), shot.file);
      } catch {
        // ignore per-slot
      }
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
      if (cached.config && typeof cached.config === 'object') {
        config = { ...createDefaultConfig(), ...cached.config };
      }

      if (Array.isArray(cached.screenshotsMeta)) {
        const restored: Array<ScreenshotEntry | null> = await Promise.all(
          cached.screenshotsMeta.map(async (meta: any, idx: number) => {
            if (!meta) return null;
            try {
              const file = await idbGetScreenshot(slotKey(idx));
              if (!file) return null;
              return {
                id: uuid(),
                name: file.name,
                size: file.size,
                previewUrl: URL.createObjectURL(file),
                file
              };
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
    parserResult = null;
    exportPreview = '';
    parserError = null;
    playerStatAssignments = {};
    teamObjectives = createDefaultObjectives();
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
      parserResult = null;
      exportPreview = '';
      parserError = null;
      clearPersistedState();
      // also clear IDB slots
      void (async () => {
        for (let i = 0; i < SLOT_COUNT; i += 1) {
          try {
            await idbDeleteScreenshot(slotKey(i));
          } catch {
            // ignore
          }
        }
      })();
    } else {
      resetAfterScreenshotChange();
      persistLightState();

      if (entry) {
        // write just this slot
        void idbPutScreenshot(slotKey(index), entry.file);
      } else {
        // remove this slot
        void idbDeleteScreenshot(slotKey(index));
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
    parserResult = null;
    exportPreview = '';
    parserError = null;

    clearPersistedState();

    // wipe 4 slots from indexedDB
    try {
      for (let i = 0; i < SLOT_COUNT; i += 1) {
        await idbDeleteScreenshot(slotKey(i));
      }
    } catch {
      // ignore
    }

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
      // after success, persist light & heavy
      persistLightState();
      await persistScreenshotsHeavy();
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
    persistLightState();
  };

  const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
    players = players.map((p) => (p.id === id ? { ...p, [field]: value } : p));
    if (parserResult) regenExportPreview();
    else persistLightState();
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
    else persistLightState();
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
    pendingStatsSwap = null;
    if (parserResult) regenExportPreview();
    else persistLightState();
  };
</script>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10 px-6 py-10">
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
    collectionPlayers={collectionPlayers}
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
