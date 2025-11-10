<script lang="ts">
  import type { KnockoutMatchSnapshot } from '$lib/types/knockouts';
  import type { SlotRef } from '$lib/types/bracket';

  type Props = {
    matches?: KnockoutMatchSnapshot[];
    teams?: Array<{ id: string; name: string }>;
    picks?: Record<string, string | null>;
    locked?: boolean;
    onPick?: (matchId: string, teamId: string | null) => void;
  };

  const _p = $props();

  const matches = $derived((_p.matches ?? []) as KnockoutMatchSnapshot[]);
  const teams = $derived((_p.teams ?? []) as Array<{ id: string; name: string }>);
  const picks = $derived((_p.picks ?? {}) as Record<string, string | null>);
  const locked = $derived(Boolean(_p.locked));

  const teamMap = $derived(new Map(teams.map<[string, string]>((team) => [team.id, team.name])));
  const matchLookup = $derived(
    new Map(matches.map<[string, KnockoutMatchSnapshot]>((match) => [match.matchId, match]))
  );

  type RoundGroup = { title: string; round: number; matches: KnockoutMatchSnapshot[] };

  function buildRounds(list: KnockoutMatchSnapshot[]): RoundGroup[] {
    const grouped = new Map<number, KnockoutMatchSnapshot[]>();
    for (const match of list) {
      if (!grouped.has(match.round)) grouped.set(match.round, []);
      grouped.get(match.round)!.push(match);
    }
    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([round, list]) => ({
        title: roundTitle(round, list),
        round,
        matches: list
      }));
  }

  const rounds = $derived(buildRounds(matches)) as RoundGroup[];

  const roundNames = new Map([
    [1, 'Quarterfinals'],
    [2, 'Semifinals'],
    [3, 'Finals']
  ]);

  function roundTitle(round: number, _list: KnockoutMatchSnapshot[]): string {
    if (roundNames.has(round)) return roundNames.get(round)!;
    return `Round ${round}`;
  }

  function resolveParticipant(
    match: KnockoutMatchSnapshot,
    slot: SlotRef
  ): { id: string | null; name: string; ready: boolean } {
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

  function isSelected(matchId: string, teamId: string | null) {
    return picks[matchId] === teamId;
  }

  function handlePick(matchId: string, participant: { id: string | null; ready: boolean }) {
    if (locked || !participant.ready) return;
    _p.onPick?.(matchId, participant.id);
  }
</script>

{#if matches.length === 0}
  <p class="rounded-2xl border border-white/10 bg-slate-900/60 p-6 text-center text-slate-400">
    Knockout bracket is not available yet.
  </p>
{:else}
  <div class="grid gap-4 lg:grid-cols-3">
    {#each rounds as round}
      <div class="space-y-3 rounded-3xl border border-white/10 bg-slate-900/40 p-4 shadow-xl shadow-black/30">
        <header class="flex items-center justify-between">
          <h3 class="text-sm font-semibold uppercase tracking-[0.25em] text-slate-300">
            {round.title}
          </h3>
          <span class="text-[11px] uppercase tracking-[0.2em] text-slate-500">Best-of</span>
        </header>

        <div class="space-y-3">
          {#each round.matches as match}
            <div class="rounded-2xl border border-white/10 bg-slate-950/70 p-4 text-left">
              <div class="flex items-center justify-between text-xs text-slate-400">
                <span>{match.label}</span>
                <span>BO{match.bo}</span>
              </div>

              <div class="mt-3 space-y-2">
                {#each ['a', 'b'] as side}
                  {@const slot = side === 'a' ? match.a : match.b}
                  {@const participant = resolveParticipant(match, slot)}
                  <button
                    type="button"
                    class={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                      isSelected(match.matchId, participant.id)
                        ? 'border-emerald-400/70 bg-emerald-400/15 text-emerald-100'
                        : participant.ready
                          ? 'border-white/10 bg-white/5 text-white hover:border-emerald-400/40 hover:bg-emerald-400/10'
                          : 'cursor-not-allowed border-dashed border-white/10 bg-white/0 text-white/40'
                    }`}
                    disabled={locked || !participant.ready}
                    aria-pressed={isSelected(match.matchId, participant.id)}
                    onclick={() => handlePick(match.matchId, participant)}
                  >
                    <span class="truncate">{participant.name}</span>
                    {#if match.result?.winner && participant.id && participant.ready}
                      <span
                        class={`text-xs ${
                          (match.result.winner === 'a' && side === 'a') ||
                          (match.result.winner === 'b' && side === 'b')
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }`}
                      >
                        {match.result.winner === (side as 'a' | 'b') ? '✓' : '✕'}
                      </span>
                    {/if}
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/if}
