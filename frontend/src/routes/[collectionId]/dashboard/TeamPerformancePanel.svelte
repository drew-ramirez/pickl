<script lang="ts">
	import PlayerAvatar from '$lib/components/icons/PlayerAvatar.svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import {
		compactMetricValue,
		getHeadToHeadTeams,
		getSideComparisonCards,
		hasSignature,
		impactDamageLabel,
		impactKdaLabel,
		impactLineLabel,
		metricOrDash,
		rosterForTeam,
		sideShortLabel,
		teamLabel,
		teamPerformanceDescription,
		teamSelectionKey,
		type TeamSummary
	} from './dashboard-helpers';

	const props = $props<{
		teamSummaries: TeamSummary[];
		showTournamentLabels: boolean;
		selectedTeamKey: string | null;
		onSelectTeam: (key: string) => void;
	}>();

	const description = $derived(teamPerformanceDescription(props.teamSummaries));
	const headToHeadTeams = $derived(
		getHeadToHeadTeams(props.teamSummaries, props.showTournamentLabels)
	);
	const sideComparisonCards = $derived(getSideComparisonCards(headToHeadTeams));
	const selectedTeam = $derived.by(() =>
		props.teamSummaries.length >= 3
			? (props.teamSummaries.find(
					(team: TeamSummary) => teamSelectionKey(team) === props.selectedTeamKey
				) ?? props.teamSummaries[0])
			: null
	);

	const isSelectedTeam = (team: TeamSummary) =>
		Boolean(selectedTeam && teamSelectionKey(selectedTeam) === teamSelectionKey(team));
</script>

<Panel title="Team Performance" {description} accent="blue" bodyClass="p-5">
	{#if props.teamSummaries.length}
		{#if props.teamSummaries.length === 2}
			{@const leftTeam = headToHeadTeams[0]}
			{@const rightTeam = headToHeadTeams[1]}
			{#if leftTeam && rightTeam}
				<div class="space-y-4">
					<div class="grid gap-3 md:grid-cols-2">
						<div class="rounded-[8px] bg-[rgba(19,165,255,0.055)] p-4">
							<p class="text-xs font-semibold text-[var(--color-info)]">
								{teamLabel(leftTeam, props.showTournamentLabels)}
							</p>
							<p class="mt-2 text-2xl font-semibold tracking-tight text-white">
								{leftTeam.winRate}
							</p>
							<p class="mt-1 text-sm font-semibold text-[var(--text-muted)]">
								Record {leftTeam.record}
							</p>
						</div>
						<div class="rounded-[8px] bg-[rgba(255,0,72,0.045)] p-4 lg:text-right">
							<p class="text-xs font-semibold text-[var(--color-danger)]">
								{teamLabel(rightTeam, props.showTournamentLabels)}
							</p>
							<p class="mt-2 text-2xl font-semibold tracking-tight text-white">
								{rightTeam.winRate}
							</p>
							<p class="mt-1 text-sm font-semibold text-[var(--text-muted)]">
								Record {rightTeam.record}
							</p>
						</div>
					</div>

					<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
						{#each sideComparisonCards as card}
							<article class="rounded-[8px] bg-black/18 p-3">
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">{card.label}</p>
								<div
									class="mt-3 grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] items-stretch gap-3"
								>
									<div
										class={`min-w-0 rounded-[6px] border-l-2 px-3 py-2 ${
											card.leader === 'left'
												? 'border-[var(--color-info)] bg-[rgba(19,165,255,0.06)]'
												: 'border-transparent bg-black/12'
										}`}
									>
										<p class="truncate text-[11px] font-semibold text-[var(--color-info)]">
											{sideShortLabel(leftTeam, props.showTournamentLabels)}
										</p>
										<p class="mt-1 truncate text-base font-semibold text-white">{card.left}</p>
									</div>
									<div class="bg-[var(--border-default)]" aria-hidden="true"></div>
									<div
										class={`min-w-0 rounded-[6px] border-r-2 px-3 py-2 text-right ${
											card.leader === 'right'
												? 'border-[var(--color-danger)] bg-[rgba(255,0,72,0.055)]'
												: 'border-transparent bg-black/12'
										}`}
									>
										<p class="truncate text-[11px] font-semibold text-[var(--color-danger)]">
											{sideShortLabel(rightTeam, props.showTournamentLabels)}
										</p>
										<p class="mt-1 truncate text-base font-semibold text-white">{card.right}</p>
									</div>
								</div>
							</article>
						{/each}
					</div>

					<div class="grid gap-3 md:grid-cols-2">
						{#each [leftTeam, rightTeam] as team, sideIndex}
							{@const impact = team.topPerformers[0]}
							<div class="rounded-[8px] bg-black/18 p-3">
								<p
									class={`text-[11px] font-semibold ${
										sideIndex === 0 ? 'text-[var(--color-info)]' : 'text-[var(--color-danger)]'
									}`}
								>
									{sideShortLabel(team, props.showTournamentLabels)} MVP
								</p>
								{#if impact}
									<div class="mt-2 flex min-w-0 items-center gap-2">
										<PlayerAvatar
											player={impact.name}
											class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
											placeholderClass="text-[0.6rem]"
											imageClass="object-cover"
										/>
										<p class="min-w-0 truncate text-sm font-semibold text-white">
											{impactLineLabel(impact, true)}
										</p>
									</div>
								{:else}
									<p class="mt-2 text-sm text-[var(--text-muted)]">No MVP yet</p>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			{/if}
		{:else}
			<div class="space-y-4">
				<div
					class="hidden overflow-x-auto rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-card)] md:block"
				>
					<table class="ui-table min-w-[980px]">
						<thead>
							<tr>
								<th class="w-14">Rank</th>
								<th>Team</th>
								<th class="w-20">Record</th>
								<th class="w-24">Win Rate</th>
								<th class="w-16">KDA</th>
								<th class="w-20">Gold</th>
								<th class="w-24">Damage</th>
								<th class="w-24">Objectives</th>
								<th>MVP</th>
							</tr>
						</thead>
						<tbody>
							{#each props.teamSummaries as team, index}
								{@const impact = team.topPerformers[0]}
								{@const selected = isSelectedTeam(team)}
								<tr class="h-16 transition hover:bg-[rgba(19,165,255,0.045)]">
									<td class="w-14 text-[var(--text-subtle)]">#{index + 1}</td>
									<th class="font-semibold text-white" style="padding:0">
										<button
											type="button"
											class={`flex h-16 w-full min-w-0 cursor-pointer items-center px-4 text-left font-semibold transition hover:bg-[rgba(19,165,255,0.08)] hover:text-[var(--color-info)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-focus)] ${
												selected
													? 'bg-[rgba(19,165,255,0.11)] text-[var(--color-info)]'
													: 'text-white'
											}`}
											aria-pressed={selected}
											aria-label={`Show MVP details for ${teamLabel(team, props.showTournamentLabels)}`}
											onclick={() => props.onSelectTeam(teamSelectionKey(team))}
										>
											<span class="truncate">{teamLabel(team, props.showTournamentLabels)}</span>
										</button>
									</th>
									<td class="w-20 font-semibold text-white">{team.record}</td>
									<td class="w-24">{team.winRate}</td>
									<td class="w-16">{team.kda}</td>
									<td class="w-20">{compactMetricValue(team.avgGold)}</td>
									<td class="w-24">{compactMetricValue(team.damagePerGame)}</td>
									<td class="w-24">
										{compactMetricValue(team.objectiveControlPerGame ?? team.towersPerGame)}
									</td>
									<td>
										{#if impact}
											<p class="min-w-0 truncate text-sm">
												<span class="font-semibold text-white">{impact.name}</span>
												<span class="text-[var(--text-muted)]">
													| {impactDamageLabel(impact)} | {impactKdaLabel(impact)}
												</span>
											</p>
										{:else}
											<span class="text-sm text-[var(--text-muted)]">No MVP yet</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>

				<div class="grid gap-3 md:hidden">
					{#each props.teamSummaries as team, index}
						{@const impact = team.topPerformers[0]}
						{@const selected = isSelectedTeam(team)}
						<section
							class={`rounded-[8px] border bg-[var(--surface-card)] p-3 ${
								selected ? 'border-[rgba(19,165,255,0.38)]' : 'border-[var(--border-default)]'
							}`}
							aria-labelledby={`team-performance-${index}`}
						>
							<div class="flex min-w-0 items-start justify-between gap-3">
								<div class="min-w-0">
									<p class="text-xs font-semibold text-[var(--text-subtle)]">#{index + 1}</p>
									<h3 id={`team-performance-${index}`} class="mt-0.5">
										<button
											type="button"
											class={`max-w-full truncate rounded-[4px] text-left text-base font-semibold hover:text-[var(--color-info)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
												selected ? 'text-[var(--color-info)]' : 'text-white'
											}`}
											aria-pressed={selected}
											aria-label={`Show MVP details for ${teamLabel(team, props.showTournamentLabels)}`}
											onclick={() => props.onSelectTeam(teamSelectionKey(team))}
										>
											{teamLabel(team, props.showTournamentLabels)}
										</button>
									</h3>
								</div>
								<div class="flex shrink-0 flex-col items-end gap-1">
									<span class="status-chip">Record {team.record}</span>
									<span class="status-chip">{team.winRate}</span>
								</div>
							</div>

							<div class="mt-3 grid grid-cols-4 gap-2 text-xs">
								<div>
									<p class="font-semibold text-[var(--text-subtle)]">KDA</p>
									<p class="mt-0.5 font-semibold text-white">{team.kda}</p>
								</div>
								<div>
									<p class="font-semibold text-[var(--text-subtle)]">Gold</p>
									<p class="mt-0.5 font-semibold text-white">
										{compactMetricValue(team.avgGold)}
									</p>
								</div>
								<div>
									<p class="font-semibold text-[var(--text-subtle)]">Damage</p>
									<p class="mt-0.5 font-semibold text-white">
										{compactMetricValue(team.damagePerGame)}
									</p>
								</div>
								<div>
									<p class="font-semibold text-[var(--text-subtle)]">Obj</p>
									<p class="mt-0.5 font-semibold text-white">
										{compactMetricValue(team.objectiveControlPerGame ?? team.towersPerGame)}
									</p>
								</div>
							</div>

							<div class="mt-3 border-t border-[var(--border-default)] pt-3">
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">MVP</p>
								{#if impact}
									<div class="mt-2 flex min-w-0 items-center gap-2">
										<PlayerAvatar
											player={impact.name}
											class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
											placeholderClass="text-[0.6rem]"
											imageClass="object-cover"
										/>
										<p class="min-w-0 truncate text-sm text-white">
											{impactLineLabel(impact)}
										</p>
									</div>
								{:else}
									<p class="mt-2 text-sm text-[var(--text-muted)]">No MVP yet</p>
								{/if}
							</div>
						</section>
					{/each}
				</div>

				{#if selectedTeam}
					{@const selectedRoster = rosterForTeam(selectedTeam)}
					<section class="rounded-[8px] bg-black/18 p-3" aria-labelledby="selected-team-roster">
						<div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
							<div>
								<p class="text-[11px] font-semibold text-[var(--text-subtle)]">Selected team</p>
								<h3 id="selected-team-roster" class="mt-0.5 text-base font-semibold text-white">
									{teamLabel(selectedTeam, props.showTournamentLabels)}
								</h3>
							</div>
							<span class="status-chip w-fit">
								{selectedTeam.winRate} WR | {selectedTeam.record}
							</span>
						</div>

						<div class="scrollbar-theme mt-3 max-h-[28rem] overflow-auto rounded-[6px] bg-black/16">
							{#if selectedRoster.length}
								<table class="ui-table min-w-[880px] table-fixed">
									<colgroup>
										<col class="w-44" />
										<col class="w-16" />
										<col class="w-20" />
										<col class="w-16" />
										<col class="w-20" />
										<col class="w-20" />
										<col class="w-20" />
										<col class="w-20" />
										<col class="w-40" />
									</colgroup>
									<thead>
										<tr>
											<th>Player</th>
											<th>Games</th>
											<th>DMG%</th>
											<th>KDA</th>
											<th>DMG/G</th>
											<th>OBJ/G</th>
											<th>VSN/G</th>
											<th>WRD/G</th>
											<th>Signature</th>
										</tr>
									</thead>
									<tbody>
										{#each selectedRoster as member, index}
											<tr class="h-14 transition hover:bg-[rgba(19,165,255,0.045)]">
												<th class="font-semibold text-white">
													<div class="flex min-w-0 items-center gap-2">
														<span class="w-5 shrink-0 text-xs text-[var(--text-subtle)]">
															#{index + 1}
														</span>
														<PlayerAvatar
															player={member.name}
															class="h-7 w-7 shrink-0 border-[rgba(19,165,255,0.28)] bg-[var(--surface-panel-strong)]"
															placeholderClass="text-[0.6rem]"
															imageClass="object-cover"
														/>
														<span class="truncate text-sm">{member.name}</span>
													</div>
												</th>
												<td>{member.games || '--'}</td>
												<td class="font-semibold text-white">{member.damageShare}</td>
												<td>{member.kda}</td>
												<td>{metricOrDash(member.damagePerGame)}</td>
												<td>{metricOrDash(member.objectiveDamagePerGame)}</td>
												<td>{metricOrDash(member.visionScorePerGame)}</td>
												<td>{metricOrDash(member.wardsPerGame)}</td>
												<td>
													{#if hasSignature(member.signatureChampion)}
														<div class="flex min-w-0 items-center gap-2">
															<ChampionIcon
																champion={member.signatureChampion}
																class="h-7 w-7 shrink-0 border-[var(--border-default)] bg-[var(--surface-panel-strong)]"
																imageClass="object-cover"
																placeholderClass="text-[0.6rem]"
																alt={`${member.signatureChampion} signature champion`}
															/>
															<span
																class="truncate text-sm font-semibold text-[var(--text-default)]"
															>
																{member.signatureChampion}
															</span>
														</div>
													{:else}
														<span class="text-sm text-[var(--text-muted)]">--</span>
													{/if}
												</td>
											</tr>
										{/each}
									</tbody>
								</table>
							{:else}
								<p class="px-3 py-2 text-sm text-[var(--text-muted)]">
									Player contributions will appear after more matches.
								</p>
							{/if}
						</div>
					</section>
				{/if}
			</div>
		{/if}
	{:else}
		<EmptyState
			title="No team summaries yet"
			description="Add more matches to show team summaries and top contributors."
		/>
	{/if}
</Panel>
