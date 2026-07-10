<script lang="ts">
  import type { Match } from '$lib/types/bracket';
  import MatchCard from './MatchCard.svelte';
  import type { SwissBucketStatus } from '$lib/utils/swissLayout';

  export let title: string;
  export let matches: Match[] = [];
  export let status: SwissBucketStatus = 'neutral';
  export let ariaLabel: string | undefined = undefined;
  export let editable = true;

  const statusTones: Record<
    SwissBucketStatus,
    { container: string; chip: string; label: string }
  > = {
    neutral: {
      container:
        'border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] bg-gradient-to-b from-white/[0.035] to-[rgba(20,20,20,0.04)]',
      chip: 'border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] text-white',
      label: 'text-white/65',
    },
    advances: {
      container:
        'border-[var(--status-success-border)] bg-[rgba(0,255,89,0.06)]',
      chip: 'border border-[var(--status-success-border)] bg-[rgba(0,255,89,0.12)] text-[var(--status-success-text)]',
      label: 'text-[var(--status-success-text)]',
    },
    eliminated: {
      container:
        'border-[var(--status-danger-border)] bg-[rgba(255,0,72,0.07)]',
      chip: 'border border-[var(--status-danger-border)] bg-[rgba(255,0,72,0.12)] text-[var(--status-danger-text)]',
      label: 'text-[var(--status-danger-text)]',
    },
  };

  const statusLabel: Record<SwissBucketStatus, string | undefined> = {
    neutral: undefined,
    advances: 'Advances',
    eliminated: 'Eliminated',
  };

  $: tone = statusTones[status];
  $: label = ariaLabel ?? `Round bucket ${title}`;
  $: recordLabel = title.split(' ')[0] ?? title;
  $: metaLabel = statusLabel[status];
</script>

<section
  class={`flex flex-col gap-1.5 rounded-[8px] border px-2.5 py-2 ${tone.container}`}
  aria-label={label}
  role="list"
>
  <header class="flex items-center justify-between gap-2">
    <div
      class={`flex items-center gap-2 text-[10px] font-semibold lg:text-[11px] ${tone.label}`}
    >
      <span
        class={`rounded-md px-2 py-[2px] text-[10px] font-semibold ${tone.chip}`}
      >
        {recordLabel}
      </span>
      {#if metaLabel}
        <span class="hidden text-[10px] text-[var(--text-muted)] lg:inline">
          {metaLabel}
        </span>
      {/if}
    </div>
  </header>

  <div class="flex flex-col gap-1.5" role="list">
    {#each matches as match (match.id)}
      <MatchCard {match} variant="swiss" showFooter={false} {editable} />
    {/each}
  </div>
</section>
