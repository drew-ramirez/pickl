<script lang="ts">
  export const ssr = false;
  export const csr = true;

  import { onMount, onDestroy } from 'svelte';
  import { champions } from '$lib/data/champions';
  import {
    createDefaultConfig,
    createEmptyPlayers,
    TEAM_ORDER,
    DEFAULT_TEAM_NAMES,
    clonePayload,
    numericFromString,
  } from '../screenshot-import/domain';
  
  import type {
    PlayerRow,
    ScreenshotEntry,
    ScreenshotConfig,
    TeamSide
  } from '../screenshot-import/types';

  import ScreenshotUploadSection from './sections/ScreenshotUploadSection.svelte';
  import ConfigScoreboardSection from './sections/ConfigScoreboardSection.svelte';
  import ParserRunSection from './sections/ParserRunSection.svelte';
  import VerifyAssignmentsSection from './sections/VerifyAssignmentsSection.svelte';

  const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;	

  const TOTAL_ROWS = 10;

  let screenshots = $state<ScreenshotEntry[]>([]);
  let players = $state<PlayerRow[]>(createEmptyPlayers(uuid));
  let teamNames = $state<Record<TeamSide, string>>({ ...DEFAULT_TEAM_NAMES });
  let config = $state<ScreenshotConfig>(createDefaultConfig());

  let pendingChampionSwap = $state<string | null>(null);
  let pendingStatsSwap = $state<string | null>(null);

  let parserRunning = $state(false);
  let parserError = $state<string | null>(null);
  let parserResult = $state<Record<string, any> | null>(null);
  let exportPreview = $state('');
  let copyFeedback = $state('');

  // shared handlers ----------------------------------------------------
  const updateConfigBan = (side: TeamSide, index: number, value: string) => {
    const next = side === 'blue' ? [...config.blue_bans] : [...config.red_bans];
    next[index] = value;
    config = side === 'blue'
      ? { ...config, blue_bans: next }
      : { ...config, red_bans: next };
  };

  const setTeam1Side = (side: 'Blue Side' | 'Red Side') => {
    config = { ...config, team1_side: side };
  };

  const teamRoster = (side: TeamSide) => players.filter((p) => p.team === side);

  const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
    players = players.map((p) => (p.id === id ? { ...p, [field]: value } : p));
    if (parserResult) regenExportPreview();
  };

  const removeScreenshot = (index: number) => {
    const shot = screenshots[index];
    if (shot) URL.revokeObjectURL(shot.previewUrl);
    screenshots = screenshots.filter((_, i) => i !== index);
    if (!screenshots.length) {
      parserResult = null;
      exportPreview = '';
      players = createEmptyPlayers(uuid);
      teamNames = { ...DEFAULT_TEAM_NAMES };
    }
  };

  const ingestScreens = (entries: ScreenshotEntry[]) => {
    // cleanup old
    screenshots.forEach((shot) => URL.revokeObjectURL(shot.previewUrl));
    screenshots = entries;
    parserResult = null;
    exportPreview = '';
    parserError = null;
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

    if (!screenshots.length) {
      parserError = 'Upload the four screenshots before running the parser.';
      return;
    }

    const cfg = buildParserConfig();
    if (cfg.roster.filter((r) => r.champion && r.summoner).length !== TOTAL_ROWS) {
      parserError = 'Fill champion and summoner for all 10 players before running the parser.';
      return;
    }

    const formData = new FormData();
    formData.append('config', JSON.stringify(cfg));
    screenshots.forEach((shot) => formData.append('images[]', shot.file, shot.name));

    parserRunning = true;
    parserResult = null;
    exportPreview = '';

    try {
      const res = await fetch('/dev/screenshot-import/run', { method: 'POST', body: formData });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error ?? 'Parser run failed');
      populateFromParser(payload);
    } catch (err) {
      parserError = err instanceof Error ? err.message : 'Unknown error';
    } finally {
      parserRunning = false;
    }
  };

  const populateFromParser = (payload: Record<string, any>) => {
    parserResult = payload;
    // rehydrate players from payload (same as before)
    const template = createEmptyPlayers(uuid);
    const names = { ...DEFAULT_TEAM_NAMES };
    const teams = Array.isArray(payload?.teams) ? payload.teams : [];

    teams.slice(0, TEAM_ORDER.length).forEach((team, index) => {
      const side = TEAM_ORDER[index];
      if (team?.name) names[side] = team.name;
      const roster = Array.isArray(team?.players) ? team.players.slice(0, 5) : [];
      roster.forEach((entry: any, slotIndex: number) => {
        const abs = side === 'blue' ? slotIndex : 5 + slotIndex;
        template[abs] = {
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
      });
    });

    players = template;
    teamNames = names;
    pendingChampionSwap = null;
    pendingStatsSwap = null;
    regenExportPreview();
  };

  const regenExportPreview = () => {
    if (!parserResult) {
      exportPreview = '';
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
      clone.teams = clone.teams.map((team: any) => {
        const overrides = playersByTeam.get(team?.name ?? '');
        if (!overrides) return team;
        const sorted = [...overrides].sort((a, b) => a.slot - b.slot);
        const updatedPlayers = (team.players ?? []).map((entry: any, i: number) => {
          const override = sorted[i];
          if (!override) return entry;
          return {
            ...entry,
            summoner: override.summoner,
            champion: override.champion,
            combat: { ...entry.combat, kda: override.kda || entry.combat?.kda },
            income_and_minions: {
              ...entry.income_and_minions,
              gold_earned: numericFromString(override.gold, entry.income_and_minions?.gold_earned),
              minions_killed: numericFromString(override.cs, entry.income_and_minions?.minions_killed)
            },
            damage_dealt: {
              ...entry.damage_dealt,
              total_to_champions: numericFromString(override.damage, entry.damage_dealt?.total_to_champions)
            }
          };
        });
        return { ...team, players: updatedPlayers };
      });
    }

    exportPreview = JSON.stringify(clone, null, 2);
  };

  const copyExport = async () => {
    if (!exportPreview || typeof navigator === 'undefined') return;
    await navigator.clipboard.writeText(exportPreview);
    copyFeedback = 'Copied!';
    setTimeout(() => (copyFeedback = ''), 1600);
  };

  // swaps passed to config + verify section
  const toggleSwap = (id: string) => {
    if (!pendingChampionSwap) {
      pendingChampionSwap = id;
      return;
    }
    if (pendingChampionSwap === id) {
      pendingChampionSwap = null;
      return;
    }
    const first = players.find((p) => p.id === pendingChampionSwap);
    const second = players.find((p) => p.id === id);
    if (!first || !second) {
      pendingChampionSwap = null;
      return;
    }
    players = players.map((p) => {
      if (p.id === first.id) return { ...p, champion: second.champion, summoner: second.summoner };
      if (p.id === second.id) return { ...p, champion: first.champion, summoner: first.summoner };
      return p;
    });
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
      if (p.id === first.id) return { ...p, kda: second.kda, cs: second.cs, gold: second.gold, damage: second.damage };
      if (p.id === second.id) return { ...p, kda: first.kda, cs: first.cs, gold: first.gold, damage: first.damage };
      return p;
    });
    pendingStatsSwap = null;
    if (parserResult) regenExportPreview();
  };
</script>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10 px-6 py-10">
  <ScreenshotUploadSection
    {screenshots}
    on:ingest={({ detail }) => ingestScreens(detail)}
    on:remove={({ detail }) => removeScreenshot(detail.index)}
  />

  <ConfigScoreboardSection
    {players}
    {config}
    {teamNames}
    teamOrder={TEAM_ORDER}
    {champions}
    on:updatePlayer={({ detail }) => updatePlayer(detail.id, detail.field, detail.value)}
    on:updateBan={({ detail }) => updateConfigBan(detail.side, detail.index, detail.value)}
    on:setTeam1Side={({ detail }) => setTeam1Side(detail.side)}
    {pendingChampionSwap}
    {pendingStatsSwap}
    on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
    on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
  />

  <ParserRunSection
    {parserRunning}
    {parserError}
    {exportPreview}
    {copyFeedback}
    on:run={submitToParser}
    on:copy={copyExport}
  />

  {#if parserResult}
    <VerifyAssignmentsSection
      {players}
      {teamNames}
      teamOrder={TEAM_ORDER}
      {pendingChampionSwap}
      {pendingStatsSwap}
      on:updatePlayer={({ detail }) => updatePlayer(detail.id, detail.field, detail.value)}
      on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
      on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
    />
  {/if}
</div>
