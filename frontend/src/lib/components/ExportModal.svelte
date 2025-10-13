<script lang="ts">
  export let id = 'export-modal';
  export let content = '';
  export let viewerUrl = '';
  export let adminUrl: string | null = null;
  export let shareCode = '';
  export let canEdit = false;

  let message = '';
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const setMessage = (value: string) => {
    message = value;
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      message = '';
      timeoutId = null;
    }, 2000);
  };

  const copyToClipboard = async (value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setMessage(`${label} copied`);
    } catch (error) {
      console.error(`Failed to copy ${label}`, error);
      setMessage(`Unable to copy ${label}`);
    }
  };
</script>

<dialog id={id} class="rounded-lg border border-slate-700 bg-slate-900/95 p-0 text-left text-sm">
  <form method="dialog" class="flex h-[28rem] w-[32rem] flex-col overflow-hidden">
    <header class="border-b border-slate-800 px-4 py-3 text-base font-semibold">Share & Export</header>

    <section class="flex-1 space-y-4 overflow-y-auto px-4 py-4">
      {#if viewerUrl}
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-medium text-slate-200">Viewer Link</span>
            <button
              type="button"
              class="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 transition hover:border-pink-500 hover:text-pink-200"
              on:click={() => copyToClipboard(viewerUrl, 'Viewer link')}
            >
              Copy
            </button>
          </div>
          <input
            class="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-300"
            type="text"
            readonly
            value={viewerUrl}
          />
          <p class="text-xs text-slate-500">
            Anyone with this link can view the current roster snapshot.
          </p>
        </div>
      {/if}

      {#if adminUrl}
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-medium text-slate-200">Admin Link</span>
            <button
              type="button"
              class="rounded-md border border-red-500/40 px-2 py-1 text-xs text-red-200 transition hover:border-red-400 hover:text-red-100"
              on:click={() => copyToClipboard(adminUrl, 'Admin link')}
            >
              Copy
            </button>
          </div>
          <input
            class="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-300"
            type="text"
            readonly
            value={adminUrl}
          />
          <p class="text-xs text-red-300">
            Keep this private. Anyone who opens it gains edit access after the first load.
          </p>
        </div>
      {:else if canEdit}
        <p class="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Generate an admin link by making a change or refreshing once edit mode is active.
        </p>
      {/if}

      {#if shareCode}
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-medium text-slate-200">Share Code</span>
            <button
              type="button"
              class="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 transition hover:border-pink-500 hover:text-pink-200"
              on:click={() => copyToClipboard(shareCode, 'Share code')}
            >
              Copy
            </button>
          </div>
          <textarea
            class="h-20 w-full resize-none rounded-md border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-300"
            readonly
          >{shareCode}</textarea>
          <p class="text-xs text-slate-500">
            The compressed payload stored in the link. Paste this back into <code>?share=</code> to
            restore manually.
          </p>
        </div>
      {/if}

      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="font-medium text-slate-200">Roster JSON</span>
          <button
            type="button"
            class="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 transition hover:border-pink-500 hover:text-pink-200"
            on:click={() => copyToClipboard(content, 'Roster JSON')}
          >
            Copy
          </button>
        </div>
        <textarea class="h-32 w-full resize-none rounded-md border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200" readonly>{content}</textarea>
      </div>
    </section>

    {#if message}
      <div class="border-t border-slate-800 bg-slate-900 px-4 py-2 text-xs text-slate-400">
        {message}
      </div>
    {/if}

    <footer class="flex justify-end gap-2 border-t border-slate-800 px-4 py-3">
      <button class="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition hover:border-slate-600">
        Close
      </button>
    </footer>
  </form>
</dialog>
