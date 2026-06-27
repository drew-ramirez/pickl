<script lang="ts">
	import type { Role } from '$lib/types/player';
	import { coreRoles } from '$lib/utils/teams';
	import type { DraftLobbyPlayer, RankBucket } from '$lib/utils/inhouse-draft';

	type RankOption = {
		value: RankBucket;
		label: string;
		shortLabel: string;
	};

	const props = $props<{
		index: number;
		player?: DraftLobbyPlayer;
		canEdit: boolean;
		opggRegion: string;
		rankOptions: RankOption[];
		onNameCommit: (index: number, value: string) => void;
		onRemove: (lobbyId: string) => void;
		onRoleChange: (lobbyId: string, role: Role) => void;
		onRankChange: (lobbyId: string, rankBucket: RankBucket) => void;
	}>();

	const index = $derived(props.index);
	const player = $derived(props.player);
	const canEdit = $derived(props.canEdit);
	const opggRegion = $derived(props.opggRegion);
	const rankOptions = $derived(props.rankOptions);
	const onNameCommit = $derived(props.onNameCommit);
	const onRemove = $derived(props.onRemove);
	const onRoleChange = $derived(props.onRoleChange);
	const onRankChange = $derived(props.onRankChange);

	const roleShortLabels: Record<Role, string> = {
		Top: 'T',
		Jungle: 'J',
		Middle: 'M',
		Bot: 'B',
		Support: 'S',
		'N/A': 'N/A'
	};

	function sanitize(value: string) {
		return String(value ?? '')
			.replace(/[\u200B-\u200D\uFEFF\u2066-\u2069]/g, '')
			.replace(/\s+/g, ' ')
			.trim();
	}

	function splitRiotId(riotId: string): { name: string; tag: string | null } {
		const normalized = sanitize(riotId);
		const divider = normalized.indexOf('#');
		if (divider === -1) return { name: normalized, tag: null };
		const name = sanitize(normalized.slice(0, divider));
		const tag = sanitize(normalized.slice(divider + 1));
		return { name, tag: tag || null };
	}

	function toOpggUrl(riotId: string, region = 'na') {
		const { name, tag } = splitRiotId(riotId);
		if (!name || !tag) return null;
		return `https://op.gg/lol/summoners/${region}/${encodeURIComponent(name)}-${encodeURIComponent(tag)}`;
	}

	function playerName(candidate: DraftLobbyPlayer) {
		return candidate.displayName || candidate.twitchUsername || candidate.riotId;
	}

	function isPlaceholderLobbyPlayer(candidate: DraftLobbyPlayer, rowIndex: number) {
		const placeholder = `Player ${rowIndex + 1}`;
		return candidate.displayName === placeholder || candidate.riotId === placeholder;
	}

	function inputValue(candidate: DraftLobbyPlayer, rowIndex: number) {
		return isPlaceholderLobbyPlayer(candidate, rowIndex) ? '' : playerName(candidate);
	}

	function playerRankBucket(candidate: DraftLobbyPlayer): RankBucket {
		return rankOptions.some((option: RankOption) => option.value === candidate.rankBucket)
			? candidate.rankBucket
			: 'Unranked';
	}

	function commit(event: Event) {
		onNameCommit(index, (event.currentTarget as HTMLInputElement).value);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		onNameCommit(index, (event.currentTarget as HTMLInputElement).value);
		(event.currentTarget as HTMLInputElement).blur();
	}
</script>

{#if player}
	{@const opggUrl = toOpggUrl(player.riotId, opggRegion)}
	<article class="inhouse-player-row" role="listitem">
		<div class="inhouse-player-cell">
			<label class="inhouse-player-input" for={`inhouse-player-${index}`}>
				<span class="sr-only">Player {index + 1}</span>
				<input
					id={`inhouse-player-${index}`}
					type="text"
					value={inputValue(player, index)}
					placeholder={`Player ${index + 1}`}
					disabled={!canEdit}
					autocomplete="off"
					spellcheck="false"
					onblur={commit}
					onkeydown={handleKeydown}
				/>
			</label>
			<div class="inhouse-player-tools">
				{#if opggUrl}
					<a
						href={opggUrl}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`Open OP.GG for ${player.riotId}`}
					>
						OP
					</a>
				{/if}
				<button
					type="button"
					aria-label={`Remove ${playerName(player)}`}
					disabled={!canEdit}
					onclick={() => onRemove(player.lobbyId)}
				>
					X
				</button>
			</div>
		</div>

		<span class={`inhouse-match-chip ${player.source === 'known' ? 'is-matched' : ''}`}>
			{player.source === 'known' ? 'Matched' : 'Manual'}
		</span>

		<div class="inhouse-role-tiles" role="group" aria-label={`Primary position for ${playerName(player)}`}>
			{#each coreRoles as role}
				<button
					type="button"
					class:active={player.primaryRole === role}
					class:secondary={player.secondaryRole === role}
					aria-pressed={player.primaryRole === role}
					disabled={!canEdit}
					title={`${role} primary`}
					onclick={() => onRoleChange(player.lobbyId, role)}
				>
					{roleShortLabels[role]}
				</button>
			{/each}
		</div>

		<div class="inhouse-rank-tiles" role="group" aria-label={`Rank bucket for ${playerName(player)}`}>
			{#each rankOptions as option}
				<button
					type="button"
					class:active={playerRankBucket(player) === option.value}
					aria-pressed={playerRankBucket(player) === option.value}
					disabled={!canEdit}
					title={option.label}
					onclick={() => onRankChange(player.lobbyId, option.value)}
				>
					{option.shortLabel}
				</button>
			{/each}
		</div>
	</article>
{:else}
	<article class="inhouse-player-row is-empty" role="listitem">
		<div class="inhouse-player-cell">
			<label
				class="inhouse-player-input inhouse-player-input--empty"
				for={`inhouse-player-${index}`}
			>
				<span class="sr-only">Player {index + 1}</span>
				<input
					id={`inhouse-player-${index}`}
					type="text"
					value=""
					placeholder={`Player ${index + 1}`}
					disabled={!canEdit}
					autocomplete="off"
					spellcheck="false"
					onblur={commit}
					onkeydown={handleKeydown}
				/>
			</label>
		</div>

		<span class="inhouse-match-chip">Not Found</span>

		<div class="inhouse-role-tiles" aria-hidden="true">
			{#each coreRoles as role}
				<button type="button" disabled>{roleShortLabels[role]}</button>
			{/each}
		</div>

		<div class="inhouse-rank-tiles" aria-hidden="true">
			{#each rankOptions as option}
				<button type="button" disabled>{option.shortLabel}</button>
			{/each}
		</div>
	</article>
{/if}

<style>
	.inhouse-player-row {
		display: grid;
		width: 100%;
		min-height: 52px;
		grid-template-columns: var(--inhouse-board-columns);
		align-items: center;
		gap: var(--inhouse-gap);
		border-radius: 5px;
		background: rgba(255, 255, 255, 0.025);
		padding: 0.3rem 0;
		box-shadow: none;
	}

	.inhouse-player-row:hover {
		background: rgba(255, 255, 255, 0.055);
	}

	.inhouse-player-row.is-empty {
		background: rgba(255, 255, 255, 0.018);
	}

	.inhouse-player-cell {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.45rem;
		min-width: 0;
	}

	.inhouse-player-input {
		display: grid;
		min-width: 0;
		height: 2.35rem;
		align-content: center;
		border: 1px solid rgba(255, 255, 255, 0.22);
		border-radius: 6px;
		background: rgba(244, 247, 251, 0.97);
		padding: 0 0.7rem;
		color: #17202d;
		box-shadow: 0 8px 20px rgba(0, 0, 0, 0.16);
	}

	.inhouse-player-input input {
		width: 100%;
		min-width: 0;
		border: 0;
		background: transparent;
		color: #17202d;
		font: inherit;
		font-size: 0.95rem;
		font-weight: 850;
		outline: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.inhouse-player-input input::placeholder {
		color: rgba(23, 32, 45, 0.56);
	}

	.inhouse-player-input input:disabled {
		cursor: not-allowed;
		opacity: 0.52;
	}

	.inhouse-player-input--empty {
		color: rgba(23, 32, 45, 0.7);
	}

	.inhouse-player-tools {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
	}

	.inhouse-player-tools a,
	.inhouse-player-tools button,
	.inhouse-role-tiles button,
	.inhouse-rank-tiles button {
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

	.inhouse-player-tools a,
	.inhouse-player-tools button {
		display: inline-flex;
		width: 2rem;
		height: 2rem;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--border-default);
		background: var(--surface-panel-muted);
		color: var(--text-default);
		font-size: 0.68rem;
		font-weight: 950;
		text-decoration: none;
	}

	.inhouse-player-tools button {
		border-color: rgba(255, 82, 119, 0.26);
		color: #ffc0ce;
	}

	.inhouse-match-chip {
		display: inline-flex;
		height: 2.35rem;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--border-default);
		border-radius: 7px;
		background: var(--surface-panel-muted);
		color: var(--text-muted);
		font-size: 0.78rem;
		font-weight: 900;
	}

	.inhouse-match-chip.is-matched {
		border-color: rgba(94, 227, 161, 0.32);
		background: rgba(94, 227, 161, 0.1);
		color: #5ee3a1;
	}

	.inhouse-role-tiles,
	.inhouse-rank-tiles {
		display: grid;
		align-items: center;
		gap: 0.4rem;
	}

	.inhouse-role-tiles {
		grid-template-columns: repeat(5, minmax(0, 1fr));
	}

	.inhouse-rank-tiles {
		grid-template-columns: var(--inhouse-rank-columns);
		gap: var(--inhouse-rank-gap);
	}

	.inhouse-role-tiles button,
	.inhouse-rank-tiles button {
		height: 2.35rem;
		border: 1px solid var(--border-default);
		background: var(--surface-panel-muted);
		color: var(--text-default);
		font-size: 0.78rem;
		font-weight: 900;
		line-height: 1;
	}

	.inhouse-rank-tiles button {
		background: rgba(244, 247, 251, 0.98);
		color: #243040;
		font-size: 0.9rem;
	}

	.inhouse-role-tiles button.secondary {
		border-color: rgba(245, 193, 93, 0.4);
		color: #ffd986;
	}

	.inhouse-role-tiles button.active,
	.inhouse-rank-tiles button.active {
		border-color: color-mix(in srgb, var(--color-accent) 70%, transparent);
		background: var(--color-accent);
		color: #000000;
		box-shadow: var(--shadow-accent);
	}

	.inhouse-player-tools button:disabled,
	.inhouse-role-tiles button:disabled,
	.inhouse-rank-tiles button:disabled {
		cursor: not-allowed;
		opacity: 0.52;
	}
</style>
