<script lang="ts">
	import {
		bracket,
		config,
		setFormat,
		setTeamCount,
		shuffleTeams,
		setSeriesForRound
	} from '$lib/stores/bracket';
	import { derived, get } from 'svelte/store';
	import { onMount, tick } from 'svelte';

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

	type SeriesId = (typeof series)[number]['id'];
	const labelById = Object.fromEntries(series.map((s) => [s.id, s.label])) as Record<
		SeriesId,
		string
	>;

	const MIN_TEAMS = 4;

	export let showAdvanced = true;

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

	$: {
		const capped = clampTeams(teams);
		if (teams !== capped) {
			teams = capped;
			setTeamCount(capped);
		}
	}

	const maxRounds = derived(bracket, ($b) => $b.rounds);

	/* ------------------ dropdown: Round Rules (per round) ------------------ */
	let rrOpen: Record<number, boolean> = {};
	let rrActiveIdx: Record<number, number> = {};

	function currentIdxForRound(r: number): number {
		const id = (get(config).bestOfByRound?.[r] ?? get(config).seriesDefault) as SeriesId;
		const idx = series.findIndex((s) => s.id === id);
		return idx >= 0 ? idx : 0;
	}
	function openRR(r: number) {
		rrActiveIdx[r] = currentIdxForRound(r);
		rrOpen[r] = true;
	}
	async function openRRAndFocus(r: number) {
		openRR(r);
		await tick();
		(document.getElementById(`rr-listbox-${r}`) as HTMLDivElement | null)?.focus();
	}
	function closeRR(r: number) {
		rrOpen[r] = false;
	}
	function chooseRR(r: number, id: SeriesId) {
		setSeriesForRound(r, id);
		closeRR(r);
	}

	function onRRButtonKey(r: number, e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			openRRAndFocus(r);
		}
	}
	function onRRListKey(r: number, e: KeyboardEvent) {
		if (!rrOpen[r]) return;
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			rrActiveIdx[r] = ((rrActiveIdx[r] ?? 0) + 1) % series.length;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			rrActiveIdx[r] = ((rrActiveIdx[r] ?? 0) - 1 + series.length) % series.length;
		} else if (e.key === 'Enter') {
			e.preventDefault();
			chooseRR(r, series[rrActiveIdx[r] ?? 0].id);
		} else if (e.key === 'Escape' || e.key === 'Tab') {
			closeRR(r);
		}
	}

	/* ------------------ Click-outside for all popovers ------------------ */
	function onDocPointer(e: PointerEvent) {
		const t = e.target as HTMLElement;
		// if the click isn't inside any element marked data-popover, close all
	if (!t.closest('[data-popover]')) {
		// close every round popover
		for (const k in rrOpen) rrOpen[k as unknown as number] = false;
	}
}
	onMount(() => {
		document.addEventListener('pointerdown', onDocPointer);
		return () => document.removeEventListener('pointerdown', onDocPointer);
	});
</script>

<div
	class="border-white/8 space-y-4 rounded-3xl border bg-white/[0.03] p-6 shadow-[0_24px_80px_rgba(5,12,28,0.45)]"
>
	{#if showAdvanced}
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
				<label
					class="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400"
				>
					<span>Teams</span>
					<input
						type="range"
						min={MIN_TEAMS}
						max={maxTeams}
						step="1"
						bind:value={teams}
						on:input={(e: Event) =>
							onTeams(Number.parseInt((e.target as HTMLInputElement).value, 10))}
						class="team-slider h-1 w-48 appearance-none"
						style={`background: linear-gradient(90deg, rgba(14,101,241,0.95) 0%, rgba(14,101,241,0.95) ${teamFill}%, rgba(15,23,42,0.55) ${teamFill}%, rgba(15,23,42,0.55) 100%)`}
					/>
				</label>
				<span
					class="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-xs tabular-nums text-slate-200"
				>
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
		</div>
	{/if}

	<div class="pt-3">
		{#if $maxRounds > 0}
			<div class="flex flex-wrap items-center gap-3">
				<span class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-400">
					Round Rules
				</span>

				{#each Array.from({ length: $maxRounds }) as _, i}
					{#key i}
						<!-- round i+1  dropdown -->
						<div class="flex items-center gap-2" data-popover={`round-${i + 1}`}>
							<span class="text-xs font-semibold text-slate-200">Round {i + 1}</span>

							<div class="relative">
								<button
									id={`rr-trigger-${i + 1}`}
									type="button"
									class="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.1]
										px-2 py-1 text-xs font-semibold text-slate-100 hover:border-white/20
										focus:border-pink-400/60 focus:outline-none"
									aria-haspopup="listbox"
									aria-expanded={!!rrOpen[i + 1]}
									aria-controls={`rr-listbox-${i + 1}`}
									on:click={() => (rrOpen[i + 1] ? closeRR(i + 1) : openRRAndFocus(i + 1))}
									on:keydown={(e) => onRRButtonKey(i + 1, e)}
								>
									{labelById[($config.bestOfByRound[i + 1] ?? $config.seriesDefault) as SeriesId]}
									<span class="-mr-1 text-slate-400">▾</span>
								</button>

								{#if rrOpen[i + 1]}
									<div
										id={`rr-listbox-${i + 1}`}
										role="listbox"
										tabindex="-1"
										on:keydown={(e) => onRRListKey(i + 1, e)}
										class="absolute z-50 mt-1 w-40 overflow-hidden rounded-xl border border-white/10
											bg-slate-950/95 shadow-[0_20px_60px_rgba(0,0,0,0.45)] backdrop-blur
											supports-[backdrop-filter]:bg-slate-950/75"
										aria-activedescendant={`rr-${i + 1}-${series[rrActiveIdx[i + 1] ?? 0].id}`}
									>
										{#each series as s, j}
											<button
												id={`rr-${i + 1}-${s.id}`}
												role="option"
												type="button"
												aria-selected={$config.bestOfByRound[i + 1] === s.id}
												class={`block w-full cursor-pointer px-3 py-2 text-left text-xs
													${(rrActiveIdx[i + 1] ?? 0) === j ? 'bg-white/[0.08] text-white' : 'text-slate-200 hover:bg-white/[0.06]'}
													${$config.bestOfByRound[i + 1] === s.id ? 'font-semibold' : ''}`}
												on:mouseenter={() => (rrActiveIdx[i + 1] = j)}
												on:click={() => chooseRR(i + 1, s.id)}
											>
												{s.label}
											</button>
										{/each}
									</div>
								{/if}
							</div>
						</div>
					{/key}
				{/each}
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
		border: 2px solid rgba(15, 118, 255, 0.55);
		box-shadow: 0 0 12px rgba(14, 101, 241, 0.4);
		cursor: pointer;
	}

	.team-slider::-moz-range-thumb {
		height: 1.1rem;
		width: 1.1rem;
		margin-top: 0;
		border-radius: 9999px;
		background: #0e65f1;
		border: 2px solid rgba(15, 118, 255, 0.55);
		box-shadow: 0 0 12px rgba(14, 101, 241, 0.4);
		cursor: pointer;
	}

	.team-slider::-webkit-slider-runnable-track,
	.team-slider::-moz-range-track {
		height: 0.5rem;
		border-radius: 9999px;
		background: transparent;
	}
</style>







