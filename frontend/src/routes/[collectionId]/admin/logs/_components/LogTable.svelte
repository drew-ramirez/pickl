<script lang="ts">
  import LogRow from './LogRow.svelte';
  import type { LogEntry } from './log-formatting';

  const props = $props<{
    logs: LogEntry[];
    loading: boolean;
    expandedMetaId: string | null;
    onToggleMeta: (id: string) => void;
    onOpenDetails: (log: LogEntry) => void;
  }>();

  const logs = $derived(props.logs ?? []);
  const loading = $derived(props.loading);
  const expandedMetaId = $derived(props.expandedMetaId);
  const onToggleMeta = $derived(props.onToggleMeta);
  const onOpenDetails = $derived(props.onOpenDetails);
</script>

<section class="ui-panel overflow-hidden" aria-label="Admin log entries">
  <div
    class="section-header flex flex-wrap items-center gap-3 border-b border-[var(--border-default)] px-4 py-3"
  >
    <h2 class="text-sm font-semibold text-[var(--text-default)]">
      Recent Activity
    </h2>
  </div>

  <div class="scrollbar-theme overflow-x-auto">
    <table
      class="w-full min-w-[920px] table-fixed divide-y divide-[var(--border-default)] text-left"
    >
      <thead class="text-xs font-semibold text-[var(--text-subtle)] uppercase">
        <tr>
          <th scope="col" class="w-[18%] px-4 py-3 font-semibold">Time</th>
          <th scope="col" class="w-[16%] px-4 py-3 font-semibold">Action</th>
          <th scope="col" class="w-[20%] px-4 py-3 font-semibold">Actor</th>
          <th scope="col" class="w-[20%] px-4 py-3 font-semibold">Resource</th>
          <th scope="col" class="w-[26%] px-4 py-3 font-semibold">Meta</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-[var(--border-default)]">
        {#if logs.length === 0}
          <tr>
            <td
              colspan="5"
              class="px-4 py-8 text-center text-sm text-[var(--text-muted)]"
            >
              {loading ? 'Loading logs...' : 'No logs found.'}
            </td>
          </tr>
        {:else}
          {#each logs as log (log._id)}
            <LogRow
              {log}
              expanded={expandedMetaId === log._id}
              {onToggleMeta}
              {onOpenDetails}
            />
          {/each}
        {/if}
      </tbody>
    </table>
  </div>
</section>
