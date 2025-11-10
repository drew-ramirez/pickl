<script lang="ts">
	import { bracket, resolved } from '$lib/stores/bracket';
	import {
		columnStates,
		resetCollapsedColumns,
		setColumnCollapsed,
		visibleColumns
	} from '$lib/stores/bracket-ui';

	import RoundColumn from './RoundColumn.svelte';
	import SwissBucketColumn from './SwissBucketColumn.svelte';
	import SwissSummaryColumn from './SwissSummaryColumn.svelte';
	import ConnectorOverlay from './ConnectorOverlay.svelte';
	import { buildSwissColumns, type SwissColumn } from '$lib/utils/swissLayout';

	export let editable = true;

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
	let swissColumns: SwissColumn[] = [];
	$: swissColumns = isSwiss ? buildSwissColumns($bracket.teams.length, $bracket.swiss) : [];
	$: swissMatches = isSwiss
		? swissColumns.flatMap((col) => col.groups.flatMap((grp) => grp.matches))
		: [];

	const nameTeam = (teamId: string) => $resolved.nameOf({ teamId }) ?? teamId;

	$: swissAdvancedTeams =
		isSwiss && $bracket.swiss?.advanced ? $bracket.swiss.advanced.map((id) => nameTeam(id)) : [];
	$: swissEliminatedTeams =
		isSwiss && $bracket.swiss?.eliminated
			? $bracket.swiss.eliminated.map((id) => nameTeam(id))
			: [];

	$: collapsed = $columnStates.filter((c) => c.collapsed);
	$: hasCollapsed = collapsed.length > 0;
	$: columnGroups = isDouble ? [...uppers, ...finals, ...lowers] : uppers;
	$: visibleMatches = columnGroups.flatMap((c) => c.matches);
</script>

<div class="overflow-x-auto rounded-2xl border border-white/5 bg-white/[0.02] p-4">
	<div class="min-w-full">
		{#if isSwiss}
			<div class="relative min-w-max">
				{#if swissMatches.length}
					<ConnectorOverlay matches={swissMatches} />
				{/if}

				<div
					class="flex min-w-max items-start gap-1.5 px-2 pt-2 pb-3 lg:gap-2 lg:px-2.5 2xl:gap-2.5"
				>
					{#each swissColumns as col}
						<section
							class="flex h-full w-[172px] flex-none flex-col gap-1.5 lg:w-[184px] lg:gap-2 xl:w-[196px] 2xl:w-[208px]"
							aria-label={`Round ${col.round}`}
							role="list"
						>
							<header
								class="sticky top-0 z-20 -mx-0.5 flex h-6 items-center justify-center rounded-md bg-black/55 px-1.5 text-[10px] font-semibold tracking-[0.16em] text-white/60 uppercase shadow-[0_1px_0_rgba(255,255,255,0.03)] backdrop-blur-sm md:mx-0"
							>
								Round {col.round}
							</header>

							<div class="flex flex-col gap-1.5 lg:gap-2">
								{#each col.groups as grp}
									<SwissBucketColumn
										title={grp.title}
										status={grp.status}
										matches={grp.matches}
										ariaLabel={`Round ${col.round}, record ${grp.record}`}
										{editable}
									/>
								{/each}
							</div>
						</section>
					{/each}

					<aside
						class="sticky top-2 hidden h-fit w-[164px] flex-none flex-col gap-1.5 self-start lg:flex xl:w-[180px] 2xl:w-[192px]"
					>
						<SwissSummaryColumn
							title="ADVANCES"
							subtitle="Top eight seeds"
							teams={swissAdvancedTeams.slice(0, 8)}
							accent="advances"
						/>
						<SwissSummaryColumn
							title="ELIMINATED"
							subtitle="Swiss exit"
							teams={swissEliminatedTeams}
							accent="eliminated"
						/>
					</aside>
				</div>
			</div>
		{:else}
			<!-- legacy single/double layout (unchanged) -->
			<div class="relative">
				{#if visibleMatches.length}
					<ConnectorOverlay matches={visibleMatches} />
				{/if}

				{#if hasCollapsed}
					<div class="mb-4 flex flex-wrap items-center gap-2 px-0.5">
						<span class="text-[11px] tracking-wide text-white/40 uppercase">Collapsed rounds</span>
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
							{editable}
						/>
					{/each}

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
									{editable}
								/>
							{/each}
						</div>
					{/if}
				</div>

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
								{editable}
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
