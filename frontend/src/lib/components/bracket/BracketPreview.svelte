<script lang="ts">
	import { columns, bracket } from '$lib/stores/bracket';
	import RoundColumn from './RoundColumn.svelte';

	/**
	 * Our store’s $columns may or may not set a `lane` for each column.
	 * - single: often no lane then treat everything as one lane
	 * - double: expect lanes: 'upper' | 'lower' | 'finals'
	 */
	$: isDouble = $bracket.format === 'double';

	$: uppers = isDouble ? $columns.filter((c) => c.lane === 'upper') : $columns;

	$: lowers = isDouble ? $columns.filter((c) => c.lane === 'lower') : [];

	$: finals = isDouble ? $columns.filter((c) => c.lane === 'finals') : [];
</script>

<div class="overflow-x-auto rounded-2xl border border-white/5 bg-white/[0.02] p-4">
	<div class="min-w-full space-y-10">
		<!-- SINGLE or UPPER ROW -->
		<div class="flex items-start gap-6">
			{#each uppers as col, idx}
				<RoundColumn
					title={col.title}
					matches={col.matches}
					roundIndex={idx}
					lane={isDouble ? 'upper' : undefined}
				/>
			{/each}

			<!-- FINALS (double only) -->
			{#if finals.length}
				<div class="ml-8 self-center">
					{#each finals as col, fIdx}
						<RoundColumn title={col.title} matches={col.matches} roundIndex={fIdx} lane="finals" />
					{/each}
				</div>
			{/if}
		</div>

		<!-- LOWER ROW (double only) -->
		{#if lowers.length}
			<div class="flex items-start gap-6">
				{#each lowers as col, idx}
					<RoundColumn
						title={col.title}
						matches={col.matches}
						roundIndex={idx}
						lane="lower"
						laneTopPad={8}
					/>
				{/each}
			</div>
		{/if}
	</div>

	{#if $bracket.format === 'swiss'}
		<div class="mt-3 text-xs text-white/60">
			Swiss Round {$bracket.swiss?.round} / {$bracket.swiss?.maxRounds}
		</div>
	{/if}
</div>
