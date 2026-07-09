<script lang="ts">
	import FunnelX from '@lucide/svelte/icons/funnel-x';
	import RankIcon from '$lib/components/draft/RankIcon.svelte';
	import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
	import TeamCard from './TeamCard.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import type { Player, Role } from '$lib/types/player';
	import {
		canonicalRank,
		captainOf,
		draftPlayerDisplayName,
		rankAbbreviation,
		rankBadgeClasses,
		rankFilterOptions,
		type RankFilter
	} from '$lib/utils/draft-page';
	import { toOpggMultiUrl, toOpggUrl } from '$lib/utils/riot-links';
	import { coreRoles, type Team } from '$lib/utils/teams';

	type DraftSettingsSubset = {
		searchTerm: string;
	};

	const props = $props<{
		teams: Team[];
		players: Player[];
		playerPool: Player[];
		settings: DraftSettingsSubset;
		canEdit: boolean;
		canSaveTournament: boolean;
		selectedRoles: Role[];
		selectedRanks: RankFilter[];
		onAddTeam: () => void;
		onRemoveLastTeam: () => void;
		onRemoveTeam: (index: number) => void;
		onRenameTeam: (index: number, value: string) => void;
		onReset: () => void;
		onSave: () => void;
		onAssign: (teamIndex: number, role: Role, player: Player | null) => void;
		onSearchChange: (value: string) => void;
		onRoleChange: (roles: Role[]) => void;
		onRankChange: (ranks: RankFilter[]) => void;
		onDragStart: (player: Player, event: DragEvent) => void;
	}>();

	const teams = $derived(props.teams);
	const players = $derived(props.players);
	const playerPool = $derived(props.playerPool);
	const settings = $derived(props.settings);
	const canEdit = $derived(props.canEdit);
	const canSaveTournament = $derived(props.canSaveTournament);
	const roleFilterOptions = coreRoles;
	const rankCheckboxOptions = rankFilterOptions.filter((rank) => rank !== 'All');
	const selectedRoles = $derived(
		roleFilterOptions.filter((role) => props.selectedRoles.includes(role))
	);
	const selectedRanks = $derived(
		rankCheckboxOptions.filter((rank) => props.selectedRanks.includes(rank))
	);
	const activeFilterCount = $derived(selectedRoles.length + selectedRanks.length);
	const displayPlayers = $derived(
		players
			.filter((player: Player) =>
				selectedRoles.length === 0
					? true
					: selectedRoles.some(
							(role) => player.primaryRole === role || player.secondaryRole === role
						)
			)
			.filter((player: Player) =>
				selectedRanks.length === 0
					? true
					: selectedRanks.some((rank) => rank === canonicalRank(player.peakRank ?? player.lastRank))
			)
	);

	function handleSearchInput(event: Event) {
		props.onSearchChange((event.target as HTMLInputElement).value);
	}

	function roleFilterSummary(roles: Role[]) {
		if (!roles.length) return 'All Roles';
		if (roles.length <= 2) return roles.join(' + ');
		return `${roles.length} roles`;
	}

	function rankFilterSummary(ranks: RankFilter[]) {
		if (!ranks.length) return 'All';
		if (ranks.length <= 2) return ranks.map((rank) => rankAbbreviation(rank)).join(' + ');
		return `${ranks.length} ranks`;
	}

	function handleRoleToggle(role: Role, event: Event) {
		const checked = (event.currentTarget as HTMLInputElement).checked;
		const next = checked
			? [...selectedRoles, role]
			: selectedRoles.filter((selectedRole) => selectedRole !== role);

		const unique = new Set(next);
		props.onRoleChange(roleFilterOptions.filter((option) => unique.has(option)));
	}

	function handleRankToggle(rank: RankFilter, event: Event) {
		const checked = (event.currentTarget as HTMLInputElement).checked;
		const next = checked
			? [...selectedRanks, rank]
			: selectedRanks.filter((selectedRank) => selectedRank !== rank);

		const unique = new Set(next);
		props.onRankChange(rankCheckboxOptions.filter((option) => unique.has(option)));
	}

	function resetFilters() {
		props.onRoleChange([]);
		props.onRankChange([]);
	}

	function roleCheckboxId(role: Role) {
		return `draft-role-filter-${role.toLowerCase()}`;
	}

	function rankCheckboxId(rank: RankFilter) {
		return `draft-rank-filter-${rank.toLowerCase()}`;
	}

	function playerVisibleRoles(player: Player) {
		const roles: Role[] = [];
		for (const role of [player.primaryRole, player.secondaryRole]) {
			if (!role || role === 'N/A' || !coreRoles.includes(role) || roles.includes(role)) continue;
			roles.push(role);
		}
		return roles;
	}

	function playerRoleLabel(player: Player) {
		const roles = playerVisibleRoles(player);
		return roles.length ? roles.join(' - ') : 'No role';
	}

	function defaultTeamName(index: number) {
		return `Team ${index + 1}`;
	}

	function teamNameInputValue(team: Team, index: number) {
		const fallback = defaultTeamName(index);
		return team.name?.trim().toLowerCase() === fallback.toLowerCase() ? '' : team.name;
	}

	function commitTeamName(index: number, event: Event) {
		props.onRenameTeam(index, (event.currentTarget as HTMLInputElement).value);
	}

	function handleTeamNameKeydown(index: number, event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		commitTeamName(index, event);
		(event.currentTarget as HTMLInputElement).blur();
	}
</script>

<div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
	<section class="min-w-0 space-y-4">
		<div class="flex flex-wrap items-center justify-end gap-3">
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

		<section class="draft-team-grid">
			{#each teams as team, index}
				{@const captain = captainOf(team)}
				{@const multiSearchUrl = toOpggMultiUrl(team)}
				<article class="draft-team-card surface-card">
					<header class="mb-3 flex items-start justify-between gap-3">
						<div class="min-w-0 flex-1">
							<label class="team-name-field">
								<span class="sr-only">Team {index + 1} name</span>
								<input
									type="text"
									value={teamNameInputValue(team, index)}
									placeholder={defaultTeamName(index)}
									disabled={!canEdit}
									autocomplete="off"
									spellcheck="false"
									onblur={(event) => commitTeamName(index, event)}
									onkeydown={(event) => handleTeamNameKeydown(index, event)}
								/>
							</label>
							<p class="mt-1 truncate text-xs text-[var(--text-muted)]">
								Captain:
								<span class="font-semibold text-[var(--color-accent-soft)]">
									{#if captain}
										{draftPlayerDisplayName(captain)}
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
						suggestions={playerPool}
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
		<Panel title="Player Pool" accent="purple" bodyClass="p-4">
			<form class="player-pool-controls">
				<label class="player-search-field">
					<span class="sr-only">Search player pool</span>
					<input
						class="ui-input w-full"
						type="search"
						placeholder="Riot ID"
						value={settings.searchTerm}
						oninput={handleSearchInput}
						aria-label="Search player pool by Riot ID"
					/>
				</label>

				<div class="filter-toolbar" aria-label="Player pool filters">
					<span class="filter-count">Filters ({activeFilterCount})</span>

					<details class="filter-menu">
						<summary aria-label={`Role filters: ${roleFilterSummary(selectedRoles)}`}>
							<span class="filter-menu__label">Role</span>
							<strong class="filter-menu__value">
								{#if selectedRoles.length === 0}
									All Roles
								{:else if selectedRoles.length <= 2}
									<span class="filter-summary-icons" aria-hidden="true">
										{#each selectedRoles as role}
											<span class="filter-summary-icon filter-summary-icon--role" title={role}>
												<RoleIcon {role} />
											</span>
										{/each}
									</span>
								{:else}
									{selectedRoles.length} roles
								{/if}
							</strong>
							<span class="filter-menu__chevron" aria-hidden="true"></span>
						</summary>
						<div class="filter-popover" role="group" aria-label="Role filters">
							{#each roleFilterOptions as role}
								<label class="filter-option" for={roleCheckboxId(role)}>
									<input
										id={roleCheckboxId(role)}
										type="checkbox"
										checked={selectedRoles.includes(role)}
										aria-label={`Role ${role}`}
										onchange={(event) => handleRoleToggle(role, event)}
									/>
									<span class="filter-role-icon" aria-hidden="true">
										<RoleIcon {role} />
									</span>
									<span>{role}</span>
								</label>
							{/each}
						</div>
					</details>

					<details class="filter-menu filter-menu--rank">
						<summary aria-label={`Rank filters: ${rankFilterSummary(selectedRanks)}`}>
							<span class="filter-menu__label">Rank</span>
							<strong class="filter-menu__value">
								{#if selectedRanks.length === 0}
									All
								{:else if selectedRanks.length <= 2}
									<span class="filter-summary-icons" aria-hidden="true">
										{#each selectedRanks as rank}
											<span class="filter-summary-icon filter-summary-icon--rank" title={rank}>
												<RankIcon {rank} />
											</span>
										{/each}
									</span>
								{:else}
									{selectedRanks.length} ranks
								{/if}
							</strong>
							<span class="filter-menu__chevron" aria-hidden="true"></span>
						</summary>
						<div class="filter-popover" role="group" aria-label="Rank filters">
							{#each rankCheckboxOptions as rank}
								<label class="filter-option filter-option--rank" for={rankCheckboxId(rank)}>
									<input
										id={rankCheckboxId(rank)}
										type="checkbox"
										checked={selectedRanks.includes(rank)}
										aria-label={`Rank ${rank}`}
										onchange={(event) => handleRankToggle(rank, event)}
									/>
									<span class="filter-rank-icon" title={rank} aria-hidden="true">
										<RankIcon {rank} />
									</span>
									<span class="sr-only">{rankAbbreviation(rank)}</span>
								</label>
							{/each}
						</div>
					</details>

					<button
						type="button"
						class="filter-reset"
						disabled={activeFilterCount === 0}
						onclick={resetFilters}
						aria-label="Reset player pool filters"
						title="Reset player pool filters"
					>
						<FunnelX size={15} strokeWidth={2.25} />
					</button>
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
				<ul class="player-pool-list scrollbar-theme">
					{#each displayPlayers as player}
						{@const opggUrl = toOpggUrl(player.riotId)}
						{@const visibleRoles = playerVisibleRoles(player)}
						{@const playerName = draftPlayerDisplayName(player)}
						<li>
							<div
								role="group"
								class="player-pool-card"
								aria-label="Drag {playerName}"
								title="Drag {playerName}"
								draggable="true"
								ondragstart={(event) => props.onDragStart(player, event)}
							>
								<div class="player-pool-card__main">
									<p class="player-pool-card__name">
										{playerName}
									</p>
									<div class="player-pool-card__meta">
										<p class="player-pool-card__roles" aria-label={playerRoleLabel(player)}>
											{#each visibleRoles as role}
												<span class="player-role-chip" title={role} aria-hidden="true">
													<RoleIcon {role} />
												</span>
											{/each}
										</p>
										{#if opggUrl}
											<a
												class="player-pool-opgg"
												href={opggUrl}
												target="_blank"
												rel="noopener noreferrer"
												aria-label="Open OP.GG for {playerName}"
												draggable="false"
												onmousedown={(event) => event.stopPropagation()}
												onclick={(event) => event.stopPropagation()}
												ondragstart={(event) => event.stopPropagation()}
											>
												<svg
													width="11"
													height="11"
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
								</div>

								{#if player.peakRank}
									<span
										class={`player-rank-badge ${rankBadgeClasses(player.peakRank)}`}
										title={player.peakRank}
										aria-label={player.peakRank}
									>
										<RankIcon rank={player.peakRank} />
										<span class="sr-only">{rankAbbreviation(player.peakRank)}</span>
									</span>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</Panel>
	</aside>
</div>

<style>
	.draft-team-grid {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.7rem;
		overflow: visible;
	}

	.draft-team-card {
		display: flex;
		width: 100%;
		min-width: 0;
		min-height: 17rem;
		flex-direction: column;
		overflow: visible;
		padding: 0.75rem;
		transition: border-color 150ms ease;
	}

	.draft-team-card:hover {
		border-color: rgba(156, 106, 255, 0.42);
	}

	.team-name-field {
		display: block;
		min-width: 0;
	}

	.team-name-field input {
		width: 100%;
		min-width: 0;
		border: 1px solid rgba(205, 211, 248, 0.16);
		border-radius: 6px;
		background: rgba(244, 247, 251, 0.96);
		padding: 0.38rem 0.55rem;
		color: #17202d;
		font: inherit;
		font-size: 0.88rem;
		font-weight: 850;
		line-height: 1.1;
		outline: none;
	}

	.team-name-field input:focus {
		border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
		box-shadow:
			0 0 0 1px color-mix(in srgb, var(--color-accent) 24%, transparent),
			0 0 18px color-mix(in srgb, var(--color-accent) 12%, transparent);
	}

	.team-name-field input:disabled {
		cursor: not-allowed;
		opacity: 0.72;
	}

	.team-name-field input::placeholder {
		color: rgba(23, 32, 45, 0.48);
	}

	.player-pool-controls {
		display: grid;
		gap: 0.7rem;
	}

	.player-search-field {
		display: block;
		min-width: 0;
	}

	.filter-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
	}

	.filter-count {
		display: inline-flex;
		min-height: 1.75rem;
		align-items: center;
		border: 1px solid rgba(205, 211, 248, 0.14);
		border-radius: 5px;
		background: rgba(0, 0, 0, 0.22);
		padding: 0 0.45rem;
		color: var(--text-muted);
		font-size: 0.72rem;
		font-weight: 800;
	}

	.filter-menu {
		position: relative;
		display: inline-block;
		min-height: 1.8rem;
	}

	.filter-menu summary {
		display: inline-grid;
		min-height: 1.8rem;
		cursor: pointer;
		list-style: none;
		grid-template-columns: auto minmax(0, auto) auto;
		align-items: center;
		gap: 0.36rem;
		border: 1px solid rgba(205, 211, 248, 0.16);
		border-radius: 5px;
		background: rgba(255, 255, 255, 0.035);
		padding: 0 0.52rem;
		color: var(--text-muted);
		font-size: 0.72rem;
		font-weight: 800;
	}

	.filter-menu summary::-webkit-details-marker {
		display: none;
	}

	.filter-menu[open] summary,
	.filter-menu summary:hover,
	.filter-menu summary:focus-visible {
		border-color: rgba(156, 106, 255, 0.5);
		background: rgba(156, 106, 255, 0.1);
		color: var(--text-default);
		outline: none;
		transition:
			border-color 150ms ease,
			background 150ms ease,
			color 150ms ease;
	}

	.filter-menu__label,
	.filter-menu__value,
	.filter-menu__chevron {
		pointer-events: none;
	}

	.filter-menu__value {
		color: var(--text-default);
		font-weight: 900;
	}

	.filter-summary-icons {
		display: inline-flex;
		align-items: center;
		gap: 0.12rem;
		vertical-align: middle;
	}

	.filter-summary-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.filter-summary-icon--role {
		width: 0.96rem;
		height: 0.96rem;
	}

	.filter-summary-icon--rank {
		width: 1.2rem;
		height: 1.2rem;
	}

	.filter-menu__chevron {
		width: 0.4rem;
		height: 0.4rem;
		border-right: 1.5px solid currentColor;
		border-bottom: 1.5px solid currentColor;
		transform: translateY(-0.12rem) rotate(45deg);
		opacity: 0.85;
	}

	.filter-popover {
		position: absolute;
		z-index: 40;
		top: calc(100% + 0.35rem);
		left: 0;
		display: grid;
		width: 100%;
		gap: 0.16rem;
		border: 1px solid rgba(156, 106, 255, 0.34);
		border-radius: 6px;
		background:
			linear-gradient(180deg, rgba(28, 25, 42, 0.98), rgba(10, 10, 17, 0.98)), var(--surface-panel);
		padding: 0.3rem;
		box-shadow: 0 18px 42px rgba(0, 0, 0, 0.44);
	}

	.filter-option {
		display: flex;
		min-height: 1.65rem;
		cursor: pointer;
		align-items: center;
		gap: 0.38rem;
		border-radius: 4px;
		padding: 0 0.32rem;
		color: var(--text-muted);
		font-size: 0.72rem;
		font-weight: 850;
	}

	.filter-option:hover,
	.filter-option:has(input:focus-visible) {
		background: rgba(156, 106, 255, 0.12);
		color: var(--text-default);
	}

	.filter-option input {
		width: 0.78rem;
		height: 0.78rem;
		accent-color: var(--color-accent);
	}

	.filter-role-icon {
		display: inline-flex;
		width: 1rem;
		height: 1rem;
		align-items: center;
		justify-content: center;
		opacity: 0.9;
	}

	.filter-rank-icon {
		display: inline-flex;
		width: 1.45rem;
		height: 1.45rem;
		align-items: center;
		justify-content: center;
	}

	.filter-option--rank {
		justify-content: flex-start;
	}

	.filter-reset {
		display: inline-flex;
		width: 1.8rem;
		min-height: 1.8rem;
		align-items: center;
		justify-content: center;
		border: 1px solid rgba(205, 211, 248, 0.13);
		border-radius: 5px;
		background: rgba(0, 0, 0, 0.2);
		padding: 0;
		color: var(--text-muted);
		font-size: 0.72rem;
		font-weight: 800;
		transition:
			border-color 150ms ease,
			color 150ms ease;
	}

	.filter-reset:not(:disabled):hover,
	.filter-reset:not(:disabled):focus-visible {
		border-color: rgba(205, 211, 248, 0.34);
		color: var(--text-default);
		outline: none;
	}

	.filter-reset:disabled {
		cursor: not-allowed;
		opacity: 0.42;
	}

	.player-pool-list {
		display: grid;
		max-height: 46rem;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
		margin-top: 1rem;
		overflow-y: auto;
		padding-right: 0.15rem;
	}

	.player-pool-card {
		display: grid;
		min-height: 3.45rem;
		cursor: grab;
		grid-template-columns: minmax(0, 1fr) 2rem;
		align-items: center;
		gap: 0.55rem;
		border: 1px solid rgba(185, 185, 185, 0.14);
		border-radius: 6px;
		background: rgba(0, 0, 0, 0.26);
		padding: 0.5rem 0.55rem;
		transition:
			border-color 150ms ease,
			background 150ms ease;
	}

	.player-pool-card:hover {
		border-color: rgba(156, 106, 255, 0.42);
		background: rgba(156, 106, 255, 0.08);
	}

	.player-pool-card:active {
		cursor: grabbing;
	}

	.player-pool-card__main {
		display: grid;
		min-width: 0;
		gap: 0.38rem;
	}

	.player-pool-card__name {
		overflow: hidden;
		color: var(--text-default);
		font-size: 0.82rem;
		font-weight: 900;
		line-height: 1.12;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.player-pool-card__meta {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 0.32rem;
	}

	.player-pool-card__roles {
		display: inline-flex;
		min-width: 0;
		min-height: 1.25rem;
		align-items: center;
		gap: 0.22rem;
		margin: 0;
		color: var(--color-accent-soft);
		line-height: 1;
		vertical-align: top;
	}

	.player-role-chip {
		display: inline-flex;
		width: 1.18rem;
		height: 1.18rem;
		align-items: center;
		justify-content: center;
		border: 1px solid rgba(156, 106, 255, 0.22);
		border-radius: 4px;
		background: rgba(156, 106, 255, 0.08);
		padding: 0.22rem;
	}

	.player-rank-badge {
		display: inline-flex;
		width: 2rem;
		height: 2rem;
		align-items: center;
		justify-content: center;
		border-radius: 4px;
		border-width: 1px;
		background: rgba(0, 0, 0, 0.65);
		padding: 0.13rem;
	}

	.player-pool-opgg {
		display: inline-flex;
		width: 1.25rem;
		height: 1.25rem;
		flex: none;
		align-items: center;
		justify-content: center;
		border: 1px solid rgba(156, 106, 255, 0.3);
		border-radius: 4px;
		background: rgba(156, 106, 255, 0.1);
		color: rgba(255, 255, 255, 0.7);
		transition:
			border-color 150ms ease,
			color 150ms ease,
			background 150ms ease;
	}

	.player-pool-opgg:hover,
	.player-pool-opgg:focus-visible {
		border-color: var(--color-accent);
		color: var(--text-default);
		outline: none;
	}

	@media (min-width: 1024px) {
		.draft-team-card {
			flex: 0 1 calc((100% - 1.4rem) / 3);
		}
	}

	@media (max-width: 420px) {
		.player-pool-list {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
