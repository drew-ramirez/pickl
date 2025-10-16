<script lang="ts">
	import { bracket } from '$lib/stores/bracket';
	import {
		columnStates,
		resetCollapsedColumns,
		setColumnCollapsed,
		visibleColumns
	} from '$lib/stores/bracket-ui';
	import RoundColumn from './RoundColumn.svelte';
	import ConnectorOverlay from './ConnectorOverlay.svelte';
	import { buildSwissColumns } from '$lib/utils/swissLayout';

	// format flags
	$: isSingle = $bracket.format === 'single';
	$: isDouble = $bracket.format === 'double';
	$: isSwiss = $bracket.format === 'swiss';

	// team count + compact rule for single/double
	$: teamCount = $bracket.teams.length;
	$: compactSD = (isSingle && teamCount > 16) || (isDouble && teamCount > 8);

	// existing columns usage for single/double
	$: visCols = $visibleColumns;
	$: uppers = isDouble ? visCols.filter((c) => c.lane === 'upper') : visCols;
	$: lowers = isDouble ? visCols.filter((c) => c.lane === 'lower') : [];
	$: finals = isDouble ? visCols.filter((c) => c.lane === 'finals') : [];

	// swiss columns (rounds = columns, buckets stacked)
	$: swissRoundCols = isSwiss ? buildSwissColumns($bracket.teams.length, $bracket.swiss) : [];

	$: collapsed = $columnStates.filter((c) => c.collapsed);
	$: hasCollapsed = collapsed.length > 0;
	$: columnGroups = isDouble ? [...uppers, ...finals, ...lowers] : uppers;
	$: visibleMatches = columnGroups.flatMap((c) => c.matches);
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
			<div class="relative">
				{#if visibleMatches.length}
					<ConnectorOverlay matches={visibleMatches} />
				{/if}

				{#if hasCollapsed}
					<div class="mb-4 flex flex-wrap items-center gap-2 px-0.5">
						<span class="text-[11px] uppercase tracking-wide text-white/40">Collapsed rounds</span>
						{#each collapsed as col}
							<button
								type="button"
								class="rounded-md bg-white/[0.06] px-2 py-1 text-xs text-white/70 transition hover:bg-white/[0.12]"
								on:click={() => setColumnCollapsed(col.key, false)}
							>
								{col.title}
							</button>
						{/each}
						<button
							type="button"
							class="rounded-md px-2 py-1 text-xs text-white/50 hover:bg-white/[0.08] hover:text-white"
							on:click={resetCollapsedColumns}
						>
							Restore all
						</button>
					</div>
				{/if}

				<!-- SINGLE or UPPER ROW -->
				<div class="flex items-start gap-6">
					{#each uppers as col}
						<RoundColumn
							title={col.title}
							matches={col.matches}
							roundIndex={col.alignIndex}
							alignIndex={col.alignIndex}
							lane={isDouble ? 'upper' : undefined}
							compact={compactSD}
							on:collapse={() => setColumnCollapsed(col.key, true)}
						/>
					{/each}

					<!-- FINALS (double only) -->
					{#if finals.length}
						<div class="ml-8 self-center">
							{#each finals as col}
								<RoundColumn
									title={col.title}
									matches={col.matches}
									roundIndex={col.alignIndex}
									alignIndex={col.alignIndex}
									lane="finals"
									compact={compactSD}
									on:collapse={() => setColumnCollapsed(col.key, true)}
								/>
							{/each}
						</div>
					{/if}
				</div>

				<!-- LOWER ROW (double only) -->
				{#if lowers.length}
					<div class="flex items-start gap-6">
						{#each lowers as col}
							<RoundColumn
								title={col.title}
								matches={col.matches}
								roundIndex={col.alignIndex}
								alignIndex={col.alignIndex}
								lane="lower"
								laneTopPad={8}
								compact={compactSD}
								on:collapse={() => setColumnCollapsed(col.key, true)}
							/>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</div>

	{#if $bracket.format === 'swiss'}
		<div class="mt-3 text-xs text-white/60">
			Swiss Round {$bracket.swiss?.round} / {$bracket.swiss?.maxRounds}
		</div>
	{/if}
</div>
