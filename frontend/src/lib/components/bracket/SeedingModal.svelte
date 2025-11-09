<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import { getFirstRoundMatchups, setFirstRoundMatchups } from '$lib/stores/bracket';
	import { saveBracketConfig } from '$lib/utils/bracket-config-api';
	import type { LiveTournamentSummary } from '$lib/controllers/live-bracket-controller';

	

	const dispatch = createEventDispatcher();

	const { open, tournament, collectionId, stageId } = $props<{
		open: boolean;
		tournament: LiveTournamentSummary | null;
		collectionId: string;
		stageId: string | null;
	}>();

	type LiveTeam = NonNullable<LiveTournamentSummary['teams']>[number];

	let visible = $state(open);
	let seedingMatches = $state<Array<{ matchId: string; label: string; a: string; b: string }>>([]);
	let seedingTeamOptions = $state<Array<{ id: string; name: string }>>([]);
	let seedingError = $state<string | null>(null);
	let saving = $state(false);

	// which dropdown is open, and where
	let openSeedSelect = $state<{
		index: number;
		side: 'a' | 'b';
		placement: 'top' | 'bottom';
	} | null>(null);

	// hydrate whenever parent opens it
	$effect(() => {
		visible = open;
		if (open) {
			initFromTournament();
		} else {
			// reset a bit when closed
			seedingError = null;
			openSeedSelect = null;
			saving = false;
		}
	});

	function initFromTournament() {
		if (!tournament) {
			seedingMatches = [];
			seedingTeamOptions = [];
			seedingError = 'No tournament selected.';
			return;
		}

		const snapshot = getFirstRoundMatchups();
		if (!snapshot.length) {
			seedingMatches = [];
			seedingTeamOptions = [];
			seedingError = 'No first-round matches available for this bracket.';
		} else {
			seedingMatches = snapshot.map((match) => ({
				matchId: match.matchId,
				label: match.label,
				a: match.a ?? 'BYE',
				b: match.b ?? 'BYE'
			}));
			seedingError = null;
		}

		const teams = (tournament.teams ?? []) as LiveTeam[];

		// teams for the selects
		seedingTeamOptions = [
			...teams.map((team: LiveTeam, index: number) => ({
				id: team.id ?? `team-${index + 1}`,
				name: team.name ?? `Team ${index + 1}`
			})),
			{ id: 'BYE', name: 'BYE' }
		];
	}

	function closeModal() {
		dispatch('close');
	}

	function updateSeedingMatch(index: number, field: 'a' | 'b', value: string) {
		seedingMatches = seedingMatches.map((entry, i) =>
			i === index ? { ...entry, [field]: value || 'BYE' } : entry
		);
	}

	async function saveSeeding() {
		const seen = new Set<string>();

		for (const match of seedingMatches) {
			for (const selection of [match.a, match.b]) {
				if (!selection || selection === 'BYE') continue;
				if (seen.has(selection)) {
					seedingError = 'Each team can only appear once in the first round.';
					return;
				}
				seen.add(selection);
			}
		}

		if (!tournament?.tournamentId) {
			seedingError = 'Select a tournament before saving.';
			return;
		}

		const payload = seedingMatches.map((match) => ({
			matchId: match.matchId,
			teamAId: match.a && match.a.length && match.a !== 'BYE' ? match.a : null,
			teamBId: match.b && match.b.length && match.b !== 'BYE' ? match.b : null
		}));

		saving = true;
		seedingError = null;

		try {
			await saveBracketConfig(fetch, {
				collectionId,
				tournamentId: tournament.tournamentId,
				stageId,
				matchups: payload
			});

			setFirstRoundMatchups(
				payload.map((match) => ({
					matchId: match.matchId,
					a: match.teamAId ?? 'BYE',
					b: match.teamBId ?? 'BYE'
				}))
			);

			dispatch('close');
			dispatch('saved');
		} catch (err) {
			seedingError =
				err instanceof Error ? err.message : 'Failed to save first-round matchups.';
		} finally {
			saving = false;
		}
	}

	// open the little menu, decide up/down
	function toggleSeedSelect(index: number, side: 'a' | 'b') {
		// close if same
		if (openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === side) {
			openSeedSelect = null;
			return;
		}

		const btn = document.getElementById(`seed-select-${index}-${side}`);
		const scroll = document.getElementById('seeding-scroll');

		let placement: 'top' | 'bottom' = 'bottom';

		if (btn && scroll) {
			const btnRect = btn.getBoundingClientRect();
			const scrollRect = scroll.getBoundingClientRect();
			const spaceBelow = scrollRect.bottom - btnRect.bottom;
			const menuHeight = 210;
			if (spaceBelow < menuHeight) {
				placement = 'top';
			}
		}

		openSeedSelect = { index, side, placement };
	}

	function chooseSeedTeam(index: number, side: 'a' | 'b', value: string) {
		updateSeedingMatch(index, side, value);
		openSeedSelect = null;
	}
</script>

{#if visible}
	<div class="fixed inset-0 z-[2000] flex items-center justify-center">
		<!-- backdrop -->
		<button
			type="button"
			class="absolute inset-0 z-[2000] h-full w-full bg-slate-950/75 backdrop-blur-sm"
			aria-label="Close seeding modal"
			onclick={closeModal}
			onkeydown={(e) => {
				if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					closeModal();
				}
			}}
		></button>

		<!-- panel -->
		<div
			class="relative z-[2001] w-full max-w-3xl rounded-3xl border border-slate-900/70 bg-slate-950/95 p-6 shadow-[0_20px_80px_rgba(8,15,33,0.75)]"
		>
			<header class="flex items-start justify-between gap-3">
				<div>
					<h2 class="text-xl font-semibold text-slate-100">Configure First-Round Matchups</h2>
					<p class="text-sm text-slate-400">
						Assign which teams play in the opening round. Select BYE for empty slots.
					</p>
				</div>
				<button
					type="button"
					class="rounded-full border border-slate-700/60 p-2 text-slate-300 hover:text-slate-100"
					onclick={closeModal}
					aria-label="Close"
				>
					<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
						<path
							fill-rule="evenodd"
							d="M5.22 5.22a.75.75 0 011.06 0L10 8.94l3.72-3.72a.75.75 0 111.06 1.06L11.06 10l3.72 3.72a.75.75 0 11-1.06 1.06L10 11.06l-3.72 3.72a.75.75 0 11-1.06-1.06L8.94 10 5.22 6.28a.75.75 0 010-1.06z"
							clip-rule="evenodd"
						/>
					</svg>
				</button>
			</header>

			{#if seedingMatches.length === 0}
				<p
					class="mt-6 rounded-xl border border-slate-800/70 bg-slate-900/60 px-4 py-3 text-sm text-slate-400"
				>
					{seedingError ?? 'No first-round matches are available for this bracket.'}
				</p>
			{:else}
				<div id="seeding-scroll" class="mt-6 max-h-[55vh] space-y-4 overflow-y-auto pr-1">
					{#each seedingMatches as match, index (match.matchId)}
						<div class="rounded-2xl border border-slate-900/60 bg-slate-950/70 p-4">
							<p class="text-sm font-semibold text-slate-200">{match.label}</p>
							<div class="mt-3 grid gap-3 sm:grid-cols-2">
								<!-- Team A -->
								<label
									class="flex flex-col gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400"
								>
									<span>Team A</span>
									<div class="relative">
										<button
											id={`seed-select-${index}-a`}
											type="button"
											class="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800
													bg-slate-900/80 px-3 py-2 text-sm font-medium text-slate-100
													focus:border-pink-500/60 focus:outline-none"
											aria-haspopup="listbox"
											aria-expanded={openSeedSelect &&
												openSeedSelect.index === index &&
												openSeedSelect.side === 'a'}
											onclick={() => toggleSeedSelect(index, 'a')}
										>
											<span
												>{seedingTeamOptions.find((o) => o.id === match.a)?.name ?? match.a}</span
											>
											<span class="text-slate-400">▾</span>
										</button>

										{#if openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'a'}
											<div
												role="listbox"
												tabindex="0"
												class={`absolute z-[2002] w-full overflow-hidden rounded-lg border border-white/10 bg-slate-950
														shadow-[0_16px_48px_rgba(0,0,0,0.45)] ring-1 ring-white/5
														${openSeedSelect.placement === 'bottom' ? 'top-full mt-1' : 'bottom-full mb-1'}`}
											>
												{#each seedingTeamOptions as option}
													<button
														type="button"
														role="option"
														aria-selected={option.id === match.a}
														class={`block w-full px-3 py-2 text-left text-sm
																${
																	option.id === match.a
																		? 'bg-white/10 font-semibold text-white'
																		: 'text-slate-200 hover:bg-white/5'
																}`}
														onclick={() => chooseSeedTeam(index, 'a', option.id)}
													>
														{option.name}
													</button>
												{/each}
											</div>
										{/if}
									</div>
								</label>

								<!-- Team B -->
								<label
									class="flex flex-col gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400"
								>
									<span>Team B</span>
									<div class="relative">
										<button
											id={`seed-select-${index}-b`}
											type="button"
											class="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800
													bg-slate-900/80 px-3 py-2 text-sm font-medium text-slate-100
													focus:border-pink-500/60 focus:outline-none"
											aria-haspopup="listbox"
											aria-expanded={openSeedSelect &&
												openSeedSelect.index === index &&
												openSeedSelect.side === 'b'}
											onclick={() => toggleSeedSelect(index, 'b')}
										>
											<span
												>{seedingTeamOptions.find((o) => o.id === match.b)?.name ?? match.b}</span
											>
											<span class="text-slate-400">▾</span>
										</button>

										{#if openSeedSelect && openSeedSelect.index === index && openSeedSelect.side === 'b'}
											<div
												role="listbox"
												tabindex="0"
												class={`absolute z-[2002] w-full overflow-hidden rounded-lg border border-white/10 bg-slate-950
														shadow-[0_16px_48px_rgba(0,0,0,0.45)] ring-1 ring-white/5
														${openSeedSelect.placement === 'bottom' ? 'top-full mt-1' : 'bottom-full mb-1'}`}
											>
												{#each seedingTeamOptions as option}
													<button
														type="button"
														role="option"
														aria-selected={option.id === match.b}
														class={`block w-full px-3 py-2 text-left text-sm
																${
																	option.id === match.b
																		? 'bg-white/10 font-semibold text-white'
																		: 'text-slate-200 hover:bg-white/5'
																}`}
														onclick={() => chooseSeedTeam(index, 'b', option.id)}
													>
														{option.name}
													</button>
												{/each}
											</div>
										{/if}
									</div>
								</label>
							</div>
						</div>
					{/each}
				</div>
			{/if}

			{#if seedingError}
				<p class="mt-4 text-sm text-rose-300">{seedingError}</p>
			{/if}

			<div class="mt-6 flex justify-end gap-3">
				<button
					type="button"
					class="rounded-lg border border-slate-700/70 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-slate-500"
					onclick={closeModal}
				>
					Cancel
				</button>
				<button
					type="button"
					class="rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 hover:border-emerald-400 disabled:opacity-40"
					onclick={saveSeeding}
					disabled={seedingMatches.length === 0 || saving}
					aria-busy={saving}
				>
					{saving ? 'Saving...' : 'Save Matchups'}
				</button>
			</div>
		</div>
	</div>
{/if}
