<script lang="ts">
	// store
	import { bracket, config, setFormat, setTeamCount, shuffleTeams } from '$lib/stores/bracket';
	import { get } from 'svelte/store';

	// local UI state
	let teams = get(bracket).teams.length;
	let format: 'single' | 'double' | 'swiss' = get(bracket).format;
	const teamCaps: Record<'single' | 'double' | 'swiss', number> = {
		single: 16,
		double: 8,
		swiss: 16
	};
	$: maxTeams = teamCaps[format];

	const formats: Array<{ id: 'single' | 'double' | 'swiss'; label: string }> = [
		{ id: 'single', label: 'Single Elimination' },
		{ id: 'double', label: 'Double Elimination' },
		{ id: 'swiss', label: 'Swiss Stage' }
	];

	const series = [
		{ id: 'bo1', label: 'Best-of-1' },
		{ id: 'bo3', label: 'Best-of-3' },
		{ id: 'bo5', label: 'Best-of-5' }
	] as const;

	function clampTeams(n: number, cap = maxTeams) {
		return Math.max(4, Math.min(n, cap));
	}

	function onFormat(f: 'single' | 'double' | 'swiss') {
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

	$: {
		const capped = clampTeams(teams);
		if (teams !== capped) {
			teams = capped;
			setTeamCount(capped);
		}
	}
</script>

<div class="rounded-2xl border border-white/5 bg-white/[0.02] p-4 backdrop-blur">
	<div class="flex flex-wrap items-center gap-3">
		<!-- format tabs -->
		<div class="flex items-center gap-1 rounded-lg bg-white/[0.03] p-1">
			{#each formats as f}
				<button
					class="rounded-md px-3 py-1.5 text-sm transition-colors"
					class:selected={format === f.id}
					on:click={() => onFormat(f.id)}
				>
					{f.label}
				</button>
			{/each}
		</div>

		<div class="h-6 w-px bg-white/10"></div>

		<!-- teams slider -->
		<div class="flex items-center gap-2">
			<span class="text-xs text-white/60">Teams</span>
			<input
				type="range"
				min="4"
				max={maxTeams}
				step="1"
				bind:value={teams}
				on:input={(e: any) => onTeams(+e.target.value)}
				class="w-52"
			/>
			<span class="text-xs tabular-nums">{teams}</span>
			<button class="ml-2 rounded-md bg-white/[0.06] px-2 py-1 text-xs" on:click={shuffleTeams}>
				Shuffle
			</button>
		</div>

		<div class="h-6 w-px bg-white/10"></div>

		<!-- default series selector -->
		<div class="flex items-center gap-2">
			<span class="text-xs text-white/60">Default Series</span>
			<select
				class="rounded-md bg-white/[0.06] px-2 py-1 text-sm"
				on:change={(e: any) => config.update((c) => ({ ...c, seriesDefault: e.target.value }))}
			>
				{#each series as s}
					<option value={s.id} selected={$config.seriesDefault === s.id}>{s.label}</option>
				{/each}
			</select>
		</div>
	</div>
</div>

<style>
	.selected {
		background: linear-gradient(90deg, rgba(99, 102, 241, 0.2), rgba(59, 130, 246, 0.2));
		color: white;
	}
</style>
