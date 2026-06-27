<script lang="ts">
	import EditableMatchStats from '$lib/components/matches/EditableMatchStats.svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import Panel from '$lib/components/system/Panel.svelte';
	import EmptyState from '$lib/components/system/EmptyState.svelte';
	import type { MatchSummary } from '$lib/types/matches';
	import type { TeamObjectives, TeamSide } from '../screenshot-import/types';
	import ChipFilterInput, {
		type Token as FilterToken
	} from '$lib/components/system/ChipFilterInput.svelte';
	import { champions } from '$lib/data/champions';
	import { buildMatchSummary } from '$lib/utils/matches';
	import {
		buildMatchEditLog,
		buildMatchEditPayload,
		extractGameOptions,
		normalizeEditableSlots,
		toTeamObjectivesStrings,
		type EditableMatchPlayer,
		type EditedFieldsById,
		type MatchOption
	} from '../shared/edit-match-helpers';

	type LoadState = 'idle' | 'loading' | 'error' | 'ready';

	type EditablePlayer = EditableMatchPlayer;

	let loadState = $state<LoadState>('idle');
	let loadError = $state<string | null>(null);
	let selectedId = $state('');
	let rawGame = $state<Record<string, any> | null>(null);
	let match = $state<MatchSummary | null>(null);
	let players = $state<EditablePlayer[]>([]);
	let pendingPlayerSwap = $state<string | null>(null);
	let pendingStatsSwap = $state<string | null>(null);
	let teamObjectives = $state<Record<TeamSide, TeamObjectives>>({
		blue: {
			towers: '',
			inhibitors: '',
			barons: '',
			dragons: '',
			heralds: '',
			elders_or_grubs: ''
		},
		red: {
			towers: '',
			inhibitors: '',
			barons: '',
			dragons: '',
			heralds: '',
			elders_or_grubs: ''
		}
	});
	let recent = $state<MatchOption[]>([]);
	let suggestions = $state<MatchOption[]>([]);
	let fromDate = $state('');
	let toDate = $state('');
	let filters = $state<FilterToken[]>([]);
	let baselineStatsById = $state<Record<string, any>>({});
	let editedFieldsById = $state<EditedFieldsById>({});
	let saving = $state(false);
	let playerSuggestions = $state<string[]>([]);
	let teamSuggestions = $state<string[]>([]);
	let championSuggestions = $state<string[]>(champions.map((c) => c.displayName));
	let scopeSuggestions = $state<string[]>(['inhouse', 'tournament']);
	let inputDebounce: ReturnType<typeof setTimeout> | null = null;

	const normalize = (value: string) => (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

	const getChampionSuggestions = (query: string) => {
		const q = normalize(query);
		if (!q) return champions.slice(0, 12).map((c) => c.displayName);
		const starts = champions.filter((c) => normalize(c.displayName).startsWith(q));
		const includes = champions.filter(
			(c) => !starts.includes(c) && normalize(c.displayName).includes(q)
		);
		return [...starts, ...includes].slice(0, 12).map((c) => c.displayName);
	};

	const extractSuggestions = (games: any[]) => {
		const players = new Set<string>();
		const teams = new Set<string>();
		games.forEach((g: any) => {
			const tms = Array.isArray(g?.teams) ? g.teams : [];
			for (const t of tms) {
				const name = (t?.displayName ?? t?.shortName ?? t?.name ?? '').toString().trim();
				if (name) teams.add(name);
				const plist = Array.isArray(t?.players) ? t.players : [];
				for (const p of plist) {
					if (typeof p?.summoner === 'string' && p.summoner.trim().length) {
						players.add(p.summoner.trim());
					}
				}
			}
		});
		playerSuggestions = Array.from(players);
		teamSuggestions = Array.from(teams);
	};

	const applyFilters = (params: URLSearchParams, skipKey?: FilterToken['key'] | null) => {
		filters.forEach((t) => {
			if (skipKey && t.key === skipKey) return;
			if (t.key === 'player') params.append('player', t.value);
			if (t.key === 'champion') params.append('champion', t.value);
			if (t.key === 'team') params.append('team', t.value);
			if (t.key === 'scope') params.append('scope', t.value);
			if (t.key === 'text') params.append('q', t.value);
		});
	};

	const fetchRecent = async () => {
		loadError = null;
		try {
			const params = new URLSearchParams();
			params.set('limit', '12');
			params.set('collectionId', $page.params.collectionId ?? '');
			if (fromDate) params.set('from', fromDate);
			if (toDate) params.set('to', toDate);
			applyFilters(params);
			const res = await fetch(`/api/games/search?${params.toString()}`);
			if (!res.ok) throw new Error(`Failed to load recent (${res.status})`);
			const { data } = await res.json();
			recent = extractGameOptions(data ?? []);
			extractSuggestions(data ?? []);
		} catch (err) {
			loadError = err instanceof Error ? err.message : 'Failed to load recent games';
		}
	};

	const fetchSuggestions = async () => {
		if (!selectedId.trim()) {
			suggestions = [];
			return;
		}
		const params = new URLSearchParams();
		params.set('q', selectedId.trim());
		params.set('collectionId', $page.params.collectionId ?? '');
		if (fromDate) params.set('from', fromDate);
		if (toDate) params.set('to', toDate);
		params.set('limit', '10');
		applyFilters(params);
		try {
			const res = await fetch(`/api/games/search?${params.toString()}`);
			if (!res.ok) return;
			const { data } = await res.json();
			suggestions = extractGameOptions(data ?? []);
			extractSuggestions(data ?? []);
		} catch {
			suggestions = [];
		}
	};

	const fetchValueSuggestions = async (key: FilterToken['key'] | null, partial: string) => {
		const q = partial.trim();

		if (key === 'champion') {
			championSuggestions = getChampionSuggestions(q);
			return;
		}

		if (key === 'scope') {
			const lower = q.toLowerCase();
			const base = ['inhouse', 'tournament'];
			scopeSuggestions = lower ? base.filter((s) => s.includes(lower)) : base;
			return;
		}

		const params = new URLSearchParams();
		params.set('limit', '12');
		params.set('collectionId', $page.params.collectionId ?? '');
		if (fromDate) params.set('from', fromDate);
		if (toDate) params.set('to', toDate);
		if (q) {
			if (key === 'player' || key === 'team') {
				params.append(key, q);
			} else {
				params.set('q', q);
			}
		}
		// include other filters to keep suggestions relevant, skip the active one
		filters.forEach((t) => {
			if (t.key === key) return;
			if (t.key === 'player') params.append('player', t.value);
			if (t.key === 'champion') params.append('champion', t.value);
			if (t.key === 'team') params.append('team', t.value);
			if (t.key === 'scope') params.append('scope', t.value);
			if (t.key === 'text') params.append('q', t.value);
		});

		try {
			const res = await fetch(`/api/games/search?${params.toString()}`);
			if (!res.ok) return;
			const { data } = await res.json();
			extractSuggestions(data ?? []);
		} catch {
			/* ignore */
		}
	};

	const fetchGame = async (id: string) => {
		loadState = 'loading';
		loadError = null;
		const cloneStats = (obj: unknown) => JSON.parse(JSON.stringify(obj ?? {}));
		try {
			const res = await fetch(`/${$page.params.collectionId}/api/games/${id}`);
			if (!res.ok) throw new Error(`Failed to load game (${res.status})`);
			const data = await res.json();
			rawGame = data;
			const summary: MatchSummary =
				data?.blue && data?.red ? (data as MatchSummary) : buildMatchSummary(data);
			if (!summary?.blue?.players || !summary?.red?.players) {
				throw new Error('Game is missing team player data');
			}
			match = summary;
			const next: EditablePlayer[] = [
				...(match?.blue.players ?? []).map((p, idx) => ({
					...p,
					id: `blue-${idx}`,
					slot: idx + 1
				})),
				...(match?.red.players ?? []).map((p, idx) => ({
					...p,
					id: `red-${idx}`,
					slot: idx + 1
				}))
			];
			players = normalizeEditableSlots(next);
			teamObjectives = {
				blue: toTeamObjectivesStrings(match.blue.objectives as any),
				red: toTeamObjectivesStrings(match.red.objectives as any)
			};
			baselineStatsById = Object.fromEntries(players.map((p) => [p.id, cloneStats(p.stats ?? {})]));
			editedFieldsById = {};
			loadState = 'ready';
		} catch (err) {
			loadError = err instanceof Error ? err.message : 'Failed to load game';
			loadState = 'error';
		}
	};

	const handleSwapPlayer = (id: string) => {
		if (!pendingPlayerSwap) {
			pendingPlayerSwap = id;
			return;
		}
		if (pendingPlayerSwap === id) {
			pendingPlayerSwap = null;
			return;
		}
		const idxA = players.findIndex((p) => p.id === pendingPlayerSwap);
		const idxB = players.findIndex((p) => p.id === id);
		if (idxA === -1 || idxB === -1) {
			pendingPlayerSwap = null;
			return;
		}
		const next = [...players];
		const A = next[idxA];
		const B = next[idxB];
		const cross = A.team !== B.team;
		next[idxA] = {
			...A,
			champion: B.champion,
			summoner: B.summoner,
			team: cross ? B.team : A.team,
			slot: cross ? B.slot : A.slot
		};
		next[idxB] = {
			...B,
			champion: A.champion,
			summoner: A.summoner,
			team: cross ? A.team : B.team,
			slot: cross ? A.slot : B.slot
		};
		players = normalizeEditableSlots(next);
		pendingPlayerSwap = null;
	};

	onMount(() => {
		void fetchRecent();
	});

	const handleSwapStats = (id: string) => {
		if (!pendingStatsSwap) {
			pendingStatsSwap = id;
			return;
		}
		if (pendingStatsSwap === id) {
			pendingStatsSwap = null;
			return;
		}
		const idxA = players.findIndex((p) => p.id === pendingStatsSwap);
		const idxB = players.findIndex((p) => p.id === id);
		if (idxA === -1 || idxB === -1) {
			pendingStatsSwap = null;
			return;
		}
		const next = [...players];
		const A = next[idxA];
		const B = next[idxB];
		const cross = A.team !== B.team;
		next[idxA] = {
			...A,
			stats: B.stats,
			team: cross ? B.team : A.team,
			slot: cross ? B.slot : A.slot
		};
		next[idxB] = {
			...B,
			stats: A.stats,
			team: cross ? A.team : B.team,
			slot: cross ? A.slot : B.slot
		};
		players = normalizeEditableSlots(next);
		pendingStatsSwap = null;
	};

	const objectiveSlots: Array<{ key: keyof TeamObjectives; label: string }> = [
		{ key: 'towers', label: 'Towers' },
		{ key: 'inhibitors', label: 'Inhibitors' },
		{ key: 'barons', label: 'Barons' },
		{ key: 'dragons', label: 'Dragons' },
		{ key: 'heralds', label: 'Heralds' },
		{ key: 'elders_or_grubs', label: 'Voidgrubs' }
	];
	const objectiveSides: TeamSide[] = ['blue', 'red'];

	const handleObjectiveChange = (side: TeamSide, key: keyof TeamObjectives, value: string) => {
		const sanitized = value.replace(/[^\d.-]/g, '').slice(0, 6);
		teamObjectives = {
			...teamObjectives,
			[side]: {
				...teamObjectives[side],
				[key]: sanitized
			}
		};
	};

	const handleChange = (playerId: string, field: string, value: string | number | boolean) => {
		players = players.map((p) => {
			if (p.id !== playerId) return p;
			const stats = JSON.parse(JSON.stringify(p.stats ?? {}));
			const segments = field.split('.');
			let cursor: any = stats;
			for (let i = 0; i < segments.length - 1; i += 1) {
				const key = segments[i];
				if (cursor[key] === undefined || cursor[key] === null) {
					cursor[key] = {};
				}
				cursor = cursor[key];
			}
			const leafKey = segments[segments.length - 1];
			cursor[leafKey] = typeof cursor[leafKey] === 'number' ? Number(value) || 0 : value;
			return { ...p, stats };
		});

		// Track diffs for logging
		const baseline = baselineStatsById[playerId] ?? {};
		const getNested = (obj: any) =>
			field
				.split('.')
				.reduce((acc, key) => (acc && typeof acc === 'object' ? acc[key] : undefined), obj);
		const before = getNested(baseline);
		const afterCandidate = players.find((p) => p.id === playerId)?.stats ?? {};
		const after = getNested(afterCandidate);
		const isSame = before === after;
		const current = editedFieldsById[playerId] ?? {};
		if (isSame) {
			delete current[field];
		} else {
			current[field] = { before, after };
		}
		if (Object.keys(current).length === 0) {
			const next = { ...editedFieldsById };
			delete next[playerId];
			editedFieldsById = next;
		} else {
			editedFieldsById = { ...editedFieldsById, [playerId]: current };
		}
	};

	const handleFilterInput = ({
		activeKey,
		valuePartial
	}: {
		activeKey: FilterToken['key'] | null;
		valuePartial: string;
	}) => {
		if (inputDebounce) clearTimeout(inputDebounce);
		inputDebounce = setTimeout(() => {
			void fetchValueSuggestions(activeKey, valuePartial);
		}, 200);
	};

	const save = async () => {
		if (!match || !rawGame) return;

		const currentMatch = match;

		const payload = buildMatchEditPayload({
			rawGame,
			currentMatch,
			players,
			teamObjectives,
			collectionId: $page.params.collectionId ?? ''
		});
		const { logSummary, logDetails } = buildMatchEditLog({ players, editedFieldsById });

		saving = true;
		try {
			await fetch('/api/games', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					...payload,
					logSummary,
					logDetails
				})
			});
			editedFieldsById = {};
		} finally {
			saving = false;
		}
	};
</script>

<section class="space-y-6">
	<Panel
		title="Edit Matches"
		description="Search and load an existing game, then update its stats and save your edits."
	>
		<div class="space-y-4">
			<label class="ui-label">
				Search filters
				<ChipFilterInput
					tokens={filters}
					keySuggestions={['player', 'champion', 'team', 'scope']}
					valueSuggestionsByKey={{
						player: playerSuggestions,
						team: teamSuggestions,
						champion: championSuggestions,
						scope: scopeSuggestions
					}}
					on:inputChange={({ detail }) => handleFilterInput(detail)}
					on:change={({ detail }) => {
						filters = detail.tokens;
						void fetchRecent();
						if (selectedId) void fetchSuggestions();
					}}
				/>
			</label>

			<div class="grid gap-2 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
				<label class="ui-label" for="from-date">
					From
					<input id="from-date" type="date" class="ui-input" bind:value={fromDate} />
				</label>
				<label class="ui-label" for="to-date">
					To
					<input id="to-date" type="date" class="ui-input" bind:value={toDate} />
				</label>
				<button
					type="button"
					class="ui-button"
					onclick={() => {
						void fetchRecent();
						void fetchSuggestions();
					}}
				>
					Apply dates
				</button>
			</div>

			{#if suggestions.length}
				<div class="space-y-2">
					<h2 class="text-sm font-semibold text-zinc-100">Suggested matches</h2>
					<ul class="grid gap-2 sm:grid-cols-2">
						{#each suggestions as s}
							<li>
								<button
									type="button"
									class="ui-button ui-button--ghost w-full justify-between"
									onclick={() => fetchGame(s.id)}
								>
									<span class="truncate">{s.label}</span>
									<span class="text-xs text-zinc-400">Load</span>
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{:else}
				<div class="space-y-2">
					<h2 class="text-sm font-semibold text-zinc-100">Recent matches</h2>
					{#if recent.length}
						<ul class="grid gap-2 sm:grid-cols-2">
							{#each recent as r}
								<li>
									<button
										type="button"
										class="ui-button ui-button--ghost w-full justify-between"
										onclick={() => fetchGame(r.id)}
									>
										<span class="truncate">{r.label}</span>
										<span class="text-xs text-zinc-400">Load</span>
									</button>
								</li>
							{/each}
						</ul>
					{:else}
						<EmptyState
							title="No recent matches"
							description="Apply filters or upload one of these match payloads to start."
						/>
					{/if}
				</div>
			{/if}
		</div>
	</Panel>

	{#if loadState === 'ready' && match}
		<section
			class="mb-6 rounded-2xl border border-slate-800/70 bg-slate-950/70 p-4 shadow-lg shadow-slate-950/30"
		>
			<header class="mb-3 flex items-center justify-between gap-3">
				<div>
					<p class="text-[10px] font-semibold tracking-[0.35em] text-slate-500 uppercase">
						Objectives
					</p>
					<p class="text-xs text-slate-400">Adjust team objective totals before exporting.</p>
				</div>
			</header>
			<div class="grid gap-4 md:grid-cols-2">
				{#each objectiveSides as side}
					<div class="rounded-xl border border-slate-800/70 bg-slate-950/60 p-4">
						<div
							class={`mb-3 text-sm font-semibold ${side === 'blue' ? 'text-cyan-100' : 'text-rose-100'}`}
						>
							{side === 'blue' ? 'Blue Side' : 'Red Side'}
						</div>
						<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
							{#each objectiveSlots as obj}
								<label class="flex flex-col gap-1 text-[10px] text-slate-300">
									<span>{obj.label}</span>
									<input
										type="number"
										min="0"
										class="h-8 w-full rounded-md border border-slate-800/60 bg-slate-950/50 px-2 text-[12px] text-slate-100 outline-none focus:border-pink-500"
										value={teamObjectives[side][obj.key]}
										oninput={(event) =>
											handleObjectiveChange(
												side,
												obj.key,
												(event.currentTarget as HTMLInputElement).value
											)}
									/>
								</label>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</section>

		<EditableMatchStats
			{players}
			teams={{ blue: match.blue, red: match.red }}
			onChange={(id, field, value) => handleChange(id as string, field as string, value)}
			onSwapPlayer={(id) => handleSwapPlayer(id as string)}
			onSwapStats={(id) => handleSwapStats(id as string)}
			{pendingPlayerSwap}
			{pendingStatsSwap}
			scrollable={false}
		/>

		<div class="flex gap-2">
			<button
				type="button"
				class="ui-button"
				onclick={save}
				disabled={!Object.keys(editedFieldsById).length || saving}
			>
				{saving
					? 'Saving...'
					: Object.keys(editedFieldsById).length
						? 'Save Updates'
						: 'Save Updates'}
			</button>
		</div>
	{:else if loadState === 'idle'}
		<EmptyState
			title="No game selected"
			description="Apply filters and choose a match to begin editing."
		/>
	{:else if loadState === 'loading'}
		<p class="text-sm text-zinc-400">Loading...</p>
	{:else if loadState === 'error'}
		<p class="text-sm text-rose-300">{loadError}</p>
	{/if}
</section>
