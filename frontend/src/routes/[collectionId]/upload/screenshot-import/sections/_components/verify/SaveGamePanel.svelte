<script lang="ts">
	type TournamentOption = {
		tournamentId: string;
		name: string;
		stages?: Array<{ stageId: string; name: string }>;
	};

	const props = $props<{
		tournaments: TournamentOption[];
		saveScope: 'pickup' | 'tournament';
		saveTournamentId: string;
		saveTournamentStage: string;
		saveSlug: string;
		saveRunning: boolean;
		saveError: string | null;
		saveSuccess: string | null;
		onSetScope: (scope: 'pickup' | 'tournament') => void;
		onSetTournamentId: (value: string) => void;
		onSetTournamentStage: (value: string) => void;
		onSetSlug: (value: string) => void;
		onSave: () => void;
	}>();

	const tournaments = $derived(props.tournaments ?? []);
	const saveScope = $derived(props.saveScope);
	const saveTournamentId = $derived(props.saveTournamentId ?? '');
	const saveTournamentStage = $derived(props.saveTournamentStage ?? '');
	const saveSlug = $derived(props.saveSlug ?? '');
	const saveRunning = $derived(props.saveRunning ?? false);
	const saveError = $derived(props.saveError ?? null);
	const saveSuccess = $derived(props.saveSuccess ?? null);
	const onSetScope = $derived(props.onSetScope);
	const onSetTournamentId = $derived(props.onSetTournamentId);
	const onSetTournamentStage = $derived(props.onSetTournamentStage);
	const onSetSlug = $derived(props.onSetSlug);
	const onSave = $derived(props.onSave);

	const selectedTournament = $derived(
		tournaments.find((t: TournamentOption) => t.tournamentId === saveTournamentId) ?? null
	);
	const stageOptions = $derived(selectedTournament?.stages ?? []);
</script>

<div
	class="mt-4 grid gap-4 rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-4 md:grid-cols-[220px_1fr] md:items-end"
>
	<div class="space-y-3">
		<div class="space-y-1">
			<label for="save-scope" class="text-[10px] font-semibold text-zinc-500">Season</label>
			<select
				id="save-scope"
				class="ui-input w-full"
				value={saveScope}
				onchange={(event) =>
					onSetScope(
						((event.currentTarget as HTMLSelectElement).value as 'pickup' | 'tournament') ??
							'pickup'
					)}
			>
				<option value="pickup">Inhouse</option>
				<option value="tournament">Tournament</option>
			</select>
		</div>

		<div class="space-y-1">
			<label for="save-slug" class="text-[10px] font-semibold text-zinc-500">Name / Title</label>
			<input
				id="save-slug"
				type="text"
				value={saveSlug}
				placeholder="Name"
				class="ui-input w-full"
				oninput={(event) => onSetSlug((event.currentTarget as HTMLInputElement).value)}
			/>
		</div>
	</div>

	<div class="grid gap-3 md:grid-cols-3">
		<div class="space-y-1">
			<label for="save-tournament" class="text-[10px] font-semibold text-zinc-500">
				Tournament
			</label>
			<select
				id="save-tournament"
				class="ui-input w-full disabled:opacity-60"
				disabled={saveScope !== 'tournament'}
				value={saveTournamentId}
				onchange={(event) => onSetTournamentId((event.currentTarget as HTMLSelectElement).value)}
			>
				<option value="">Select tournament</option>
				{#each tournaments as tournament}
					<option value={tournament.tournamentId}>{tournament.name}</option>
				{/each}
			</select>
		</div>
		<div class="space-y-1">
			<label for="save-stage" class="text-[10px] font-semibold text-zinc-500">Stage</label>
			<select
				id="save-stage"
				class="ui-input w-full disabled:opacity-60"
				disabled={saveScope !== 'tournament' || !stageOptions.length}
				value={saveTournamentStage}
				onchange={(event) => onSetTournamentStage((event.currentTarget as HTMLSelectElement).value)}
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
			onclick={onSave}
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
