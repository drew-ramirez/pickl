<script lang="ts">
	import RankIcon from '$lib/components/draft/RankIcon.svelte';
	import RoleIcon from '$lib/components/draft/RoleIcon.svelte';
	import type { Player, Role } from '$lib/types/player';
	import { coreRoles, type Team } from '$lib/utils/teams';
	import { lobbyPlayerRoles, rankBucketOptions, type RankBucket } from '$lib/utils/inhouse-draft';
	import { toOpggMultiUrl } from '$lib/utils/riot-links';

	type ModalPlayer = Player &
		Partial<{
			displayName: string;
			rankBucket: RankBucket;
			draftPoints: number;
		}>;

	type MatchSwapTarget = {
		teamIndex: number;
		role: Role;
	};

	const props = $props<{
		teams: Team[];
		opggRegion: string;
		copyStatus: string;
		onClose: () => void;
		onCopy: () => void;
		onRebalance: () => void;
		onSwap: (source: MatchSwapTarget, target: MatchSwapTarget) => void;
	}>();

	const teams = $derived(props.teams);
	const opggRegion = $derived(props.opggRegion);
	const copyStatus = $derived(props.copyStatus);
	let selectedSwap = $state<MatchSwapTarget | null>(null);

	function asModalPlayer(player: unknown): ModalPlayer | null {
		if (!player || typeof player !== 'object') return null;
		return player as ModalPlayer;
	}

	function playerName(player: ModalPlayer) {
		return player.displayName || player.twitchUsername || player.riotId;
	}

	function playerRankBucket(player: ModalPlayer | null): RankBucket {
		const value = player?.rankBucket;
		return rankBucketOptions.some((option) => option.value === value) ? value! : 'Unranked';
	}

	function rankOptionForBucket(bucket: RankBucket) {
		return rankBucketOptions.find((option) => option.value === bucket) ?? rankBucketOptions[0];
	}

	function playerDraftPoints(player: ModalPlayer | null) {
		const points = Number(player?.draftPoints ?? 0);
		return Number.isFinite(points) ? points : 0;
	}

	function playerRankLabel(rankLabel: string, player: ModalPlayer) {
		return `${rankLabel}, ${playerDraftPoints(player)} points`;
	}

	function teamPointTotal(team?: Team) {
		if (!team) return 0;
		return coreRoles.reduce(
			(sum, role) => sum + playerDraftPoints(asModalPlayer(team.slots[role])),
			0
		);
	}

	function visibleRoleTiles(player: ModalPlayer | null, assignedRole: Role) {
		const roles: Role[] = [];
		for (const role of [assignedRole, ...(player ? lobbyPlayerRoles(player) : [])]) {
			if (!role || role === 'N/A' || !coreRoles.includes(role) || roles.includes(role)) continue;
			roles.push(role);
		}
		return roles;
	}

	function isSelected(teamIndex: number, role: Role) {
		return selectedSwap?.teamIndex === teamIndex && selectedSwap.role === role;
	}

	function playerActionLabel(teamIndex: number, role: Role, player: ModalPlayer | null) {
		if (!player) return 'Open slot';
		const name = playerName(player);
		if (isSelected(teamIndex, role)) return `Clear ${name} swap selection`;
		if (!selectedSwap || selectedSwap.teamIndex === teamIndex) return `Select ${name} for swap`;
		return `Swap selected player with ${name}`;
	}

	function handlePlayerSelect(teamIndex: number, role: Role, player: ModalPlayer | null) {
		if (!player) return;

		const target = { teamIndex, role };
		if (isSelected(teamIndex, role)) {
			selectedSwap = null;
			return;
		}

		if (!selectedSwap || selectedSwap.teamIndex === teamIndex) {
			selectedSwap = target;
			return;
		}

		props.onSwap(selectedSwap, target);
		selectedSwap = null;
	}

	$effect(() => {
		if (!selectedSwap) return;
		const selectedPlayer = asModalPlayer(teams[selectedSwap.teamIndex]?.slots[selectedSwap.role]);
		if (!selectedPlayer) selectedSwap = null;
	});
</script>

<div
	class="inhouse-match-modal"
	role="presentation"
	onclick={(event) => {
		if (event.target === event.currentTarget) props.onClose();
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') props.onClose();
	}}
	tabindex="-1"
>
	<div
		class="inhouse-match-modal__panel"
		role="dialog"
		aria-modal="true"
		aria-labelledby="inhouse-result-title"
	>
		<header class="inhouse-match-modal__header">
			<h2 id="inhouse-result-title">Get ready for next battle!</h2>
			<button type="button" aria-label="Close balanced match" onclick={props.onClose}>X</button>
		</header>

		<div class="inhouse-match-modal__teams">
			{#each teams as team, index}
				<section class={index === 0 ? 'team-card team-card--blue' : 'team-card team-card--red'}>
					<header class="team-card__header">
						<div>
							<strong>{team.name}</strong>
						</div>
					</header>

					<div class="team-card__players">
						{#each coreRoles as role}
							{@const player = asModalPlayer(team.slots[role])}
							{@const bucket = playerRankBucket(player)}
							{@const rankOption = rankOptionForBucket(bucket)}
							<div class="modal-player" class:is-open={!player}>
								<button
									type="button"
									class="modal-player__plate"
									class:is-selected={isSelected(index, role)}
									disabled={!player}
									title={playerActionLabel(index, role, player)}
									aria-label={playerActionLabel(index, role, player)}
									aria-pressed={player ? isSelected(index, role) : undefined}
									onclick={() => handlePlayerSelect(index, role, player)}
								>
									<span class="modal-player__name">{player ? playerName(player) : 'Open'}</span>
									<span
										class="modal-player__roles"
										aria-label={player ? `${playerName(player)} roles` : `${role} open slot`}
									>
										{#if player}
											{#each visibleRoleTiles(player, role) as visibleRole}
												<span
													class:assigned={visibleRole === role}
													title={visibleRole}
													aria-hidden="true"
												>
													<RoleIcon role={visibleRole} />
												</span>
											{/each}
										{:else}
											<span class="is-empty" title={role} aria-hidden="true">
												<RoleIcon {role} />
											</span>
										{/if}
									</span>
									<em
										class="modal-player__rank"
										aria-label={player
											? playerRankLabel(rankOption.label, player)
											: 'Open rank slot'}
									>
										{#if player}
											<span class="modal-player__rank-icon" aria-hidden="true">
												<RankIcon rank={bucket} />
											</span>
											<span>{playerDraftPoints(player)}</span>
										{:else}
											--
										{/if}
									</em>
								</button>
							</div>
						{/each}
					</div>

					<footer class="team-card__footer">
						<div class="team-card__roles" aria-label={`${team.name} assigned roles`}>
							{#each coreRoles as role}
								<span class:active={Boolean(team.slots[role])} title={role} aria-hidden="true">
									<RoleIcon {role} />
								</span>
							{/each}
						</div>
						<strong>{teamPointTotal(team)}</strong>
						{#if toOpggMultiUrl(team, opggRegion)}
							<a
								class="team-card__opgg"
								href={toOpggMultiUrl(team, opggRegion)}
								target="_blank"
								rel="noopener noreferrer"
								aria-label={`Open OP.GG multi-search for ${team.name}`}
							>
								OP.GG
							</a>
						{/if}
					</footer>
				</section>

				{#if index === 0 && teams.length > 1}
					<div class="inhouse-match-modal__vs" aria-hidden="true">VS</div>
				{/if}
			{/each}
		</div>

		<footer class="inhouse-match-modal__actions">
			{#if copyStatus}
				<span role="status" aria-live="polite">{copyStatus}</span>
			{/if}
			<div>
				<button type="button" onclick={props.onCopy}>Copy to share</button>
				<button type="button" class="is-primary" onclick={props.onRebalance}>Rebalance</button>
				<button type="button" onclick={props.onClose}>Close</button>
			</div>
		</footer>
	</div>
</div>

<style>
	.inhouse-match-modal {
		--match-name-bg: #f5f7fb;
		--match-name-text: #202532;
		--match-rank-bg: #ffd24a;
		--match-rank-text: #24210f;
		position: fixed;
		inset: 0;
		z-index: 2200;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(0, 0, 0, 0.78);
		padding: 1.2rem;
		backdrop-filter: blur(9px);
	}

	.inhouse-match-modal button,
	.inhouse-match-modal a {
		border-radius: 5px;
		font: inherit;
		letter-spacing: 0;
		transition:
			border-color 150ms ease,
			background-color 150ms ease,
			color 150ms ease,
			box-shadow 150ms ease,
			filter 150ms ease;
	}

	.inhouse-match-modal__panel {
		width: min(1220px, 94vw);
		max-height: min(860px, 92vh);
		overflow: auto;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-lg);
		background: var(--gradient-card), var(--surface-card);
		color: var(--text-default);
		box-shadow:
			var(--shadow-modal),
			inset 0 1px 0 rgba(255, 255, 255, 0.045);
	}

	.inhouse-match-modal__header {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 5.25rem;
		border-bottom: 1px solid var(--border-default);
		background: var(--gradient-section-header), var(--surface-panel-muted);
		padding: 1rem 3.75rem;
	}

	.inhouse-match-modal__header h2 {
		margin: 0;
		color: var(--text-inverse);
		font-size: clamp(1.65rem, 2.8vw, 2.45rem);
		font-weight: 950;
		letter-spacing: 0;
		text-align: center;
	}

	.inhouse-match-modal__header > button {
		position: absolute;
		right: 0.9rem;
		top: 0.9rem;
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--border-default);
		background: var(--surface-panel-strong);
		color: var(--text-muted);
		font-weight: 900;
	}

	.inhouse-match-modal__teams {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 5.5rem minmax(0, 1fr);
		align-items: center;
		gap: 1rem;
		padding: 1.4rem;
	}

	.team-card {
		overflow: hidden;
		border: 1px solid var(--border-default);
		border-radius: var(--radius-lg);
		background: rgba(0, 0, 0, 0.2);
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
	}

	.team-card--blue {
		border-color: #147dff;
	}

	.team-card--red {
		border-color: color-mix(in srgb, var(--color-danger) 34%, var(--border-default));
	}

	.team-card__header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.55rem;
		border-bottom: 1px solid var(--border-default);
		background: var(--gradient-section-header), var(--surface-panel-muted);
		padding: 0.75rem;
	}

	.team-card__header strong {
		overflow: hidden;
		color: var(--text-inverse);
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 1rem;
	}

	.team-card__players {
		display: grid;
		gap: 0.72rem;
		padding: 0.85rem 0.85rem 0.7rem;
	}

	.modal-player {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: center;
		min-height: 2.75rem;
	}

	.modal-player.is-open {
		opacity: 0.56;
	}

	.modal-player__plate {
		display: grid;
		width: 100%;
		min-width: 0;
		min-height: 2.85rem;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		gap: 0.42rem;
		overflow: hidden;
		border: 1px solid rgba(0, 0, 0, 0.14);
		background: var(--match-name-bg);
		padding: 0.28rem 0.35rem 0.28rem 0.75rem;
		color: var(--match-name-text);
		text-align: left;
		font-weight: 900;
		box-shadow: 0 10px 20px rgba(0, 0, 0, 0.16);
	}

	.modal-player__plate:not(:disabled):hover,
	.modal-player__plate:not(:disabled):focus-visible,
	.modal-player__plate.is-selected {
		border-color: #147dff;
		box-shadow:
			0 0 0 1px rgba(20, 125, 255, 0.42),
			0 0 18px rgba(20, 125, 255, 0.26),
			0 10px 20px rgba(0, 0, 0, 0.16);
		outline: none;
	}

	.modal-player__name {
		min-width: 0;
		overflow: hidden;
		color: var(--match-name-text);
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 850;
	}

	.modal-player__roles {
		display: inline-flex;
		align-items: center;
		gap: 0.28rem;
	}

	.team-card__roles {
		display: inline-flex;
		align-items: center;
		gap: 0.22rem;
	}

	.modal-player__roles span {
		display: inline-flex;
		width: 2.15rem;
		height: 2.15rem;
		align-items: center;
		justify-content: center;
		border: 1px solid color-mix(in srgb, var(--color-accent) 66%, transparent);
		border-radius: 5px;
		background: var(--color-accent);
		color: #000000;
		font-size: 0.82rem;
		font-weight: 900;
		line-height: 1;
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
	}

	.modal-player__roles span :global(.draft-role-icon),
	.team-card__roles span :global(.draft-role-icon) {
		width: 1.08rem;
		height: 1.08rem;
	}

	.modal-player__roles span.assigned :global(.draft-role-icon),
	.team-card__roles span.active :global(.draft-role-icon) {
		filter: brightness(0);
	}

	.modal-player__roles span:not(.assigned) {
		border-color: color-mix(in srgb, var(--color-accent) 42%, transparent);
		background: var(--surface-accent-muted);
		color: var(--color-accent-soft);
	}

	.modal-player__roles .is-empty {
		border-color: rgba(23, 32, 45, 0.2);
		background: rgba(23, 32, 45, 0.12);
		color: rgba(23, 32, 45, 0.44);
		box-shadow: none;
	}

	.team-card__roles span {
		display: inline-flex;
		width: 2rem;
		height: 2rem;
		align-items: center;
		justify-content: center;
		border: 1px solid color-mix(in srgb, var(--color-accent) 44%, transparent);
		border-radius: 5px;
		background: var(--color-accent);
		color: #000000;
		font-size: 0.76rem;
		font-weight: 900;
		line-height: 1;
	}

	.team-card__roles span:not(.active) {
		border-color: var(--border-default);
		background: var(--surface-panel-strong);
		color: var(--text-subtle);
	}

	.modal-player__rank {
		display: inline-flex;
		height: 2.15rem;
		min-width: 4.25rem;
		align-items: center;
		justify-content: center;
		gap: 0.28rem;
		border: 1px solid rgba(0, 0, 0, 0.14);
		border-radius: 5px;
		background: var(--match-rank-bg);
		padding: 0 0.34rem;
		color: var(--match-rank-text);
		font-size: 0.82rem;
		font-style: normal;
		font-weight: 900;
		line-height: 1;
		white-space: nowrap;
	}

	.modal-player__rank-icon {
		display: inline-flex;
		width: 1.45rem;
		height: 1.45rem;
		align-items: center;
		justify-content: center;
	}

	.team-card__opgg,
	.inhouse-match-modal__actions button {
		display: inline-flex;
		min-height: 2rem;
		align-items: center;
		justify-content: center;
		border: 1px solid color-mix(in srgb, var(--color-accent) 38%, transparent);
		background: var(--surface-accent-muted);
		padding: 0 0.65rem;
		color: var(--text-default);
		font-size: 0.76rem;
		font-weight: 900;
		text-decoration: none;
	}

	.team-card__footer {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		align-items: center;
		gap: 0.65rem;
		padding: 0 0.85rem 0.85rem;
	}

	.team-card__footer strong {
		color: var(--text-inverse);
		font-size: 1rem;
		font-weight: 950;
	}

	.inhouse-match-modal__vs {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--color-danger);
		font-size: clamp(2.5rem, 5vw, 4.5rem);
		font-weight: 950;
		line-height: 1;
		text-shadow:
			2px 2px 0 rgba(156, 106, 255, 0.35),
			0 0 26px rgba(255, 0, 72, 0.22);
	}

	.inhouse-match-modal__actions {
		display: grid;
		justify-items: center;
		gap: 0.7rem;
		border-top: 1px solid var(--border-default);
		background: rgba(0, 0, 0, 0.22);
		padding: 1rem;
	}

	.inhouse-match-modal__actions > span {
		color: var(--text-muted);
		font-size: 0.8rem;
		font-weight: 850;
	}

	.inhouse-match-modal__actions > div {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.6rem;
	}

	.inhouse-match-modal__actions button.is-primary {
		border-color: color-mix(in srgb, var(--color-accent) 38%, transparent);
		background: var(--color-accent);
		color: #000000;
		box-shadow: var(--shadow-accent);
	}

	.inhouse-match-modal__actions button:not(.is-primary):hover,
	.team-card__opgg:hover {
		border-color: color-mix(in srgb, var(--color-accent) 60%, transparent);
		background: transparent;
		color: var(--text-inverse);
	}

	@media (max-width: 720px) {
		.inhouse-match-modal {
			padding: 0.65rem;
		}

		.inhouse-match-modal__teams {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.8rem;
			padding: 0.8rem;
		}

		.inhouse-match-modal__vs {
			font-size: 2.2rem;
		}

		.modal-player__plate {
			grid-template-columns: minmax(0, 1fr);
			justify-items: stretch;
		}

		.modal-player__roles,
		.modal-player__rank {
			justify-self: start;
		}

		.team-card__footer {
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.team-card__opgg {
			grid-column: 1 / -1;
			justify-self: start;
		}
	}
</style>
