<script lang="ts">
  import {
    formatLogDate,
    formatLogResource,
    renderMeta,
    type LogEntry,
  } from './log-formatting';

  const props = $props<{
    log: LogEntry;
    expanded: boolean;
    onToggleMeta: (id: string) => void;
    onOpenDetails: (log: LogEntry) => void;
  }>();

  const log = $derived(props.log);
  const expanded = $derived(props.expanded);
  const onToggleMeta = $derived(props.onToggleMeta);
  const onOpenDetails = $derived(props.onOpenDetails);
  const metaSummary = $derived(renderMeta(log.meta, log.action));
  const hasEditDetails = $derived(
    log.action === 'edit_match' &&
      Array.isArray((log.meta as Record<string, unknown> | undefined)?.details),
  );

  function inspectMeta() {
    if (hasEditDetails) {
      onOpenDetails(log);
      return;
    }
    onToggleMeta(log._id);
  }
</script>

<tr
  class="group text-sm text-[var(--text-default)] transition hover:bg-[var(--surface-panel-muted)]/55"
>
  <td class="max-w-0 px-4 py-3 align-top">
    <time
      class="block truncate text-xs text-[var(--text-muted)]"
      datetime={log.createdAt}
      title={formatLogDate(log.createdAt)}
    >
      {formatLogDate(log.createdAt)}
    </time>
  </td>
  <td
    class="max-w-0 px-4 py-3 align-top font-semibold text-[var(--text-default)]"
  >
    <span class="block truncate" title={log.action}>{log.action}</span>
  </td>
  <td class="max-w-0 px-4 py-3 align-top">
    <span
      class="block truncate font-medium text-[var(--text-default)]"
      title={log.actorName ?? log.actorId}
    >
      {log.actorName ?? log.actorId}
    </span>
  </td>
  <td class="max-w-0 px-4 py-3 align-top">
    <span
      class="block truncate font-medium text-[var(--text-default)]"
      title={formatLogResource(log)}
    >
      {formatLogResource(log)}
    </span>
  </td>
  <td class="px-4 py-3 align-top text-[var(--text-muted)]">
    <div class="flex min-w-0 items-center gap-2">
      <span class="truncate" title={metaSummary}>{metaSummary}</span>
      <button
        type="button"
        class="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-control)] text-[10px] text-[var(--text-muted)] transition hover:border-[rgba(205,211,248,0.42)] hover:text-[var(--text-default)]"
        title={hasEditDetails ? 'View edit changes' : 'View full metadata'}
        aria-label={hasEditDetails
          ? `View edit changes for ${formatLogResource(log)}`
          : `Toggle metadata for ${log.action}`}
        aria-expanded={hasEditDetails ? undefined : expanded}
        onclick={inspectMeta}
      >
        <svg
          viewBox="0 0 24 24"
          class="h-3 w-3"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
          ></path>
          <path d="M14 2v6h6"></path>
        </svg>
      </button>
    </div>
  </td>
</tr>

{#if expanded}
  <tr>
    <td colspan="5" class="px-4 pt-0 pb-3 text-xs text-[var(--text-muted)]">
      <div
        class="box-border w-full max-w-full min-w-0 overflow-hidden rounded-[6px] bg-[rgba(205,211,248,0.065)] px-3 py-2.5 leading-snug text-[var(--text-default)] shadow-[inset_0_1px_0_rgba(255,255,255,0.035)]"
      >
        <span
          class="block max-w-full overflow-hidden text-ellipsis whitespace-nowrap"
        >
          {metaSummary}
        </span>
      </div>
    </td>
  </tr>
{/if}
