<script lang="ts">
	import TeamCard from '$lib/components/TeamCard.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import type { Player, Role } from '$lib/types/player';
	import {
		assignedCount,
		canonicalRank,
		captainOf,
		rankBadgeClasses,
		rankFilterOptions,
		type RankFilter
	} from '$lib/utils/draft-page';
	import { toOpggMultiUrl, toOpggUrl } from '$lib/utils/riot-links';
	import { coreRoles, type Team } from '$lib/utils/teams';

	type DraftSettingsSubset = {
		searchTerm: string;
		roleFilter: Role | 'All';
	};

	const props = $props<{
		teams: Team[];
		players: Player[];
		settings: DraftSettingsSubset;
		canEdit: boolean;
		canSaveTournament: boolean;
		rankSelected: RankFilter;
		onAddTeam: () => void;
		onRemoveLastTeam: () => void;
		onRemoveTeam: (index: number) => void;
		onAutoBalance: () => void;
		onReset: () => void;
		onSave: () => void;
		onAssign: (teamIndex: number, role: Role, player: Player | null) => void;
		onSearchChange: (value: string) => void;
		onRoleChange: (role: Role | 'All') => void;
		onRankChange: (rank: RankFilter) => void;
		onDragStart: (player: Player, event: DragEvent) => void;
	}>();

	const teams = $derived(props.teams);
	const players = $derived(props.players);
	const settings = $derived(props.settings);
	const canEdit = $derived(props.canEdit);
	const canSaveTournament = $derived(props.canSaveTournament);
	const rankSelected = $derived(props.rankSelected);
	const displayPlayers = $derived(
		rankSelected === 'All'
			? players
			: players.filter(
					(player: Player) => canonicalRank(player.peakRank ?? player.lastRank) === rankSelected
				)
	);

	function handleRoleChange(event: Event) {
		props.onRoleChange((event.target as HTMLSelectElement).value as Role | 'All');
	}

	function handleRankChange(event: Event) {
		const value = (event.target as HTMLSelectElement).value as RankFilter;
		props.onRankChange(rankFilterOptions.includes(value) ? value : 'All');
	}

	function handleSearchInput(event: Event) {
		props.onSearchChange((event.target as HTMLInputElement).value);
	}
</script>

<div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
	<section class="min-w-0 space-y-4">
		<div class="flex flex-wrap items-end justify-between gap-3">
			<div>
				<p class="text-xs font-semibold text-[var(--color-accent)]">Draft board</p>
			</div>

			<div class="flex flex-wrap items-center justify-end gap-2">
				<div class="flex flex-wrap items-center gap-2 rounded-[8px] bg-black/20 p-1">
					<button
						type="button"
						class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(156,106,255,0.34)] bg-[var(--color-accent)] px-3 text-xs font-bold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
						onclick={props.onAddTeam}
						disabled={!canEdit}
						title={canEdit ? 'Add team' : 'Sign in as collection admin to edit teams'}
					>
						Add Team
					</button>
					<button
						type="button"
						class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-white/70 transition hover:border-[var(--color-accent)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
						onclick={props.onRemoveLastTeam}
						disabled={!canEdit || teams.length <= 1}
						title={canEdit ? 'Remove last team' : 'Sign in as collection admin to edit teams'}
					>
						Remove Last
					</button>
					<button
						type="button"
						class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-white/70 transition hover:border-[var(--color-accent)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
						onclick={props.onAutoBalance}
						disabled={!canEdit || teams.length === 0}
					>
						Auto-Balance
					</button>
					<button
						type="button"
						class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(255,0,72,0.28)] bg-black/30 px-3 text-xs font-semibold text-white/58 transition hover:border-[var(--color-danger)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
						onclick={props.onReset}
						disabled={!canEdit}
					>
						Reset
					</button>
					<button
						type="button"
						class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(0,255,89,0.28)] bg-[rgba(0,255,89,0.1)] px-3 text-xs font-semibold text-white/72 transition hover:border-[rgba(0,255,89,0.5)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
						onclick={props.onSave}
						disabled={!canSaveTournament}
						title={canSaveTournament
							? 'Save drafted teams as a tournament'
							: 'Fill every team slot to save'}
					>
						Save
					</button>
				</div>
			</div>
		</div>

		<section class="grid auto-rows-fr grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
			{#each teams as team, index}
				{@const captain = captainOf(team)}
				{@const multiSearchUrl = toOpggMultiUrl(team)}
				<article
					class="surface-card flex min-h-[14rem] flex-col p-3 transition hover:border-[rgba(156,106,255,0.42)]"
				>
					<header class="mb-3 flex items-start justify-between gap-3">
						<div class="min-w-0">
							<div class="flex items-center gap-2">
								<h2 class="truncate text-sm font-semibold text-white">{team.name}</h2>
								<span class="text-[11px] font-semibold text-white/38">
									{assignedCount(team)}/{coreRoles.length}
								</span>
							</div>
							<p class="mt-1 truncate text-xs text-[var(--text-muted)]">
								Captain:
								<span class="font-semibold text-[var(--color-accent-soft)]">
									{#if captain}
										{captain.twitchUsername || captain.riotId}
									{:else}
										Unassigned
									{/if}
								</span>
							</p>
						</div>

						<div class="flex shrink-0 items-center gap-1">
							{#if multiSearchUrl}
								<a
									class="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] text-white/70 hover:border-[var(--color-accent)] hover:text-white"
									href={multiSearchUrl}
									target="_blank"
									rel="noopener noreferrer"
									aria-label="Open OP.GG multi-search for {team.name}"
									draggable="false"
									onmousedown={(event) => event.stopPropagation()}
									onclick={(event) => event.stopPropagation()}
									ondragstart={(event) => event.stopPropagation()}
								>
									<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
										<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
										<path
											d="M20 20L16.65 16.65"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
										/>
									</svg>
								</a>
							{:else}
								<span
									class="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--border-default)] bg-black/35 text-white/25"
								>
									<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
										<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
										<path
											d="M20 20L16.65 16.65"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
										/>
									</svg>
								</span>
							{/if}

							<button
								type="button"
								class="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[rgba(255,0,72,0.22)] bg-black/30 text-white/42 transition hover:border-[var(--color-danger)] hover:text-[var(--color-danger)] disabled:cursor-not-allowed disabled:opacity-35"
								onclick={() => props.onRemoveTeam(index)}
								disabled={!canEdit || teams.length <= 1}
								aria-label="Remove {team.name}"
								title="Remove team"
							>
								<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
									<path
										d="M5 12H19"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
									/>
								</svg>
							</button>
						</div>
					</header>

					<TeamCard
						{team}
						compact
						shell={false}
						readOnly={!canEdit}
						assign={(role, player) => props.onAssign(index, role, player)}
					/>
				</article>
			{/each}
		</section>
	</section>

	<aside class="min-w-0 xl:sticky xl:top-24 xl:self-start">
		<Panel
			title="Player Pool"
			description="Filter, drag, and assign players without leaving the board."
			accent="purple"
			bodyClass="p-4"
		>
			<form class="grid gap-3">
				<label class="ui-label">
					Search
					<input
						class="ui-input w-full"
						type="search"
						placeholder="Twitch or Riot ID"
						value={settings.searchTerm}
						oninput={handleSearchInput}
					/>
				</label>

				<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
					<label class="ui-label">
						Primary Role
						<select class="ui-input w-full" value={settings.roleFilter} onchange={handleRoleChange}>
							<option value="All">All Roles</option>
							<option value="Top">Top</option>
							<option value="Jungle">Jungle</option>
							<option value="Middle">Middle</option>
							<option value="Bot">Bot</option>
							<option value="Support">Support</option>
						</select>
					</label>
					<label class="ui-label">
						Rank
						<select class="ui-input w-full" value={rankSelected} onchange={handleRankChange}>
							{#each rankFilterOptions as rank}
								<option value={rank}>{rank === 'All' ? 'All Ranks' : rank}</option>
							{/each}
						</select>
					</label>
				</div>
			</form>

			<div
				class="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-default)] pt-3"
			>
				<span class="text-xs font-semibold text-[var(--text-muted)]">
					{displayPlayers.length} players visible
				</span>
				<span class="text-xs font-semibold text-[var(--color-accent-soft)]">
					Drag to a role slot
				</span>
			</div>

			{#if displayPlayers.length === 0}
				<p class="ui-empty-state mt-4 px-4 py-6">No players match the current filters.</p>
			{:else}
				<ul class="scrollbar-theme mt-4 max-h-[46rem] space-y-2 overflow-y-auto pr-1">
					{#each displayPlayers as player}
						{@const opggUrl = toOpggUrl(player.riotId)}
						<li>
							<button
								type="button"
								class="group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[6px] border border-[rgba(185,185,185,0.16)] bg-black/28 px-3 py-2 text-left transition hover:border-[var(--color-accent)] hover:bg-[rgba(156,106,255,0.08)] focus:outline-none"
								aria-label="Drag {player.twitchUsername || player.riotId}"
								draggable="true"
								ondragstart={(event) => props.onDragStart(player, event)}
							>
								<div class="min-w-0">
									<p class="truncate text-sm font-semibold text-white">
										{player.twitchUsername || player.riotId}
									</p>
									<p class="truncate text-xs text-white/45">{player.riotId}</p>
									<p class="mt-1 truncate text-xs text-[var(--color-accent-soft)]">
										{player.primaryRole}
										{#if player.secondaryRole && player.secondaryRole !== 'N/A'}
											- {player.secondaryRole}
										{/if}
									</p>
								</div>

								<div class="flex shrink-0 flex-col items-end gap-2">
									{#if player.peakRank}
										<span
											class={`rounded-[4px] border bg-black/65 px-1.5 py-[1px] text-[10px] ${rankBadgeClasses(
												player.peakRank
											)}`}
										>
											{player.peakRank}
										</span>
									{/if}
									{#if opggUrl}
										<a
											class="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] text-white/70 hover:border-[var(--color-accent)] hover:text-white"
											href={opggUrl}
											target="_blank"
											rel="noopener noreferrer"
											aria-label="Open OP.GG for {player.riotId}"
											draggable="false"
											onmousedown={(event) => event.stopPropagation()}
											onclick={(event) => event.stopPropagation()}
											ondragstart={(event) => event.stopPropagation()}
										>
											<svg
												width="12"
												height="12"
												viewBox="0 0 24 24"
												fill="none"
												aria-hidden="true"
											>
												<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
												<path
													d="M20 20L16.65 16.65"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
												/>
											</svg>
										</a>
									{/if}
								</div>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</Panel>
	</aside>
</div>
