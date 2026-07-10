<script lang="ts">
  import { onMount } from 'svelte';
  import EditChangesModal from './_components/EditChangesModal.svelte';
  import LogTable from './_components/LogTable.svelte';
  import Notice from '$lib/components/system/Notice.svelte';
  import type { LogEntry } from './_components/log-formatting';

  const { data } = $props<{ data: { collectionId: string } }>();

  let logs = $state<LogEntry[]>([]);
  let nextCursor = $state<string | null>(null);
  let loading = $state(false);
  let errorMessage = $state<string | null>(null);
  let expandedMetaId = $state<string | null>(null);
  let modalLog = $state<LogEntry | null>(null);

  const fetchLogs = async (cursor?: string | null) => {
    loading = true;
    errorMessage = null;
    try {
      const params = new URLSearchParams();
      if (data.collectionId) params.set('collectionId', data.collectionId);
      if (cursor) params.set('cursor', cursor);
      params.set('limit', '50');
      const res = await fetch(`/api/admin/logs?${params.toString()}`);
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body?.error ?? 'Failed to load logs');
      }
      if (cursor) {
        logs = [...logs, ...(body?.data ?? [])];
      } else {
        logs = body?.data ?? [];
      }
      nextCursor = body?.nextCursor ?? null;
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'Failed to load logs';
    } finally {
      loading = false;
    }
  };

  function toggleMeta(id: string) {
    expandedMetaId = expandedMetaId === id ? null : id;
  }

  function openDetails(log: LogEntry) {
    modalLog = log;
  }

  onMount(() => {
    void fetchLogs();
  });
</script>

<section class="space-y-6">
  <h1 class="sr-only">Logs</h1>

  {#if errorMessage}
    <Notice tone="danger" role="alert">{errorMessage}</Notice>
  {/if}

  <LogTable
    {logs}
    {loading}
    {expandedMetaId}
    onToggleMeta={toggleMeta}
    onOpenDetails={openDetails}
  />

  {#if nextCursor}
    <div class="flex justify-center">
      <button
        type="button"
        class="ui-button ui-button--ghost"
        onclick={() => fetchLogs(nextCursor)}
        disabled={loading}
      >
        Load More
      </button>
    </div>
  {/if}
</section>

<EditChangesModal
  log={modalLog}
  onClose={() => {
    modalLog = null;
  }}
/>
