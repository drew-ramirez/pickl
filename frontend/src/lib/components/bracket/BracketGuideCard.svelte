<script lang="ts">
	import { bracket } from '$lib/stores/bracket';
</script>

<div class="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
	<h3 class="mb-2 text-sm font-semibold">Next steps</h3>
	<ul class="list-disc space-y-1 pl-4 text-sm text-white/70">
		<li>Export the bracket state from the store for overlays or persistence.</li>
		<li>Replace sample teams with your Draft Board seeds and logos.</li>
		<li>Enter scores; downstream matches resolve automatically.</li>
		{#if $bracket.format === 'swiss'}
			<li>Report all pairings to auto-advance to the next Swiss round.</li>
		{/if}
	</ul>
</div>
