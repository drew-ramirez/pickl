<script lang="ts">
  export let id = 'export-modal';
  export let content = '';
</script>

<dialog id={id} class="rounded-lg border border-slate-700 bg-slate-900/95 p-0 text-left">
  <form method="dialog" class="flex h-96 w-[32rem] flex-col">
    <header class="border-b border-slate-800 px-4 py-3 text-lg font-semibold">Export Teams</header>
    <textarea class="flex-1 bg-transparent px-4 py-3 font-mono text-xs text-slate-200" readonly>{content}</textarea>
    <div class="flex justify-end gap-2 border-t border-slate-800 px-4 py-3">
      <button class="rounded-md border border-slate-700 px-3 py-1.5 text-sm">Close</button>
    </div>
  </form>
</dialog>
