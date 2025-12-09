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
	const teamOrder = $derived(props.teamOrder ?? (['blue', 'red'] as TeamSide[]));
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

	const dispatch = createEventDispatcher();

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

<section
	class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40"
>
	<header class="mb-6 flex flex-wrap items-center justify-between gap-4">
		<div>
			<p class="text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase">Step 4</p>
			<h2 class="text-xl font-semibold text-slate-50">Verify parser assignments</h2>
			<p class="text-xs text-slate-400">
				Use swaps or inline edits to fix any mismatched champion/summoner pairs or stat columns.
			</p>
		</div>
			<div class="flex flex-col items-end gap-2">
				{#if pendingChampionSwap || pendingStatsSwap}
					<span
						class="rounded-full border border-amber-500/50 bg-amber-500/5 px-3 py-1 text-xs text-amber-100"
					>
					{#if pendingChampionSwap}Swap mode active: choose the destination row.{/if}
					{#if pendingStatsSwap}Stats swap active: choose another stat block.{/if}
				</span>
			{/if}
			<button
				type="button"
				class="rounded-md border border-slate-700/70 bg-slate-900/70 px-3 py-1 text-xs font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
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
					<p class="text-[10px] font-semibold tracking-[0.3em] text-slate-500 uppercase">
						Team 1 name ({team1Side === 'Blue Side' ? 'Blue Side' : 'Red Side'})
					</p>
					<input
						type="text"
						class="w-[240px] rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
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
				<p class="text-[10px] font-semibold tracking-[0.3em] text-slate-500 uppercase">
					Team 2 name ({team1Side === 'Blue Side' ? 'Red Side' : 'Blue Side'})
				</p>
				<input
					type="text"
					class="w-[240px] rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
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
				<p class="text-[10px] font-semibold tracking-[0.3em] text-slate-500 uppercase">
					First Blood
				</p>
				<select
					class="w-[240px] rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
					value={props.firstBloodId ?? ''}
					onchange={(event) => setFirstBlood((event.currentTarget as HTMLSelectElement).value || null)}
				>
					<option value="">None</option>
					{#each players as p (p.id)}
						<option value={p.id}>
							{p.team === 'blue' ? 'Blue' : 'Red'} {p.slot.toString().padStart(2, '0')} — {p.champion || 'Champ'} / {p.summoner || 'Summoner'}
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
					pendingStatsSwap={pendingStatsSwap}
				/>
			{:else}
				<p class="text-sm text-slate-400">Load parser output to edit stats.</p>
			{/if}
		</div>
</section>

<section class="mt-6 rounded-3xl border border-slate-800/70 bg-slate-950/70 p-6">
	<header class="mb-4 flex flex-wrap items-center justify-between gap-3">
		<div>
			<p class="text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase">Live payload</p>
			<h3 class="text-lg font-semibold text-slate-50">Export preview (auto-updates)</h3>
		</div>
		<div class="flex items-center gap-3">
			<button
				type="button"
				class="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
				onclick={copyPayload}
				disabled={!exportPreview}
			>
				Copy payload
			</button>
			{#if copyFeedback}
				<span class="text-xs font-semibold text-emerald-300">{copyFeedback}</span>
			{/if}
		</div>
	</header>

	{#if exportPreview}
		<textarea
			class="min-h-[32rem] w-full rounded-2xl border border-slate-800 bg-slate-950/80 p-4 font-mono text-xs text-pink-100"
			readonly
			value={exportPreview}
		></textarea>

		<div class="mt-4 grid gap-4 rounded-2xl border border-slate-800/70 bg-slate-950/60 p-4 md:grid-cols-[220px_1fr] md:items-end">
			<div class="space-y-3">
				<div class="space-y-1">
					<p class="text-[10px] font-semibold tracking-[0.3em] text-slate-500 uppercase">Scope</p>
					<select
						class="w-full rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
						value={saveScope}
						onchange={(event) => setScope(((event.currentTarget as HTMLSelectElement).value as 'pickup' | 'tournament') ?? 'pickup')}
					>
						<option value="pickup">Inhouse</option>
						<option value="tournament">Tournament</option>
					</select>
				</div>

				<div class="space-y-1">
					<p class="text-[10px] font-semibold tracking-[0.3em] text-slate-500 uppercase">Name / Title</p>
					<input
						type="text"
						value={saveSlug}
						placeholder="Name"
						class="w-full rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
						oninput={(event) => setSlug((event.currentTarget as HTMLInputElement).value)}
					/>
				</div>
			</div>

			<div class="grid gap-3 md:grid-cols-3">
				<div class="space-y-1">
					<p class="text-[10px] font-semibold tracking-[0.3em] text-slate-500 uppercase">Tournament</p>
					<select
						class="w-full rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500 disabled:opacity-60"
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
					<p class="text-[10px] font-semibold tracking-[0.3em] text-slate-500 uppercase">Stage</p>
					<select
						class="w-full rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500 disabled:opacity-60"
						disabled={saveScope !== 'tournament' || !stageOptions.length}
						value={saveTournamentStage}
						onchange={(event) => setTournamentStage((event.currentTarget as HTMLSelectElement).value)}
					>
						<option value="">{stageOptions.length ? 'Select stage' : 'No stages'}</option>
						{#each stageOptions as stage}
							<option value={stage.stageId}>{stage.name}</option>
						{/each}
					</select>
				</div>
			</div>

			<div class="md:col-span-2 flex flex-wrap items-center gap-3">
				<button
					type="button"
					class="rounded-lg border border-pink-500/70 bg-pink-600/80 px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
					onclick={save}
					disabled={saveRunning}
				>
					{saveRunning ? 'Saving…' : 'Save to collection'}
				</button>
				{#if saveError}
					<span class="text-sm font-semibold text-rose-300">{saveError}</span>
				{:else if saveSuccess}
					<span class="text-sm font-semibold text-emerald-300">{saveSuccess}</span>
				{/if}
			</div>
		</div>
	{:else}
		<p class="text-sm text-slate-500">Run the parser to populate the live payload viewer.</p>
	{/if}
</section>
