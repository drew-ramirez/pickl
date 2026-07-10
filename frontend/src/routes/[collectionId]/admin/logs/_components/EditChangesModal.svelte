<script lang="ts">
  import ModalShell from '$lib/components/system/ModalShell.svelte';
  import {
    formatLogChange,
    formatLogDate,
    formatLogResource,
    groupDetailsByName,
    type LogEntry,
  } from './log-formatting';

  const props = $props<{
    log: LogEntry | null;
    onClose: () => void;
  }>();

  const log = $derived(props.log);
  const onClose = $derived(props.onClose);
  const detailGroups = $derived(groupDetailsByName(log?.meta?.details));
  const summary = $derived(
    typeof log?.meta?.summary === 'string' && log.meta.summary.trim().length
      ? log.meta.summary
      : null,
  );
</script>

<ModalShell
  open={Boolean(log)}
  title="Edit Changes"
  description={log
    ? `${formatLogResource(log)} | ${formatLogDate(log.createdAt)}`
    : null}
  {onClose}
  class="max-w-3xl"
>
  {#if detailGroups.length}
    <div class="space-y-4">
      {#if summary}
        <p
          class="rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-panel-muted)] px-3 py-2 text-sm text-[var(--text-muted)]"
        >
          {summary}
        </p>
      {/if}

      <div
        class="scrollbar-theme max-h-[60vh] overflow-y-auto rounded-[8px] border border-[var(--border-default)] bg-black/25 p-4"
      >
        <ul class="space-y-3 text-sm text-[var(--text-default)]">
          {#each detailGroups as group}
            <li
              class="rounded-[6px] border border-[var(--border-default)] bg-[var(--surface-panel-muted)] px-3 py-2"
            >
              <div class="font-semibold text-[var(--text-default)]">
                {group.name}
              </div>
              {#if group.items.length}
                <ul class="mt-2 space-y-2">
                  {#each group.items as item}
                    {@const change = formatLogChange(item)}
                    {#if change.type === 'diff'}
                      <li
                        class="grid gap-2 rounded-[6px] border border-[var(--border-default)] bg-black/20 px-3 py-2 text-xs sm:grid-cols-[minmax(7rem,1fr)_minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center"
                      >
                        <span class="font-semibold text-[var(--text-default)]"
                          >{change.field}</span
                        >
                        <span
                          class="min-w-0 rounded-[4px] bg-black/25 px-2 py-1 break-words text-[var(--text-muted)]"
                        >
                          {change.before}
                        </span>
                        <span
                          class="text-center font-semibold text-[var(--color-accent)]"
                          >-&gt;</span
                        >
                        <span
                          class="min-w-0 rounded-[4px] border border-[rgba(0,255,89,0.2)] bg-[rgba(0,255,89,0.08)] px-2 py-1 break-words text-[var(--status-success-text)]"
                        >
                          {change.after}
                        </span>
                      </li>
                    {:else}
                      <li
                        class="rounded-[6px] bg-black/20 px-3 py-2 text-xs text-[var(--text-muted)]"
                      >
                        {change.text}
                      </li>
                    {/if}
                  {/each}
                </ul>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    </div>
  {:else}
    <p class="text-sm text-[var(--text-muted)]">
      No detailed changes available.
    </p>
  {/if}
</ModalShell>
