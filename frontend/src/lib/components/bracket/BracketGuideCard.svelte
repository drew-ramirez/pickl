<script lang="ts">
	import { bracket } from '$lib/stores/bracket';
</script>

<div class="rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-4">
	<h3 class="mb-2 text-sm font-semibold text-[var(--text-default)]">Next steps</h3>
	<ul class="list-disc space-y-1 pl-4 text-sm text-[var(--text-muted)]">
		<li>Choose the tournament format and team count.</li>
		<li>Adjust round rules before publishing the bracket.</li>
		<li>Save live results after scores are final.</li>
		{#if $bracket.format === 'swiss'}
			<li>Report all pairings to auto-advance to the next Swiss round.</li>
		{/if}
	</ul>
</div>
