<script lang="ts">
	import { bracket, config, setFormat, setTeamCount, shuffleTeams, setSeriesForRound } from "$lib/stores/bracket";
	import { derived, get } from "svelte/store";

	type FormatId = 'single' | 'double' | 'swiss';
	const teamCaps: Record<FormatId, number> = { single: 16, double: 8, swiss: 16 };

	const formats: Array<{ id: FormatId; label: string }> = [
		{ id: 'single', label: 'Single Elimination' },
		{ id: 'double', label: 'Double Elimination' },
		{ id: 'swiss', label: 'Swiss Stage' }
	];

	const series = [
		{ id: 'bo1', label: 'Best-of-1' },
		{ id: 'bo3', label: 'Best-of-3' },
		{ id: 'bo5', label: 'Best-of-5' }
	] as const;

	const MIN_TEAMS = 4;

	let teams = get(bracket).teams.length;
	let format: FormatId = get(bracket).format;

	$: maxTeams = teamCaps[format];
	$: teamFill = (() => {
		const denominator = Math.max(1, maxTeams - MIN_TEAMS);
		return ((teams - MIN_TEAMS) / denominator) * 100;
	})();

	function clampTeams(n: number, cap = maxTeams) {
		return Math.max(MIN_TEAMS, Math.min(n, cap));
	}

	function onFormat(f: FormatId) {
		format = f;
		setFormat(f);
		const cap = teamCaps[f];
		if (teams > cap) {
			const next = clampTeams(teams, cap);
			teams = next;
			setTeamCount(next);
		}
	}

	function onTeams(n: number) {
		const next = clampTeams(n);
		teams = next;
		setTeamCount(next);
	}

	$:{
		const capped = clampTeams(teams);
		if (teams !== capped) {
			teams = capped;
			setTeamCount(capped);
		}
	}

	const maxRounds = derived(bracket, ($b) => $b.rounds);

	function applyAll(s: 'bo1' | 'bo3' | 'bo5') {
		const r = get(maxRounds);
		const map = Object.fromEntries(Array.from({ length: r }).map((_, i) => [i + 1, s]));
		config.update((c) => ({ ...c, bestOfByRound: map }));
	}
</script>

<div class="space-y-4 rounded-3xl border border-white/8 bg-white/[0.03] p-6 shadow-[0_24px_80px_rgba(5,12,28,0.45)]">
	<div class="flex flex-wrap items-center gap-3">
		<div class="flex items-center gap-1 rounded-2xl bg-white/[0.03] p-1">
			{#each formats as f}
				<button
					type="button"
					on:click={() => onFormat(f.id)}
					class={`rounded-xl px-3 py-1.5 text-sm font-semibold transition-colors ${
						format === f.id
							? 'bg-gradient-to-r from-indigo-500/30 to-blue-500/30 text-white shadow-[0_0_20px_rgba(99,102,241,0.35)]'
							: 'text-slate-300 hover:text-slate-100'
					}`}
				>
					{f.label}
				</button>
			{/each}
		</div>

		<div class="hidden h-6 w-px bg-white/10 sm:block" aria-hidden="true"></div>

		<div class="flex items-center gap-3">
			<label class="flex items-center gap-2 text-xs font-semibold tracking-[0.3em] text-slate-400 uppercase">
				<span>Teams</span>
				<input
					type="range"
					min={MIN_TEAMS}
					max={maxTeams}
					step="1"
					bind:value={teams}
					on:input={(e: Event) => onTeams(Number.parseInt((e.target as HTMLInputElement).value, 10))}
					class="team-slider h-1 w-48 appearance-none"
					style={`background: linear-gradient(90deg, rgba(14,101,241,0.95) 0%, rgba(14,101,241,0.95) ${teamFill}%, rgba(15,23,42,0.55) ${teamFill}%, rgba(15,23,42,0.55) 100%)`}
				/>
			</label>
			<span class="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-xs tabular-nums text-slate-200">
				{teams}
			</span>
			<button
				type="button"
				on:click={shuffleTeams}
				class="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1 text-xs font-semibold text-slate-200 hover:border-pink-400/60 hover:text-pink-200"
			>
				Shuffle
			</button>
		</div>

		<div class="hidden h-6 w-px bg-white/10 md:block" aria-hidden="true"></div>

		<div class="flex items-center gap-2">
			<span class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
				Default Series
			</span>
			<select
				on:change={(e: Event) => config.update((c) => ({ ...c, seriesDefault: (e.target as HTMLSelectElement).value }))}
				class="rounded-lg border border-pink-500/40 bg-slate-950/90 px-4 py-1.5 text-sm font-semibold text-slate-100 shadow-[0_8px_24px_rgba(236,72,153,0.18)] transition focus:border-pink-400 focus:shadow-[0_0_20px_rgba(236,72,153,0.35)] focus:outline-none"
			>
				{#each series as s}
					<option value={s.id} selected={$config.seriesDefault === s.id}>{s.label}</option>
				{/each}
			</select>
		</div>
	</div>

	<div class="pt-3">
		{#if $maxRounds > 0}
			<div class="flex flex-wrap items-center gap-3">
				<span class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
					Round Rules
				</span>

				{#each Array.from({ length: $maxRounds }) as _, i}
					<div class="flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-2">
						<span class="text-xs font-semibold text-slate-200">Round {i + 1}</span>
						<select
							on:change={(e: Event) => setSeriesForRound(i + 1, (e.target as HTMLSelectElement).value)}
							class="rounded-lg border border-white/10 bg-white/[0.1] px-2 py-1 text-xs text-slate-100 focus:border-pink-500/60 focus:outline-none"
						>
							{#each series as s}
								<option value={s.id} selected={$config.bestOfByRound[i + 1] === s.id}>{s.label}</option>
							{/each}
						</select>
					</div>
				{/each}

				<div class="flex-1"></div>
				<button
					type="button"
					on:click={() => applyAll('bo3')}
					class="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-pink-400/60 hover:text-pink-200"
				>
					Apply default to all
				</button>
			</div>
		{:else}
			<p class="text-xs text-slate-400">
				Swiss stages use the default series length for every pairing.
			</p>
		{/if}
	</div>
</div>

<style>
	.team-slider {
		height: 0.5rem;
		border-radius: 9999px;
		background: rgba(14, 44, 94, 0.45);
	}

	.team-slider::-webkit-slider-thumb {
		appearance: none;
		height: 1.1rem;
		width: 1.1rem;
		margin-top: -0.3rem;
		border-radius: 9999px;
		background: #0e65f1;
		border: 2px solid rgba(15,118,255,0.55);
		box-shadow: 0 0 12px rgba(14,101,241,0.4);
		cursor: pointer;
	}

	.team-slider::-moz-range-thumb {
		height: 1.1rem;
		width: 1.1rem;
		margin-top: 0; /* firefox centers automatically */
		border-radius: 9999px;
		background: #0e65f1;
		border: 2px solid rgba(15,118,255,0.55);
		box-shadow: 0 0 12px rgba(14,101,241,0.4);
		cursor: pointer;
	}

	.team-slider::-webkit-slider-runnable-track {
		height: 0.5rem;
		border-radius: 9999px;
		background: transparent;
	}

	.team-slider::-moz-range-track {
		height: 0.5rem;
		border-radius: 9999px;
		background: transparent;
	}
</style>

