<script lang="ts">
	const props = $props<{ data: Record<string, unknown> }>();
</script>

<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
	<header class="mb-4 space-y-1">
		<p class="text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase">Upload</p>
		<h1 class="text-xl font-semibold text-slate-50">Edit (coming soon)</h1>
		<p class="text-sm text-slate-400">Select a game to edit and re-save its stats.</p>
	</header>
	<p class="text-sm text-slate-500">
		This page will let you load an existing game, adjust stats, and save updates. Navigation is in place
		now; functionality will be added next.
	</p>
</section>
