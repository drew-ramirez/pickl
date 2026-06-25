<!-- src/routes/dev/screenshot-import/sections/VerifyAssignmentsSection.svelte -->
<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import EditableMatchStats from '$lib/components/matches/EditableMatchStats.svelte';
	import type { PlayerRow, TeamSide } from '../types';
	import type { PlayerLine, TeamSummary } from '$lib/types/matches';

	const props = $props<{
		players: PlayerRow[];
		teamNames: Record<TeamSide, string>;
		teamOrder?: TeamSide[];
		pendingChampionSwap: string | null;
		pendingStatsSwap: string | null;
		editablePlayers: Array<PlayerLine & { id: string; slot: number }>;
		editableTeams: { blue: TeamSummary; red: TeamSummary } | null;
		exportPreview: string;
		copyFeedback: string;
		teamDisplayNames: Record<TeamSide, string>;
		team1Side: 'Blue Side' | 'Red Side';
		tournaments?: Array<{
			tournamentId: string;
			name: string;
			stages?: Array<{ stageId: string; name: string }>;
		}>;
		firstBloodId: string | null;
		saveScope: 'pickup' | 'tournament';
		saveTournamentId: string;
		saveTournamentStage: string;
		saveSlug: string;
		saveRunning: boolean;
		saveError: string | null;
		saveSuccess: string | null;
	}>();

	const players = $derived(props.players ?? []);
	const teamNames = $derived(props.teamNames);
	const team1Side = $derived(props.team1Side);
	const pendingChampionSwap = $derived(props.pendingChampionSwap);
	const pendingStatsSwap = $derived(props.pendingStatsSwap);
	const editablePlayers = $derived(props.editablePlayers ?? []);
	const editableTeams = $derived(props.editableTeams);
	const exportPreview = $derived(props.exportPreview ?? '');
	const copyFeedback = $derived(props.copyFeedback ?? '');
	const teamDisplayNames = $derived(props.teamDisplayNames);
	const tournaments = $derived(props.tournaments ?? []);
	const firstBloodId = $derived(props.firstBloodId ?? null);
	const saveScope = $derived(props.saveScope);
	const saveTournamentId = $derived(props.saveTournamentId ?? '');
	const saveTournamentStage = $derived(props.saveTournamentStage ?? '');
	const saveSlug = $derived(props.saveSlug ?? '');
	const saveRunning = $derived(props.saveRunning ?? false);
	const saveError = $derived(props.saveError ?? null);
	const saveSuccess = $derived(props.saveSuccess ?? null);

	const dispatch = createEventDispatcher<{
		toggleSwap: { id: string };
		toggleStatsSwap: { id: string };
		statChange: { id: string; field: string; value: string | number | boolean };
		copy: void;
		setScope: { scope: 'pickup' | 'tournament' };
		setFirstBlood: { id: string | null };
		setTeamDisplayName: { side: TeamSide; value: string };
		setTournamentId: { value: string };
		setTournamentStage: { value: string };
		setSlug: { value: string };
		save: void;
		clear: void;
	}>();

	const toggleSwap = (id: string) => {
		dispatch('toggleSwap', { id });
	};

	const toggleStatsSwap = (id: string) => {
		dispatch('toggleStatsSwap', { id });
	};

	const changeStat = (id: string, field: string, value: string | number | boolean) => {
		dispatch('statChange', { id, field, value });
	};

	const copyPayload = () => dispatch('copy');
	const clearOverrides = () => dispatch('clear');
	const setScope = (scope: 'pickup' | 'tournament') => dispatch('setScope', { scope });
	const setFirstBlood = (id: string | null) => dispatch('setFirstBlood', { id });
	const setTeamDisplayName = (side: TeamSide, value: string) =>
		dispatch('setTeamDisplayName', { side, value });
	const setTournamentId = (value: string) => dispatch('setTournamentId', { value });
	const setTournamentStage = (value: string) => dispatch('setTournamentStage', { value });
	const setSlug = (value: string) => dispatch('setSlug', { value });
	const save = () => dispatch('save');

	const tournamentOptions = $derived(tournaments ?? []);
	const selectedTournament = $derived(
		tournamentOptions.find((t: { tournamentId: string }) => t.tournamentId === saveTournamentId) ??
			null
	);
	const stageOptions = $derived(selectedTournament?.stages ?? []);
</script>

<section class="rounded-lg border border-zinc-800 bg-zinc-950 p-6">
	<header class="mb-6 flex flex-wrap items-center justify-between gap-4">
		<div>
			<p class="text-xs font-semibold text-zinc-500">Step 4</p>
			<h2 class="text-xl font-semibold text-[var(--text-default)]">Verify parser assignments</h2>
			<p class="text-xs text-[var(--text-muted)]">
				Use swaps or inline edits to fix any mismatched champion/summoner pairs or stat columns.
			</p>
		</div>
		<div class="flex flex-col items-end gap-2">
			{#if pendingChampionSwap || pendingStatsSwap}
				<span
					class="rounded-md border border-amber-500/50 bg-amber-50 px-3 py-1 text-xs text-amber-800"
				>
					{#if pendingChampionSwap}Swap mode active: choose the destination row.{/if}
					{#if pendingStatsSwap}Stats swap active: choose another stat block.{/if}
				</span>
			{/if}
			<button
				type="button"
				class="ui-button ui-button--ghost min-h-8 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50"
				onclick={clearOverrides}
				disabled={!exportPreview}
			>
				Clear all edits
			</button>
		</div>
	</header>

	<div class="mb-4 flex flex-wrap items-center gap-3">
		<div class="grid gap-2 sm:grid-cols-2 sm:items-end">
			<div>
				<p class="text-[10px] font-semibold text-zinc-500">
					Team 1 name ({team1Side === 'Blue Side' ? 'Blue Side' : 'Red Side'})
				</p>
				<input
					type="text"
					class="ui-input w-[240px]"
					placeholder="Team 1 display name"
					value={team1Side === 'Blue Side' ? teamDisplayNames.blue : teamDisplayNames.red}
					oninput={(event) =>
						setTeamDisplayName(
							team1Side === 'Blue Side' ? 'blue' : 'red',
							(event.currentTarget as HTMLInputElement).value
						)}
				/>
			</div>
			<div>
				<p class="text-[10px] font-semibold text-zinc-500">
					Team 2 name ({team1Side === 'Blue Side' ? 'Red Side' : 'Blue Side'})
				</p>
				<input
					type="text"
					class="ui-input w-[240px]"
					placeholder="Team 2 display name"
					value={team1Side === 'Blue Side' ? teamDisplayNames.red : teamDisplayNames.blue}
					oninput={(event) =>
						setTeamDisplayName(
							team1Side === 'Blue Side' ? 'red' : 'blue',
							(event.currentTarget as HTMLInputElement).value
						)}
				/>
			</div>
		</div>

		<div>
			<p class="text-[10px] font-semibold text-zinc-500">First Blood</p>
			<select
				class="ui-input w-[240px]"
				value={props.firstBloodId ?? ''}
				onchange={(event) =>
					setFirstBlood((event.currentTarget as HTMLSelectElement).value || null)}
			>
				<option value="">None</option>
				{#each players as p (p.id)}
					<option value={p.id}>
						{p.team === 'blue' ? 'Blue' : 'Red'}
						{p.slot.toString().padStart(2, '0')} — {p.champion || 'Champ'} / {p.summoner ||
							'Summoner'}
					</option>
				{/each}
			</select>
		</div>
	</div>

	<div class="mt-6">
		{#if editableTeams}
			<EditableMatchStats
				players={editablePlayers}
				teams={editableTeams}
				onChange={(id, field, value) => changeStat(id as string, field as string, value)}
				onSwapPlayer={(id) => toggleSwap(id as string)}
				onSwapStats={(id) => toggleStatsSwap(id as string)}
				pendingPlayerSwap={pendingChampionSwap}
				{pendingStatsSwap}
			/>
		{:else}
			<p class="text-sm text-[var(--text-muted)]">Load parser output to edit stats.</p>
		{/if}
	</div>
</section>

<section class="mt-6 rounded-lg border border-zinc-800 bg-zinc-950 p-5">
	<header class="mb-4 flex flex-wrap items-center justify-between gap-3">
		<div>
			<p class="text-xs font-semibold text-zinc-500">Live payload</p>
			<h3 class="text-lg font-semibold text-[var(--text-default)]">
				Export preview (auto-updates)
			</h3>
		</div>
		<div class="flex items-center gap-3">
			<button
				type="button"
				class="ui-button min-h-8 px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
				onclick={copyPayload}
				disabled={!exportPreview}
			>
				Copy payload
			</button>
			{#if copyFeedback}
				<span class="text-xs font-semibold text-emerald-700">{copyFeedback}</span>
			{/if}
		</div>
	</header>

	{#if exportPreview}
		<textarea
			class="min-h-[32rem] w-full rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-4 font-mono text-xs text-[var(--text-default)]"
			readonly
			value={exportPreview}
		></textarea>

		<div
			class="mt-4 grid gap-4 rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-4 md:grid-cols-[220px_1fr] md:items-end"
		>
			<div class="space-y-3">
				<div class="space-y-1">
					<p class="text-[10px] font-semibold text-zinc-500">Season</p>
					<select
						class="ui-input w-full"
						value={saveScope}
						onchange={(event) =>
							setScope(
								((event.currentTarget as HTMLSelectElement).value as 'pickup' | 'tournament') ??
									'pickup'
							)}
					>
						<option value="pickup">Inhouse</option>
						<option value="tournament">Tournament</option>
					</select>
				</div>

				<div class="space-y-1">
					<p class="text-[10px] font-semibold text-zinc-500">Name / Title</p>
					<input
						type="text"
						value={saveSlug}
						placeholder="Name"
						class="ui-input w-full"
						oninput={(event) => setSlug((event.currentTarget as HTMLInputElement).value)}
					/>
				</div>
			</div>

			<div class="grid gap-3 md:grid-cols-3">
				<div class="space-y-1">
					<p class="text-[10px] font-semibold text-zinc-500">Tournament</p>
					<select
						class="ui-input w-full disabled:opacity-60"
						disabled={saveScope !== 'tournament'}
						value={saveTournamentId}
						onchange={(event) => setTournamentId((event.currentTarget as HTMLSelectElement).value)}
					>
						<option value="">Select tournament</option>
						{#each tournamentOptions as t}
							<option value={t.tournamentId}>{t.name}</option>
						{/each}
					</select>
				</div>
				<div class="space-y-1">
					<p class="text-[10px] font-semibold text-zinc-500">Stage</p>
					<select
						class="ui-input w-full disabled:opacity-60"
						disabled={saveScope !== 'tournament' || !stageOptions.length}
						value={saveTournamentStage}
						onchange={(event) =>
							setTournamentStage((event.currentTarget as HTMLSelectElement).value)}
					>
						<option value="">{stageOptions.length ? 'Select stage' : 'No stages'}</option>
						{#each stageOptions as stage}
							<option value={stage.stageId}>{stage.name}</option>
						{/each}
					</select>
				</div>
			</div>

			<div class="flex flex-wrap items-center gap-3 md:col-span-2">
				<button
					type="button"
					class="ui-button ui-button--success"
					onclick={save}
					disabled={saveRunning}
				>
					{saveRunning ? 'Saving...' : 'Save to collection'}
				</button>
				{#if saveError}
					<span class="text-sm font-semibold text-rose-600">{saveError}</span>
				{:else if saveSuccess}
					<span class="text-sm font-semibold text-emerald-700">{saveSuccess}</span>
				{/if}
			</div>
		</div>
	{:else}
		<p class="text-sm text-[var(--text-muted)]">
			Run the parser to populate the live payload viewer.
		</p>
	{/if}
</section>
