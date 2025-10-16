<script lang="ts">
	import { columns, bracket } from '$lib/stores/bracket';
	import RoundColumn from './RoundColumn.svelte';
	import { buildSwissColumns } from '$lib/utils/swissLayout';

	// format flags
	$: isSingle = $bracket.format === 'single';
	$: isDouble = $bracket.format === 'double';
	$: isSwiss = $bracket.format === 'swiss';

	// team count + compact rule for single/double
	$: teamCount = $bracket.teams.length;
	$: compactSD = (isSingle && teamCount > 16) || (isDouble && teamCount > 8);

	// existing columns usage for single/double
	$: uppers = isDouble ? $columns.filter((c) => c.lane === 'upper') : $columns;
	$: lowers = isDouble ? $columns.filter((c) => c.lane === 'lower') : [];
	$: finals = isDouble ? $columns.filter((c) => c.lane === 'finals') : [];

	// swiss columns (rounds = columns, buckets stacked)
	$: swissRoundCols = isSwiss ? buildSwissColumns($bracket.teams.length, $bracket.swiss) : [];
</script>

<div class="overflow-x-auto rounded-2xl border border-white/5 bg-white/[0.02] p-4">
	<div class="min-w-full space-y-10">
		{#if isSwiss}
			<!-- SWISS: rounds are columns; buckets stacked top→bottom -->
			<div class="flex items-start gap-6">
				{#each swissRoundCols as col}
					<div class="flex flex-col justify-start gap-6">
						{#each col.groups as grp}
							<div class="flex flex-col">
								<RoundColumn
									title={grp.title}
									matches={grp.matches}
									roundIndex={0}
									laneTopPad={0}
									compact={true}
								/>
							</div>
						{/each}
					</div>
				{/each}
			</div>
		{:else}
			<!-- SINGLE or UPPER ROW -->
			<div class="flex items-start gap-6">
				{#each uppers as col, idx}
					<RoundColumn
						title={col.title}
						matches={col.matches}
						roundIndex={idx}
						lane={isDouble ? 'upper' : undefined}
						compact={compactSD}
					/>
				{/each}

				<!-- FINALS (double only) -->
				{#if finals.length}
					<div class="ml-8 self-center">
						{#each finals as col, fIdx}
							<RoundColumn
								title={col.title}
								matches={col.matches}
								roundIndex={fIdx}
								lane="finals"
								compact={compactSD}
							/>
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
							compact={compactSD}
						/>
					{/each}
				</div>
			{/if}
		{/if}
	</div>

	{#if $bracket.format === 'swiss'}
		<div class="mt-3 text-xs text-white/60">
			Swiss Round {$bracket.swiss?.round} / {$bracket.swiss?.maxRounds}
		</div>
	{/if}
</div>
