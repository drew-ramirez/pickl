<script lang="ts">
  import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
  import type { MatchSummary, PlayerLine } from '$lib/types/matches';
  import { toDisplayNumber } from '$lib/utils/matches';

  const props = $props<{ match: MatchSummary }>();
  const match = $derived(props.match);

  const bluePlayers = $derived(match.blue.players ?? []);
  const redPlayers = $derived(match.red.players ?? []);
  const players = $derived([...bluePlayers, ...redPlayers]);

  type StatGetter = (
    player: PlayerLine,
  ) => number | string | boolean | null | undefined;

  interface StatRow {
    label: string;
    get: StatGetter;
    highlightLeader?: boolean;
    format?: (value: ReturnType<StatGetter>) => string;
  }

  interface StatSection {
    key: string;
    label: string;
    rows: StatRow[];
  }

  const sections: StatSection[] = [
    {
      key: 'combat',
      label: 'Combat',
      rows: [
        { label: 'KDA', get: (p) => p.stats.combat.kda },
        {
          label: 'Largest Killing Spree',
          get: (p) => p.stats.combat.largestKillingSpree,
          highlightLeader: true,
        },
        {
          label: 'Largest Multi Kill',
          get: (p) => p.stats.combat.largestMultiKill,
          highlightLeader: true,
        },
        {
          label: 'Crowd Control Score',
          get: (p) => p.stats.combat.crowdControlScore,
          highlightLeader: true,
        },
        {
          label: 'First Blood',
          get: (p) => Boolean(p.stats.combat.firstblood),
          format: (v) => (v ? 'Yes' : 'No'),
        },
      ],
    },
    {
      key: 'damage_dealt',
      label: 'Damage Dealt',
      rows: [
        {
          label: 'Total Damage to Champions',
          get: (p) => p.stats.damageDealt.totalToChampions,
          highlightLeader: true,
        },
        {
          label: 'Physical Damage to Champions',
          get: (p) => p.stats.damageDealt.physicalToChampions,
          highlightLeader: true,
        },
        {
          label: 'Magic Damage to Champions',
          get: (p) => p.stats.damageDealt.magicToChampions,
          highlightLeader: true,
        },
        {
          label: 'True Damage to Champions',
          get: (p) => p.stats.damageDealt.trueToChampions,
          highlightLeader: true,
        },
        {
          label: 'Total Damage Dealt',
          get: (p) => p.stats.damageDealt.totalDealt,
          highlightLeader: true,
        },
        {
          label: 'Physical Damage Dealt',
          get: (p) => p.stats.damageDealt.physicalDealt,
          highlightLeader: true,
        },
        {
          label: 'Magic Damage Dealt',
          get: (p) => p.stats.damageDealt.magicDealt,
          highlightLeader: true,
        },
        {
          label: 'True Damage Dealt',
          get: (p) => p.stats.damageDealt.trueDealt,
          highlightLeader: true,
        },
        {
          label: 'Largest Critical Strike',
          get: (p) => p.stats.damageDealt.largestCriticalStrike,
          highlightLeader: true,
        },
        {
          label: 'Damage to Turrets',
          get: (p) => p.stats.damageDealt.totalDamageToTurrets,
          highlightLeader: true,
        },
        {
          label: 'Damage to Objectives',
          get: (p) => p.stats.damageDealt.totalDamageToObjectives,
          highlightLeader: true,
        },
      ],
    },
    {
      key: 'damage_taken',
      label: 'Damage Taken & Healed',
      rows: [
        {
          label: 'Damage Taken',
          get: (p) => p.stats.damageTakenAndHealed.damageTaken,
          highlightLeader: true,
        },
        {
          label: 'Physical Damage Taken',
          get: (p) => p.stats.damageTakenAndHealed.physicalDamageTaken,
          highlightLeader: true,
        },
        {
          label: 'Magic Damage Taken',
          get: (p) => p.stats.damageTakenAndHealed.magicDamageTaken,
          highlightLeader: true,
        },
        {
          label: 'True Damage Taken',
          get: (p) => p.stats.damageTakenAndHealed.trueDamageTaken,
          highlightLeader: true,
        },
        {
          label: 'Self Mitigated Damage',
          get: (p) => p.stats.damageTakenAndHealed.selfMitigatedDamage,
          highlightLeader: true,
        },
        {
          label: 'Damage Healed',
          get: (p) => p.stats.damageTakenAndHealed.damageHealed,
          highlightLeader: true,
        },
      ],
    },
    {
      key: 'vision',
      label: 'Vision',
      rows: [
        {
          label: 'Vision Score',
          get: (p) => p.stats.vision.visionScore,
          highlightLeader: true,
        },
        {
          label: 'Wards Placed',
          get: (p) => p.stats.vision.wardsPlaced,
          highlightLeader: true,
        },
        {
          label: 'Wards Destroyed',
          get: (p) => p.stats.vision.wardsDestroyed,
          highlightLeader: true,
        },
        {
          label: 'Control Wards Purchased',
          get: (p) => p.stats.vision.controlWardsPurchased,
          highlightLeader: true,
        },
      ],
    },
    {
      key: 'income',
      label: 'Income & Minions',
      rows: [
        {
          label: 'Gold Earned',
          get: (p) => p.stats.incomeAndMinions.goldEarned,
          highlightLeader: true,
        },
        {
          label: 'Gold Spent',
          get: (p) => p.stats.incomeAndMinions.goldSpent,
          highlightLeader: true,
        },
        {
          label: 'CS',
          get: (p) => p.stats.incomeAndMinions.minionsKilled,
          highlightLeader: true,
        },
        {
          label: 'Neutral Minions',
          get: (p) => p.stats.incomeAndMinions.neutralMinionsKilled,
          highlightLeader: true,
        },
        {
          label: 'Jungle (Team)',
          get: (p) => p.stats.incomeAndMinions.neutralMinionsKilledInTeamJungle,
          highlightLeader: true,
        },
        {
          label: 'Jungle (Enemy)',
          get: (p) =>
            p.stats.incomeAndMinions.neutralMinionsKilledInEnemyJungle,
          highlightLeader: true,
        },
      ],
    },
    {
      key: 'misc',
      label: 'Misc',
      rows: [
        {
          label: 'Towers Destroyed',
          get: (p) => p.stats.misc.towersDestroyed,
          highlightLeader: true,
        },
        {
          label: 'Inhibitors Destroyed',
          get: (p) => p.stats.misc.inhibitorsDestroyed,
          highlightLeader: true,
        },
      ],
    },
  ];

  const gridTemplate = $derived(
    `minmax(160px, 220px) repeat(${Math.max(players.length, 1)}, minmax(0, 1fr))`,
  );

  function formatValue(row: StatRow, player: PlayerLine): string {
    const raw = row.get(player);
    if (row.format) return row.format(raw);
    if (typeof raw === 'number') return toDisplayNumber(raw);
    if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
    if (raw === null || raw === undefined || raw === '') return '—';
    return String(raw);
  }

  function isLeader(row: StatRow, player: PlayerLine): boolean {
    if (!row.highlightLeader) return false;
    const numericValues = players
      .map((p) => {
        const v = row.get(p);
        const asNumber = typeof v === 'number' ? v : Number(v);
        return Number.isFinite(asNumber) ? asNumber : null;
      })
      .filter((v): v is number => v !== null);

    if (!numericValues.length) return false;
    const max = Math.max(...numericValues);
    if (max <= 0) return false;
    const selfValue = (() => {
      const v = row.get(player);
      const asNumber = typeof v === 'number' ? v : Number(v);
      return Number.isFinite(asNumber) ? asNumber : null;
    })();
    return selfValue !== null && selfValue === max;
  }

  function teamAccent(player: PlayerLine): string {
    return player.team === 'Blue Side'
      ? 'bg-[rgba(19,165,255,0.16)] text-[var(--color-info)] ring-[rgba(19,165,255,0.42)]'
      : 'bg-[rgba(255,0,72,0.16)] text-[var(--color-danger)] ring-[rgba(255,0,72,0.42)]';
  }
</script>

<div class="surface-card space-y-4">
  <div class="scrollbar-theme max-h-[560px] overflow-y-auto">
    <div
      class="section-header sticky top-0 z-10 grid items-center border-b border-[var(--border-default)] px-4 py-3"
      style={`grid-template-columns:${gridTemplate}`}
    >
      <div
        class="text-xs font-semibold tracking-wide text-[var(--color-accent)]"
      >
        Players
      </div>
      {#each players as p}
        <div class="flex flex-col items-center gap-1">
          <ChampionIcon
            champion={p.champion}
            variant="square"
            framed={true}
            class={`h-12 w-12 shrink-0 overflow-hidden rounded-lg ring-1 ${teamAccent(p)}`}
            imageClass="object-cover"
            placeholderClass="text-[10px]"
          />
          <div
            class="w-full truncate text-center text-[11px] leading-tight font-semibold text-white"
            title={`${p.summoner} • ${p.champion}`}
          >
            {p.summoner}
          </div>
        </div>
      {/each}
    </div>

    {#each sections as section}
      <section class="border-b border-[var(--border-default)] last:border-b-0">
        <div
          class="bg-black/35 px-4 py-2 text-[11px] font-semibold tracking-wide text-[var(--color-accent-soft)]"
        >
          {section.label}
        </div>

        <div class="grid" style={`grid-template-columns:${gridTemplate}`}>
          {#each section.rows as row}
            <div class="contents">
              <div
                class="border-t border-[var(--border-default)] px-4 py-2 text-sm text-white/78"
              >
                {row.label}
              </div>
              {#each players as p}
                <div
                  class={`border-t border-[var(--border-default)] px-4 py-2 text-center text-sm font-medium ${
                    isLeader(row, p)
                      ? 'font-semibold text-[var(--color-warning)]'
                      : 'text-white/70'
                  }`}
                >
                  {formatValue(row, p)}
                </div>
              {/each}
            </div>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</div>
