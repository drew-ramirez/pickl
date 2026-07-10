<script lang="ts">
  import ConnectorOverlay from '$lib/components/bracket/ConnectorOverlay.svelte';
  import PickemRoundColumn from './PickemRoundColumn.svelte';
  import type { KnockoutMatchSnapshot } from '$lib/types/knockouts';
  import type { Match, SlotRef } from '$lib/types/bracket';

  type Props = {
    matches?: KnockoutMatchSnapshot[];
    teams?: Array<{ id: string; name: string }>;
    picks?: Record<string, string | null>;
    locked?: boolean;
    onPick?: (matchId: string, teamId: string | null) => void;
  };

  // no generic here
  const _p = $props();

  const matches = $derived((_p.matches ?? []) as KnockoutMatchSnapshot[]);
  const teams = $derived(
    (_p.teams ?? []) as Array<{ id: string; name: string }>,
  );
  const picks = $derived((_p.picks ?? {}) as Record<string, string | null>);
  const locked = $derived(Boolean(_p.locked));

  const teamMap = $derived(
    new Map(teams.map<[string, string]>((team) => [team.id, team.name])),
  );
  const matchLookup = $derived(
    new Map(
      matches.map<[string, KnockoutMatchSnapshot]>((match) => [
        match.matchId,
        match,
      ]),
    ),
  );

  const roundNames = new Map([
    [1, 'Quarterfinals'],
    [2, 'Semifinals'],
    [3, 'Finals'],
  ]);

  function roundTitle(round: number): string {
    if (roundNames.has(round)) return roundNames.get(round)!;
    return `Round ${round}`;
  }

  type Lane = 'upper' | 'lower' | 'finals' | undefined;

  type Column = {
    key: string;
    title: string;
    round: number;
    lane: Lane;
    alignIndex: number;
    matches: KnockoutMatchSnapshot[];
  };

  function normalizeLane(lane: KnockoutMatchSnapshot['lane']): Lane {
    if (lane === 'upper' || lane === 'lower' || lane === 'finals') return lane;
    return undefined;
  }

  function columnTitle(lane: Lane, round: number) {
    if (!lane) return roundTitle(round);
    if (lane === 'finals')
      return round === 1 ? 'Finals' : `Finals • Round ${round}`;
    const capitalized = lane.charAt(0).toUpperCase() + lane.slice(1);
    return `${capitalized} • Round ${round}`;
  }

  function buildColumns(list: KnockoutMatchSnapshot[]): Column[] {
    const grouped = new Map<string, KnockoutMatchSnapshot[]>();
    const meta = new Map<string, { lane: Lane; round: number }>();
    const keyFor = (lane: Lane, round: number) => `${lane ?? 'wb'}:${round}`;

    for (const match of list) {
      const lane = normalizeLane(match.lane);
      const key = keyFor(lane, match.round);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(match);
      meta.set(key, { lane, round: match.round });
    }

    const laneOrder: Lane[] = ['upper', undefined, 'finals', 'lower'];
    const laneCounters = new Map<string, number>();
    const result: Column[] = [];

    for (const lane of laneOrder) {
      const entries = Array.from(grouped.entries())
        .filter(([key]) => meta.get(key)?.lane === lane)
        .sort(
          (a, b) => (meta.get(a[0])?.round ?? 0) - (meta.get(b[0])?.round ?? 0),
        );

      for (const [key, listMatches] of entries) {
        const info = meta.get(key);
        if (!info) continue;
        const laneKey = info.lane ?? 'wb';
        const alignIndex = laneCounters.get(laneKey) ?? 0;
        laneCounters.set(laneKey, alignIndex + 1);
        result.push({
          key,
          title: columnTitle(info.lane, info.round),
          round: info.round,
          lane: info.lane,
          alignIndex,
          matches: [...listMatches].sort((a, b) =>
            a.label.localeCompare(b.label),
          ),
        });
      }
    }

    return result;
  }

  const columns = $derived(buildColumns(matches));
  const hasLower = $derived(columns.some((col) => col.lane === 'lower'));

  const upperColumns = $derived(
    hasLower
      ? columns.filter((col) => col.lane === 'upper')
      : columns.filter((col) => col.lane !== 'lower'),
  );
  const finalColumns = $derived(columns.filter((col) => col.lane === 'finals'));
  const lowerColumns = $derived(columns.filter((col) => col.lane === 'lower'));

  // connectors want the pure Match shape
  const connectorMatches = $derived(
    matches.map<Match>((match) => ({
      id: match.matchId,
      round: match.round,
      lane: normalizeLane(match.lane),
      bo: match.bo,
      a: match.a,
      b: match.b,
      result: match.result,
    })),
  );

  // pick'em card entry
  type Participant = {
    side: 'a' | 'b';
    id: string | null;
    name: string;
    ready: boolean;
  };
  type CardEntry = {
    match: KnockoutMatchSnapshot;
    participants: Participant[];
    selectedTeamId: string | null;
  };

  function resolveParticipant(
    match: KnockoutMatchSnapshot,
    slot: SlotRef,
  ): { id: string | null; name: string; ready: boolean } {
    function resolveTeamFromResult(
      targetSlot: SlotRef,
    ): { id: string | null; name: string; ready: boolean } | null {
      if (!('matchId' in targetSlot)) return null;
      const upstream = matchLookup.get(targetSlot.matchId);
      if (!upstream?.result?.winner) return null;

      const winnerSide = upstream.result.winner;
      const sideToUse = targetSlot.winner
        ? winnerSide
        : winnerSide === 'a'
          ? 'b'
          : 'a';
      const upstreamSlot = sideToUse === 'a' ? upstream.a : upstream.b;

      if ('teamId' in upstreamSlot) {
        const id = upstreamSlot.teamId;
        const name = teamMap.get(id) ?? id;
        return { id, name, ready: Boolean(id) && id !== 'BYE' };
      }

      return resolveTeamFromResult(upstreamSlot);
    }

    // direct team
    if ('teamId' in slot) {
      const id = slot.teamId;
      const name = teamMap.get(id) ?? id;
      if (id === 'BYE') {
        return { id: null, name, ready: false };
      }
      return { id, name, ready: true };
    }

    // winner/loser of another match
    const byResult = resolveTeamFromResult(slot);
    if (byResult) return byResult;

    const upstreamPick = picks[slot.matchId];
    if (upstreamPick) {
      const name = teamMap.get(upstreamPick) ?? upstreamPick;
      return { id: upstreamPick, name, ready: true };
    }

    const upstreamMatch = matchLookup.get(slot.matchId);
    const placeholder = slot.winner
      ? `Winner of ${upstreamMatch?.label ?? slot.matchId}`
      : `Loser of ${upstreamMatch?.label ?? slot.matchId}`;

    return { id: null, name: placeholder, ready: false };
  }

  function buildCardEntry(match: KnockoutMatchSnapshot): CardEntry {
    const selected = picks[match.matchId] ?? null;
    const participants: Participant[] = (['a', 'b'] as const).map((side) => {
      const slot = side === 'a' ? match.a : match.b;
      const resolved = resolveParticipant(match, slot);
      return { side, ...resolved };
    });
    return { match, participants, selectedTeamId: selected };
  }

  // cache
  const cardEntryMap = $derived(() => {
    const map = new Map<string, CardEntry>();
    for (const match of matches) {
      map.set(match.matchId, buildCardEntry(match));
    }
    return map;
  });

  function getCardEntry(match: KnockoutMatchSnapshot): CardEntry {
    const cache = cardEntryMap();
    return cache.get(match.matchId) ?? buildCardEntry(match);
  }

  // normalize for PickemMatchCard: strip scores + null
  function toPickemCard(entry: CardEntry) {
    const m = entry.match;
    return {
      match: {
        matchId: m.matchId,
        label: m.label,
        bo: m.bo,
        result:
          m.result && (m.result.winner === 'a' || m.result.winner === 'b')
            ? { winner: m.result.winner }
            : undefined,
      },
      participants: entry.participants,
      selectedTeamId: entry.selectedTeamId,
    };
  }

  function handlePick(matchId: string, teamId: string | null) {
    if (locked || teamId === null) return;
    _p.onPick?.(matchId, teamId);
  }
</script>

{#if matches.length === 0}
  <p class="ui-empty-state">Knockout bracket is not available yet.</p>
{:else}
  <div
    class="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950/50 p-4"
  >
    <div class="relative min-w-max">
      {#if connectorMatches.length}
        <ConnectorOverlay matches={connectorMatches} />
      {/if}

      <div class="flex min-w-max flex-col gap-10">
        <!-- upper/main lane -->
        <div class="flex items-start gap-6">
          {#each upperColumns as column}
            <PickemRoundColumn
              title={column.title}
              cards={column.matches.map((match) =>
                toPickemCard(getCardEntry(match)),
              )}
              alignIndex={column.alignIndex}
              lane={column.lane}
              {locked}
              on:pick={(e) => handlePick(e.detail.matchId, e.detail.teamId)}
            />
          {/each}

          {#if finalColumns.length}
            <div class="ml-8 self-center">
              {#each finalColumns as column}
                <PickemRoundColumn
                  title={column.title}
                  cards={column.matches.map((match) =>
                    toPickemCard(getCardEntry(match)),
                  )}
                  alignIndex={column.alignIndex}
                  lane="finals"
                  {locked}
                  on:pick={(e) => handlePick(e.detail.matchId, e.detail.teamId)}
                />
              {/each}
            </div>
          {/if}
        </div>

        {#if lowerColumns.length}
          <div class="flex items-start gap-6">
            {#each lowerColumns as column}
              <PickemRoundColumn
                title={column.title}
                cards={column.matches.map((match) =>
                  toPickemCard(getCardEntry(match)),
                )}
                alignIndex={column.alignIndex}
                lane="lower"
                laneTopPad={8}
                {locked}
                on:pick={(e) => handlePick(e.detail.matchId, e.detail.teamId)}
              />
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}
