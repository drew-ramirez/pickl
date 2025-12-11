<script lang="ts">
	import EditableMatchStats from '$lib/components/matches/EditableMatchStats.svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { applyOverridesToPayload } from '../shared/editor-helpers';
	import type { PlayerLine, MatchSummary } from '$lib/types/matches';
	import type { PlayerRow, TeamObjectives, TeamSide } from '../screenshot-import/types';
	import ChipFilterInput, {
		type Token as FilterToken
	} from '$lib/components/system/ChipFilterInput.svelte';
	import { champions } from '$lib/data/champions';
	import { buildMatchSummary } from '$lib/utils/matches';

	type LoadState = 'idle' | 'loading' | 'error' | 'ready';

	const props = $props<{
		data: Record<string, unknown>;
	}>();

	type EditablePlayer = PlayerLine & { id: string; slot: number };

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
let recent = $state<Array<{ id: string; label: string }>>([]);
let suggestions = $state<Array<{ id: string; label: string }>>([]);
let fromDate = $state('');
let toDate = $state('');
let filters = $state<FilterToken[]>([]);
	let baselineStatsById = $state<Record<string, any>>({});
	let editedFieldsById = $state<Record<string, Record<string, { before: any; after: any }>>>({});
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

const toTeamSide = (name: string): TeamSide => (name === 'Red Side' ? 'red' : 'blue');

const toTeamObjectivesStrings = (obj?: Record<string, number>): TeamObjectives => ({
	towers: String(obj?.towers ?? ''),
	inhibitors: String(obj?.inhibitors ?? ''),
		barons: String(obj?.barons ?? ''),
		dragons: String(obj?.dragons ?? ''),
		heralds: String(obj?.heralds ?? ''),
		elders_or_grubs: String(obj?.elders_or_grubs ?? obj?.elders ?? obj?.grubs ?? '')
	});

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
			recent = (data ?? []).map((g: any) => ({
				id: g.id ?? g._id ?? '',
				label: formatGameLabel(g)
			}));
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
			suggestions = (data ?? []).map((g: any) => ({
				id: g.id ?? g._id ?? '',
				label: formatGameLabel(g)
			}));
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

	const normalizeSlots = (current: EditablePlayer[]): EditablePlayer[] => {
		const bySide: Record<'Blue Side' | 'Red Side', EditablePlayer[]> = {
			'Blue Side': [],
			'Red Side': []
		};
		current.forEach((p) => bySide[p.team].push(p));
		const resorted: EditablePlayer[] = [];
		(['Blue Side', 'Red Side'] as const).forEach((side) => {
			const sorted = bySide[side]
				.sort((a, b) => a.slot - b.slot || a.summoner.localeCompare(b.summoner))
				.map((p, idx) => ({ ...p, slot: idx + 1 }));
			resorted.push(...sorted);
		});
		return resorted;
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
			players = normalizeSlots(next);
			teamObjectives = {
				blue: toTeamObjectivesStrings(match.blue.objectives as any),
				red: toTeamObjectivesStrings(match.red.objectives as any)
			};
			baselineStatsById = Object.fromEntries(
				players.map((p) => [p.id, cloneStats(p.stats ?? {})])
			);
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
		players = normalizeSlots(next);
		pendingPlayerSwap = null;
	};

	const formatGameLabel = (g: any) => {
		const date = g?.meta?.date ?? '';
		const teams = Array.isArray(g?.teams) ? g.teams : [];
		const left = teams[0]?.displayName || teams[0]?.name || 'Team 1';
		const right = teams[1]?.displayName || teams[1]?.name || 'Team 2';
		const score =
			teams[0]?.kills_deaths_assists?.[0] && teams[1]?.kills_deaths_assists?.[0]
				? `${teams[0].kills_deaths_assists[0]}-${teams[1].kills_deaths_assists[0]}`
				: '';
		return [date, `${left} vs ${right}`, score].filter(Boolean).join(' · ');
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
		players = normalizeSlots(next);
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
			field.split('.').reduce((acc, key) => (acc && typeof acc === 'object' ? acc[key] : undefined), obj);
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

		const toNumber = (v: unknown) => {
			if (typeof v === 'number' && Number.isFinite(v)) return v;
			if (typeof v === 'string' && v.trim().length) {
				const parsed = Number(v);
				return Number.isFinite(parsed) ? parsed : 0;
			}
			return 0;
		};

		const playerStatAssignments = Object.fromEntries(
			players.flatMap((p) => {
			const combat = p.stats.combat;
			const dmg = p.stats.damageDealt;
			const taken = p.stats.damageTakenAndHealed;
			const vision = p.stats.vision;
			const income = p.stats.incomeAndMinions;
			const misc = p.stats.misc;
			const firstBloodFlag =
				typeof (combat as any).firstblood === 'string'
					? (combat as any).firstblood === 'true'
					: Boolean((combat as any).firstblood);
			const payload = {
				team: p.team,
				summoner: p.summoner,
				champion: p.champion,
				combat: {
					kda: combat.kda,
					largest_killing_spree: toNumber(combat.largestKillingSpree),
					largest_multi_kill: toNumber(combat.largestMultiKill),
					crowd_control_score: toNumber(combat.crowdControlScore),
					first_blood: firstBloodFlag,
					first_blood_kill: firstBloodFlag
				},
					damage_dealt: {
						total_to_champions: toNumber(dmg.totalToChampions),
						physical_to_champions: toNumber(dmg.physicalToChampions),
						magic_to_champions: toNumber(dmg.magicToChampions),
						true_to_champions: toNumber(dmg.trueToChampions),
						total_dealt: toNumber(dmg.totalDealt),
						physical_dealt: toNumber(dmg.physicalDealt),
						magic_dealt: toNumber(dmg.magicDealt),
						true_dealt: toNumber(dmg.trueDealt),
						largest_critical_strike: toNumber(dmg.largestCriticalStrike),
						total_damage_to_turrets: toNumber(dmg.totalDamageToTurrets),
						total_damage_to_objectives: toNumber(dmg.totalDamageToObjectives)
					},
					damage_taken_and_healed: {
						damage_healed: toNumber(taken.damageHealed),
						damage_taken: toNumber(taken.damageTaken),
						physical_damage_taken: toNumber(taken.physicalDamageTaken),
						magic_damage_taken: toNumber(taken.magicDamageTaken),
						true_damage_taken: toNumber(taken.trueDamageTaken),
						self_mitigated_damage: toNumber(taken.selfMitigatedDamage)
					},
					vision: {
						vision_score: toNumber(vision.visionScore),
						wards_placed: toNumber(vision.wardsPlaced),
						wards_destroyed: toNumber(vision.wardsDestroyed),
						control_wards_purchased: toNumber(vision.controlWardsPurchased)
					},
				income_and_minions: {
					gold_earned: toNumber(income.goldEarned),
					gold_spent: toNumber(income.goldSpent),
					minions_killed: toNumber(income.minionsKilled),
					neutral_minions_killed: toNumber(income.neutralMinionsKilled),
						neutral_minions_killed_in_team_jungle: toNumber(
							income.neutralMinionsKilledInTeamJungle
						),
						neutral_minions_killed_in_enemy_jungle: toNumber(
							income.neutralMinionsKilledInEnemyJungle
						)
				},
				misc: {
					towers_destroyed: toNumber(misc.towersDestroyed),
					inhibitors_destroyed: toNumber(misc.inhibitorsDestroyed),
					firstblood: firstBloodFlag
				}
			};

			// simplified: only key by id, not also by summoner
			return [[p.id, payload]];
		})
	);

		const playerRows: PlayerRow[] = players.map((p) => ({
			id: p.id,
			team: toTeamSide(p.team),
			slot: p.slot,
			champion: p.champion,
			summoner: p.summoner,
			kda: p.stats.combat.kda ?? `${p.k}/${p.d}/${p.a}`,
			cs: String(p.stats.incomeAndMinions.minionsKilled ?? ''),
			gold: String(p.stats.incomeAndMinions.goldEarned ?? ''),
			damage: String(p.stats.damageDealt.totalToChampions ?? '')
		}));

		const rawTeams = Array.isArray(rawGame?.teams) ? rawGame.teams : [];
		const rawBlue = rawTeams[0] ?? null;
		const rawRed = rawTeams[1] ?? null;

		const payload = applyOverridesToPayload({
			basePayload: rawGame,
			players: playerRows,
			playerStatAssignments,
			teamNames: {
				blue: rawBlue?.name ?? currentMatch.blue.name,
				red: rawRed?.name ?? currentMatch.red.name
			},
			teamDisplayNames: {
				blue: rawBlue?.displayName ?? currentMatch.blue.displayName ?? currentMatch.blue.name,
				red: rawRed?.displayName ?? currentMatch.red.displayName ?? currentMatch.red.name
			},
			teamObjectives: {
				blue: teamObjectives.blue,
				red: teamObjectives.red
			},
			firstBloodId: null
		});

		const collectionId = $page.params.collectionId ?? '';
		const existingCollections = Array.isArray(rawGame?.collectionIds)
			? rawGame.collectionIds.filter((c: any) => typeof c === 'string')
			: [];
		const nextCollections = new Set(existingCollections);
		if (collectionId) nextCollections.add(collectionId);
		payload.collectionIds = Array.from(nextCollections);
		if (typeof rawGame?.leagueId === 'string' && rawGame.leagueId.trim()) {
			payload.leagueId = rawGame.leagueId;
		}

		// Build change summary for logging
		const friendlyLabels: Record<string, string> = {
			// Combat
			'combat.kda': 'KDA',
			'combat.largestKillingSpree': 'largestKillingSpree',
			'combat.largestMultiKill': 'largestMultiKill',
			'combat.crowdControlScore': 'crowdControlScore',
			'combat.firstblood': 'firstBlood',
			// Damage dealt
			'damageDealt.totalToChampions': 'totalToChamps',
			'damageDealt.physicalToChampions': 'physicalToChamps',
			'damageDealt.magicToChampions': 'magicToChamps',
			'damageDealt.trueToChampions': 'trueToChamps',
			'damageDealt.totalDealt': 'totalDealt',
			'damageDealt.physicalDealt': 'physicalDealt',
			'damageDealt.magicDealt': 'magicDealt',
			'damageDealt.trueDealt': 'trueDealt',
			'damageDealt.largestCriticalStrike': 'largestCrit',
			'damageDealt.totalDamageToTurrets': 'dmgToTurrets',
			'damageDealt.totalDamageToObjectives': 'dmgToObjectives',
			// Damage taken & healed
			'damageTakenAndHealed.damageTaken': 'damageTaken',
			'damageTakenAndHealed.physicalDamageTaken': 'physicalTaken',
			'damageTakenAndHealed.magicDamageTaken': 'magicTaken',
			'damageTakenAndHealed.trueDamageTaken': 'trueTaken',
			'damageTakenAndHealed.selfMitigatedDamage': 'selfMitigated',
			'damageTakenAndHealed.damageHealed': 'damageHealed',
			// Vision
			'vision.visionScore': 'visionScore',
			'vision.wardsPlaced': 'wardsPlaced',
			'vision.wardsDestroyed': 'wardsDestroyed',
			'vision.controlWardsPurchased': 'controlWards',
			// Income & minions
			'incomeAndMinions.goldEarned': 'goldEarned',
			'incomeAndMinions.goldSpent': 'goldSpent',
			'incomeAndMinions.minionsKilled': 'minionsKilled',
			'incomeAndMinions.neutralMinionsKilled': 'neutralMinions',
			'incomeAndMinions.neutralMinionsKilledInTeamJungle': 'jungleTeam',
			'incomeAndMinions.neutralMinionsKilledInEnemyJungle': 'jungleEnemy',
			// Misc
			'misc.towersDestroyed': 'towersDestroyed',
			'misc.inhibitorsDestroyed': 'inhibitorsDestroyed'
		};

		const changeSnippets: string[] = [];
		const changesByPlayer: Record<string, { field: string; before: any; after: any }[]> = {};
		for (const [pid, fields] of Object.entries(editedFieldsById)) {
			const player = players.find((p) => p.id === pid);
			const name = player?.summoner ?? player?.champion ?? pid;
			for (const [field, { before, after }] of Object.entries(fields)) {
				const label = friendlyLabels[field] ?? field;
				const entry = `${name} ${label} ${before ?? 0}→${after ?? 0}`;
				if (!changesByPlayer[name]) changesByPlayer[name] = [];
				changesByPlayer[name].push({ field: label, before: before ?? 0, after: after ?? 0 });
				if (changeSnippets.length < 6) {
					changeSnippets.push(entry);
				}
			}
		}
		const logSummary =
			changeSnippets.length > 0 ? changeSnippets.join(', ') : 'Updated match';

		saving = true;
		try {
			await fetch('/api/games', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					...payload,
					logSummary,
					logDetails: Object.entries(changesByPlayer).map(([name, changes]) => ({
						name,
						changes
					}))
				})
			});
			editedFieldsById = {};
		} finally {
			saving = false;
		}
	};
</script>

<section class="space-y-6">
	<header
		class="rounded-2xl border border-slate-800/70 bg-slate-950/70 px-6 py-4 shadow-lg shadow-slate-950/50"
	>
		<div class="flex flex-col gap-3">
			<div class="flex flex-col">
				<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Upload</p>
				<h1 class="text-xl font-semibold text-slate-50">Edit</h1>
				<p class="text-sm text-slate-400">Load an existing game, adjust stats, and save updates.</p>
			</div>

		<div class="flex flex-wrap items-center gap-2">
				<div class="flex min-w-0 flex-1">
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
				</div>
				<label class="flex items-center gap-2 text-xs text-slate-400" for="from-date">
					From
					<input
						id="from-date"
						type="date"
						class="h-10 rounded-lg border border-slate-800 bg-slate-950/70 px-2 text-xs text-slate-100 outline-none focus:border-pink-500"
						style="background-image:url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%238da2c6%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22%3E%3Crect x=%223%22 y=%224%22 width=%2218%22 height=%2218%22 rx=%222%22 ry=%222%22/%3E%3Cline x1=%2216%22 y1=%222%22 x2=%2216%22 y2=%226%22/%3E%3Cline x1=%228%22 y1=%222%22 x2=%228%22 y2=%226%22/%3E%3Cline x1=%223%22 y1=%2210%22 x2=%2221%22 y2=%2210%22/%3E%3C/svg%3E'); background-position: right 8px center; background-repeat: no-repeat;"
						bind:value={fromDate}
					/>
				</label>
				<label class="flex items-center gap-2 text-xs text-slate-400" for="to-date">
					To
					<input
						id="to-date"
						type="date"
						class="h-10 rounded-lg border border-slate-800 bg-slate-950/70 px-2 text-xs text-slate-100 outline-none focus:border-pink-500"
						style="background-image:url('data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%238da2c6%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22%3E%3Crect x=%223%22 y=%224%22 width=%2218%22 height=%2218%22 rx=%222%22 ry=%222%22/%3E%3Cline x1=%2216%22 y1=%222%22 x2=%2216%22 y2=%226%22/%3E%3Cline x1=%228%22 y1=%222%22 x2=%228%22 y2=%226%22/%3E%3Cline x1=%223%22 y1=%2210%22 x2=%2221%22 y2=%2210%22/%3E%3C/svg%3E'); background-position: right 8px center; background-repeat: no-repeat;"
						bind:value={toDate}
					/>
				</label>
				<button
					type="button"
					class="h-10 rounded-lg border border-slate-700 bg-slate-900/70 px-3 text-sm font-semibold text-slate-200 transition hover:border-pink-500/60 hover:text-pink-100"
					onclick={() => {
						void fetchRecent();
						void fetchSuggestions();
					}}
				>
					Apply Dates
				</button>
			</div>

			{#if suggestions.length}
				<div class="rounded-xl border border-slate-800/70 bg-slate-950/60 p-3">
					<p class="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
						Matches
					</p>
					<ul class="grid gap-2 sm:grid-cols-2">
						{#each suggestions as s}
							<li>
								<button
									type="button"
									class="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-left text-sm text-slate-100 hover:border-pink-500/60 hover:text-pink-100"
									onclick={() => fetchGame(s.id)}
								>
									<span class="truncate">{s.label}</span>
									<span class="text-[11px] text-slate-400">Load</span>
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{:else}
				<div class="rounded-xl border border-slate-800/70 bg-slate-950/60 p-3">
					<p class="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">Recent</p>
					{#if recent.length}
						<ul class="grid gap-2 sm:grid-cols-2">
							{#each recent as r}
								<li>
									<button
										type="button"
										class="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-left text-sm text-slate-100 hover:border-pink-500/60 hover:text-pink-100"
										onclick={() => fetchGame(r.id)}
									>
										<span class="truncate">{r.label}</span>
										<span class="text-[11px] text-slate-400">Load</span>
									</button>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="text-sm text-slate-500">No recent games found.</p>
					{/if}
				</div>
			{/if}
		</div>
	</header>

	{#if loadState === 'ready' && match}
		<section class="mb-6 rounded-2xl border border-slate-800/70 bg-slate-950/70 p-4 shadow-lg shadow-slate-950/30">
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
				class="rounded-lg border border-pink-500/70 bg-pink-600/80 px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed"
				onclick={save}
				disabled={!Object.keys(editedFieldsById).length || saving}
			>
				{saving ? 'Saving…' : Object.keys(editedFieldsById).length ? 'Save Updates' : 'Save Updates'}
			</button>
		</div>
	{:else if loadState === 'idle'}
		<p class="text-sm text-slate-500">Add filters to fetch games</p>
	{:else if loadState === 'loading'}
		<p class="text-sm text-slate-400">Loading…</p>
	{:else if loadState === 'error'}
		<p class="text-sm text-rose-300">{loadError}</p>
	{/if}
</section>
