<script lang="ts">
  const props = $props<{
    lastUpdated: number;
    total: number;
    title?: string;
    subtitle?: string;
  }>();

  const last = $derived(new Date(props.lastUpdated ?? Date.now()));
  const title = $derived(props.title ?? 'Matches');
  const subtitle = $derived(
    props.subtitle ?? 'Chronological match summaries'
  );

  function fmt(d: Date): string {
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString()}`;
  }
</script>

<header class="flex items-start justify-between">
  <div class="space-y-1">
    <h1 class="text-2xl font-semibold text-slate-100">{title}</h1>
    <p class="text-sm text-slate-400">{subtitle}</p>
  </div>

  <div class="flex items-center gap-2">
    <span
      class="rounded-full border border-slate-700/60 bg-slate-900/60 px-3 py-1 text-xs text-slate-300"
      aria-label="last updated"
      title="last updated"
    >
    Last Updated: {fmt(last)}
    </span>
    <span
      class="rounded-full border border-slate-700/60 bg-slate-900/60 px-3 py-1 text-xs text-slate-300"
      aria-label="total matches"
      title="total matches"
    >
      Total: {props.total}
    </span>
  </div>
</header>
