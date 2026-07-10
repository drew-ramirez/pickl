<script lang="ts">
  type LeaderEntry = {
    label: string;
    value: number | string;
    percent?: number;
    icon?: string | null;
    subtitle?: string;
  };

  const props = $props<{
    title: string;
    entries?: LeaderEntry[];
  }>();

  const title = $derived(props.title);
  const entries = $derived(props.entries ?? []);
  const visible = $derived(entries.slice(0, 5));
  const podium = $derived(visible.slice(0, 3));
  const rest = $derived(visible.slice(3));

  const formatPercent = (value?: number) => {
    if (value === undefined || value === null || Number.isNaN(value)) return '';
    return `${Math.round(value * 100)}%`;
  };

  function valueLabel(value: LeaderEntry['value']): string | number {
    return typeof value === 'number' ? Number(value.toFixed(2)) : value;
  }

  function fallbackLabel(label: string): string {
    return label.trim().slice(0, 2).toUpperCase() || '?';
  }

  function tierClasses(rank: number): string {
    if (rank === 1) {
      return 'border-yellow-300/35 bg-[linear-gradient(135deg,rgba(255,224,146,0.2),rgba(156,106,255,0.06)_45%,rgba(20,20,20,0.62))]';
    }
    if (rank === 2) {
      return 'border-slate-200/24 bg-[linear-gradient(135deg,rgba(205,211,248,0.16),rgba(19,165,255,0.05)_42%,rgba(20,20,20,0.64))]';
    }
    return 'border-orange-300/24 bg-[linear-gradient(135deg,rgba(251,146,60,0.15),rgba(255,0,72,0.04)_44%,rgba(20,20,20,0.64))]';
  }

  function tierTextClasses(rank: number): string {
    if (rank === 1) return 'text-yellow-200';
    if (rank === 2) return 'text-slate-200';
    return 'text-orange-200';
  }
</script>

<section class="ui-panel">
  <h3
    class="border-b border-[var(--border-default)] px-4 py-3 text-sm font-semibold text-[var(--text-default)]"
  >
    {title}
  </h3>

  {#if !entries.length}
    <p class="px-4 py-4 text-sm text-[var(--text-muted)]">No data yet.</p>
  {:else}
    <div class="px-4 pb-4">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
        {#each podium as entry, index}
          {@const rank = index + 1}
          <article
            class={`relative overflow-hidden rounded-[8px] border p-3 ${tierClasses(rank)}`}
          >
            <div class="flex items-start justify-between gap-3">
              <div class="flex min-w-0 items-center gap-3">
                {#if entry.icon}
                  <img
                    src={entry.icon}
                    alt={entry.label}
                    width="56"
                    height="56"
                    loading="lazy"
                    decoding="async"
                    fetchpriority="low"
                    class="h-14 w-14 shrink-0 rounded-[6px] border border-black/45 object-cover shadow-[0_8px_20px_rgba(0,0,0,0.28)]"
                  />
                {:else}
                  <div
                    class="flex h-14 w-14 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-panel-strong)] text-xs font-bold text-[var(--text-muted)]"
                  >
                    {fallbackLabel(entry.label)}
                  </div>
                {/if}

                <div class="min-w-0">
                  <p class="truncate text-base font-bold text-white">
                    {entry.label}
                  </p>
                </div>
              </div>

              <div class="shrink-0 text-right">
                <p
                  class={`font-mono text-xl font-bold ${tierTextClasses(rank)}`}
                >
                  {valueLabel(entry.value)}
                </p>
                {#if entry.subtitle}
                  <p
                    class="max-w-[7rem] truncate text-xs text-[var(--text-muted)]"
                  >
                    {entry.subtitle}
                  </p>
                {:else if entry.percent !== undefined}
                  <p class="text-xs font-semibold text-[var(--text-muted)]">
                    {formatPercent(entry.percent)}
                  </p>
                {/if}
              </div>
            </div>
          </article>
        {/each}
      </div>

      {#if rest.length}
        <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {#each rest as entry, index}
            {@const rank = index + 4}
            <div
              class="flex items-center gap-3 rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-panel-muted)] px-3 py-2"
            >
              <span
                class="w-8 shrink-0 text-xs font-bold text-[var(--text-subtle)]"
              >
                # {rank}
              </span>
              {#if entry.icon}
                <img
                  src={entry.icon}
                  alt={entry.label}
                  width="32"
                  height="32"
                  loading="lazy"
                  decoding="async"
                  fetchpriority="low"
                  class="h-8 w-8 shrink-0 rounded border border-[var(--border-default)] object-cover"
                />
              {/if}

              <div class="min-w-0 flex-1">
                <p
                  class="truncate text-sm font-medium text-[var(--text-default)]"
                >
                  {entry.label}
                </p>
                {#if entry.subtitle}
                  <p class="truncate text-xs text-[var(--text-muted)]">
                    {entry.subtitle}
                  </p>
                {:else if entry.percent !== undefined}
                  <p class="text-xs text-[var(--text-muted)]">
                    {formatPercent(entry.percent)}
                  </p>
                {/if}
              </div>

              <span
                class="shrink-0 font-mono text-sm text-[var(--text-default)]"
              >
                {valueLabel(entry.value)}
              </span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</section>
