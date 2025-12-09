<script lang="ts">
	import { champions } from '$lib/data/champions';
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
import {
	createDefaultConfig,
	createEmptyPlayers,
	TEAM_ORDER,
	DEFAULT_TEAM_NAMES,
	clonePayload,
	numericFromString,
	createDefaultObjectives,
	objectivesArrayToRecord,
	sanitizeUserText,
	buildObjectiveArray
} from './domain';
	import { env as publicEnv } from '$env/dynamic/public';

import type {
	PlayerRow,
	ScreenshotEntry,
	ScreenshotConfig,
	TeamSide,
	ObjectiveKey,
	TeamObjectives
} from './types';
import type { TournamentSummary, TournamentStageDocument } from '$lib/server/mongo/tournaments-repository';
import type { PlayerLine, PlayerStats, TeamSummary, Side, ObjectiveKind } from '$lib/types/matches';

import ScreenshotUploadSection from './sections/ScreenshotUploadSection.svelte';
import ConfigScoreboardSection from './sections/ConfigScoreboardSection.svelte';
import ParserRunSection from './sections/ParserRunSection.svelte';
import VerifyAssignmentsSection from './sections/VerifyAssignmentsSection.svelte';
import {
	applyOverridesToPayload as applyOverridesToPayloadHelper,
	normalizeSlotsByTeam,
	swapPlayersWithAssignments,
	swapStatsWithAssignments
} from '../shared/editor-helpers';

	// ---------------------------------------------------------------------------
	// constants / ids
	// ---------------------------------------------------------------------------
	const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;
	const TOTAL_ROWS = 10;

	import type { PageData } from './$types';

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);
	const collectionPlayers = $derived(data?.rosterPlayers ?? []);

	const collectionId = $derived($page.params.collectionId ?? '');
	const storageKey = $derived(
		collectionId ? `screenshot-import:${collectionId}` : 'screenshot-import:default'
	);

	const SLOT_COUNT = 4;
	const emptyScreens = () =>
		Array.from({ length: SLOT_COUNT }, () => null as ScreenshotEntry | null);

	// indexedDB constants
	const DB_NAME = 'tiewhy-screenshot-import';
	const DB_VERSION = 1;
	const DB_STORE = 'screenshots';

	// ---------------------------------------------------------------------------
	// state
	// ---------------------------------------------------------------------------
	let screenshots = $state<Array<ScreenshotEntry | null>>(emptyScreens());
let players = $state<PlayerRow[]>(createEmptyPlayers(uuid));
let teamNames = $state<Record<TeamSide, string>>({ ...DEFAULT_TEAM_NAMES });
let teamDisplayNames = $state<Record<TeamSide, string>>({ ...DEFAULT_TEAM_NAMES });
let teamObjectives = $state<Record<TeamSide, TeamObjectives>>(createDefaultObjectives());
	let config = $state<ScreenshotConfig>(createDefaultConfig());

	let pendingChampionSwap = $state<string | null>(null);
	let pendingStatsSwap = $state<string | null>(null);
	let playerStatAssignments = $state<Record<string, any>>({});
	let firstBloodId = $state<string | null>(null);

	let parserRunning = $state(false);
	let parserError = $state<string | null>(null);
	let parserResult = $state<Record<string, any> | null>(null);
	let exportPreview = $state('');
	let copyFeedback = $state('');
	let saveScope = $state<'pickup' | 'tournament'>('pickup');
	let saveTournamentId = $state('');
	let saveTournamentStage = $state('');
let saveSlug = $state('');
	let saveError = $state<string | null>(null);
	let saveSuccess = $state<string | null>(null);
	let saveRunning = $state(false);
	const tournaments = $derived((props.data?.tournaments ?? []) as TournamentSummary[]);
	const selectedTournament = $derived<TournamentSummary | null>(
		tournaments.find((t: TournamentSummary) => t.tournamentId === saveTournamentId) ?? null
	);
	const selectedStage = $derived<TournamentStageDocument | null>(
		selectedTournament?.stages?.find(
			(s: TournamentStageDocument) => s.stageId === saveTournamentStage
		) ?? null
	);

	// keep db handle
	let db: IDBDatabase | null = null;

	// ---------------------------------------------------------------------------
	// helpers: stats mapping for EditableMatchStats
	// ---------------------------------------------------------------------------
	const STAT_FIELD_MAP: Record<string, string> = {
		'combat.kda': 'combat.kda',
		'combat.largestKillingSpree': 'combat.largest_killing_spree',
		'combat.largestMultiKill': 'combat.largest_multi_kill',
		'combat.crowdControlScore': 'combat.crowd_control_score',
		'combat.firstblood': 'combat.first_blood',
		'damageDealt.totalToChampions': 'damage_dealt.total_to_champions',
		'damageDealt.physicalToChampions': 'damage_dealt.physical_to_champions',
		'damageDealt.magicToChampions': 'damage_dealt.magic_to_champions',
		'damageDealt.trueToChampions': 'damage_dealt.true_to_champions',
		'damageDealt.totalDealt': 'damage_dealt.total_dealt',
		'damageDealt.physicalDealt': 'damage_dealt.physical_dealt',
		'damageDealt.magicDealt': 'damage_dealt.magic_dealt',
		'damageDealt.trueDealt': 'damage_dealt.true_dealt',
		'damageDealt.largestCriticalStrike': 'damage_dealt.largest_critical_strike',
		'damageDealt.totalDamageToTurrets': 'damage_dealt.total_damage_to_turrets',
		'damageDealt.totalDamageToObjectives': 'damage_dealt.total_damage_to_objectives',
		'damageTakenAndHealed.damageTaken': 'damage_taken_and_healed.damage_taken',
		'damageTakenAndHealed.physicalDamageTaken': 'damage_taken_and_healed.physical_damage_taken',
		'damageTakenAndHealed.magicDamageTaken': 'damage_taken_and_healed.magic_damage_taken',
		'damageTakenAndHealed.trueDamageTaken': 'damage_taken_and_healed.true_damage_taken',
		'damageTakenAndHealed.selfMitigatedDamage': 'damage_taken_and_healed.self_mitigated_damage',
		'damageTakenAndHealed.damageHealed': 'damage_taken_and_healed.damage_healed',
		'vision.visionScore': 'vision.vision_score',
		'vision.wardsPlaced': 'vision.wards_placed',
		'vision.wardsDestroyed': 'vision.wards_destroyed',
		'vision.controlWardsPurchased': 'vision.control_wards_purchased',
		'incomeAndMinions.goldEarned': 'income_and_minions.gold_earned',
		'incomeAndMinions.goldSpent': 'income_and_minions.gold_spent',
		'incomeAndMinions.minionsKilled': 'income_and_minions.minions_killed',
		'incomeAndMinions.neutralMinionsKilled': 'income_and_minions.neutral_minions_killed',
		'incomeAndMinions.neutralMinionsKilledInTeamJungle':
			'income_and_minions.neutral_minions_killed_in_team_jungle',
		'incomeAndMinions.neutralMinionsKilledInEnemyJungle':
			'income_and_minions.neutral_minions_killed_in_enemy_jungle',
		'misc.towersDestroyed': 'misc.towers_destroyed',
		'misc.inhibitorsDestroyed': 'misc.inhibitors_destroyed'
	};

	const NUMERIC_FIELDS = new Set<string>(
		Object.keys(STAT_FIELD_MAP).filter((field) => field !== 'combat.kda' && field !== 'combat.firstblood')
	);
	const BOOLEAN_FIELDS = new Set<string>(['combat.firstblood']);

	const MATCH_OBJECTIVE_KEYS: ObjectiveKind[] = [
		'towers',
		'inhibitors',
		'barons',
		'dragons',
		'heralds',
		'elders_or_grubs'
	];

	const toSideLabel = (side: TeamSide): Side => (side === 'blue' ? 'Blue Side' : 'Red Side');

	const parseKda = (value: string | null | undefined): [number, number, number] => {
		if (!value) return [0, 0, 0];
		const parts = value.split('/').map((p) => numericFromString(p, 0) ?? 0);
		return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
	};

	const emptyStats = (): PlayerStats => ({
		combat: {
			kda: '',
			largestKillingSpree: 0,
			largestMultiKill: 0,
			crowdControlScore: 0,
			firstblood: false
		},
		damageDealt: {
			totalToChampions: 0,
			physicalToChampions: 0,
			magicToChampions: 0,
			trueToChampions: 0,
			totalDealt: 0,
			physicalDealt: 0,
			magicDealt: 0,
			trueDealt: 0,
			largestCriticalStrike: 0,
			totalDamageToTurrets: 0,
			totalDamageToObjectives: 0
		},
		damageTakenAndHealed: {
			damageHealed: 0,
			damageTaken: 0,
			physicalDamageTaken: 0,
			magicDamageTaken: 0,
			trueDamageTaken: 0,
			selfMitigatedDamage: 0
		},
		vision: {
			visionScore: 0,
			wardsPlaced: 0,
			wardsDestroyed: 0,
			controlWardsPurchased: 0
		},
		incomeAndMinions: {
			goldEarned: 0,
			goldSpent: 0,
			minionsKilled: 0,
			neutralMinionsKilled: 0,
			neutralMinionsKilledInTeamJungle: 0,
			neutralMinionsKilledInEnemyJungle: 0
		},
		misc: {
			towersDestroyed: 0,
			inhibitorsDestroyed: 0
		}
	});

	const buildEditablePlayers = (): Array<PlayerLine & { id: string; slot: number }> => {
		return players.map((row) => {
			const summonerKey =
				typeof row.summoner === 'string' && row.summoner.trim().length
					? row.summoner.trim().toLowerCase()
					: null;
			const assigned =
				playerStatAssignments[row.id] ??
				(summonerKey ? playerStatAssignments[summonerKey] : undefined) ??
				(row.summoner ? playerStatAssignments[row.summoner] : undefined) ??
				{};
			const combat = assigned.combat ?? {};
			const damage = assigned.damage_dealt ?? {};
			const taken = assigned.damage_taken_and_healed ?? {};
			const vision = assigned.vision ?? {};
			const income = assigned.income_and_minions ?? {};
			const misc = assigned.misc ?? {};

			const kdaString =
				typeof combat.kda === 'string' && combat.kda.trim().length ? combat.kda : row.kda ?? '';
			const [k, d, a] = parseKda(kdaString);
			const isFirstBlood =
				firstBloodId === row.id
					? true
					: Boolean(combat.first_blood ?? combat.firstblood ?? misc.firstblood ?? false);

			const stats = emptyStats();
			stats.combat = {
				...stats.combat,
				kda: kdaString,
				largestKillingSpree: numericFromString(combat.largest_killing_spree, 0) ?? 0,
				largestMultiKill: numericFromString(combat.largest_multi_kill, 0) ?? 0,
				crowdControlScore: numericFromString(combat.crowd_control_score, 0) ?? 0,
				firstblood: isFirstBlood
			};
			stats.damageDealt = {
				...stats.damageDealt,
				totalToChampions: numericFromString(damage.total_to_champions, 0) ?? 0,
				physicalToChampions: numericFromString(damage.physical_to_champions, 0) ?? 0,
				magicToChampions: numericFromString(damage.magic_to_champions, 0) ?? 0,
				trueToChampions: numericFromString(damage.true_to_champions, 0) ?? 0,
				totalDealt: numericFromString(damage.total_dealt, 0) ?? 0,
				physicalDealt: numericFromString(damage.physical_dealt, 0) ?? 0,
				magicDealt: numericFromString(damage.magic_dealt, 0) ?? 0,
				trueDealt: numericFromString(damage.true_dealt, 0) ?? 0,
				largestCriticalStrike: numericFromString(damage.largest_critical_strike, 0) ?? 0,
				totalDamageToTurrets: numericFromString(damage.total_damage_to_turrets, 0) ?? 0,
				totalDamageToObjectives: numericFromString(damage.total_damage_to_objectives, 0) ?? 0
			};
			stats.damageTakenAndHealed = {
				...stats.damageTakenAndHealed,
				damageHealed: numericFromString(taken.damage_healed, 0) ?? 0,
				damageTaken: numericFromString(taken.damage_taken, 0) ?? 0,
				physicalDamageTaken: numericFromString(taken.physical_damage_taken, 0) ?? 0,
				magicDamageTaken: numericFromString(taken.magic_damage_taken, 0) ?? 0,
				trueDamageTaken: numericFromString(taken.true_damage_taken, 0) ?? 0,
				selfMitigatedDamage: numericFromString(taken.self_mitigated_damage, 0) ?? 0
			};
			stats.vision = {
				...stats.vision,
				visionScore: numericFromString(vision.vision_score, 0) ?? 0,
				wardsPlaced: numericFromString(vision.wards_placed, 0) ?? 0,
				wardsDestroyed: numericFromString(vision.wards_destroyed, 0) ?? 0,
				controlWardsPurchased: numericFromString(vision.control_wards_purchased, 0) ?? 0
			};
			stats.incomeAndMinions = {
				...stats.incomeAndMinions,
				goldEarned:
					numericFromString(income.gold_earned, numericFromString(row.gold, 0) ?? 0) ?? 0,
				goldSpent: numericFromString(income.gold_spent, 0) ?? 0,
				minionsKilled: numericFromString(income.minions_killed, numericFromString(row.cs, 0) ?? 0) ?? 0,
				neutralMinionsKilled: numericFromString(income.neutral_minions_killed, 0) ?? 0,
				neutralMinionsKilledInTeamJungle:
					numericFromString(income.neutral_minions_killed_in_team_jungle, 0) ?? 0,
				neutralMinionsKilledInEnemyJungle:
					numericFromString(income.neutral_minions_killed_in_enemy_jungle, 0) ?? 0
			};
			stats.misc = {
				...stats.misc,
				towersDestroyed: numericFromString(misc.towers_destroyed, 0) ?? 0,
				inhibitorsDestroyed: numericFromString(misc.inhibitors_destroyed, 0) ?? 0
			};

			return {
				id: row.id,
				slot: row.slot,
				team: toSideLabel(row.team),
				summoner: row.summoner || assigned.summoner || '',
				champion: row.champion || assigned.champion || '',
				k,
				d,
				a,
				kdaRatio: 0,
				damageToChamps: stats.damageDealt.totalToChampions,
				damageShare: 0,
				cs: stats.incomeAndMinions.minionsKilled,
				csPerMin: 0,
				gold: stats.incomeAndMinions.goldEarned,
				goldShare: 0,
				visionScore: stats.vision.visionScore,
				objectiveDamage: stats.damageDealt.totalDamageToObjectives,
				towersDestroyed: stats.misc.towersDestroyed,
				inhibitorsDestroyed: stats.misc.inhibitorsDestroyed,
				stats
			};
		});
	};

	const toObjectiveRecord = (side: TeamSide): Record<ObjectiveKind, number> => {
		const objectives = teamObjectives[side];
		const record: Record<ObjectiveKind, number> = {
			towers: 0,
			inhibitors: 0,
			barons: 0,
			dragons: 0,
			heralds: 0,
			elders_or_grubs: 0
		};
		MATCH_OBJECTIVE_KEYS.forEach((key) => {
			record[key] = numericFromString(objectives?.[key], 0) ?? 0;
		});
		return record;
	};

	const buildEditableTeams = (
		editablePlayers: Array<PlayerLine & { id: string; slot: number }>
	): { blue: TeamSummary; red: TeamSummary } => {
		const bySide: Record<TeamSide, Array<PlayerLine & { id: string; slot: number }>> = {
			blue: [],
			red: []
		};
		editablePlayers.forEach((p) => {
			const side: TeamSide = p.team === 'Blue Side' ? 'blue' : 'red';
			bySide[side].push(p);
		});

		const makeTeam = (side: TeamSide): TeamSummary => {
			const list = bySide[side];
			const totals = list.reduce(
				(acc, p) => {
					acc.kills += p.k;
					acc.deaths += p.d;
					acc.assists += p.a;
					acc.gold += p.stats.incomeAndMinions.goldEarned ?? 0;
					acc.damageToChamps += p.stats.damageDealt.totalToChampions ?? 0;
					acc.objDamage += p.stats.damageDealt.totalDamageToObjectives ?? 0;
					acc.vision += p.stats.vision.visionScore ?? 0;
					acc.cs += p.stats.incomeAndMinions.minionsKilled ?? 0;
					return acc;
				},
				{ kills: 0, deaths: 0, assists: 0, gold: 0, damageToChamps: 0, objDamage: 0, vision: 0, cs: 0 }
			);
			const sideLabel = side === 'blue' ? 'Blue Side' : 'Red Side';
			const name = teamNames[side];
			const displayName = teamDisplayNames[side]?.trim?.();
			return {
				side: sideLabel,
				name,
				displayName: displayName || undefined,
				shortName: undefined,
				kills: totals.kills,
				deaths: totals.deaths,
				assists: totals.assists,
				gold: totals.gold,
				objectives: toObjectiveRecord(side),
				bans: [],
				players: list,
				totalDamageToChamps: totals.damageToChamps,
				totalObjectiveDamage: totals.objDamage,
				totalVisionScore: totals.vision,
				totalCs: totals.cs
			};
		};

		return {
			blue: makeTeam('blue'),
			red: makeTeam('red')
		};
	};

	const editablePlayers = $derived(buildEditablePlayers());
	const editableTeams = $derived(buildEditableTeams(editablePlayers));

	const handleEditableStatChange = (
		playerId: string,
		field: string,
		value: string | number | boolean
	) => {
		const path = STAT_FIELD_MAP[field] ?? field;
		const isNumeric = NUMERIC_FIELDS.has(field);
		const isBoolean = BOOLEAN_FIELDS.has(field);

		const next = clonePayload(playerStatAssignments[playerId] ?? {});
		const segments = path.split('.');
		let cursor: any = next;
		for (let i = 0; i < segments.length - 1; i += 1) {
			const key = segments[i];
			if (!cursor[key] || typeof cursor[key] !== 'object') {
				cursor[key] = {};
			}
			cursor = cursor[key];
		}
		const leaf = segments[segments.length - 1];
		let updated: any = value;
		if (isBoolean) {
			updated = Boolean(value);
		} else if (isNumeric) {
			updated = numericFromString(value as any, 0) ?? 0;
		}
		cursor[leaf] = updated;

		if (field === 'combat.firstblood') {
			if (!next.combat) next.combat = {};
			if (!next.misc) next.misc = {};
			next.combat.first_blood = updated;
			next.misc.firstblood = updated;
			firstBloodId = updated ? playerId : firstBloodId === playerId ? null : firstBloodId;
		}

		playerStatAssignments = { ...playerStatAssignments, [playerId]: next };

		// keep the lightweight player row in sync for quick editing elsewhere
		players = players.map((p) => {
			if (p.id !== playerId) return p;
			if (field === 'combat.kda') return { ...p, kda: String(value ?? '') };
			if (field === 'incomeAndMinions.minionsKilled') return { ...p, cs: String(value ?? '') };
			if (field === 'incomeAndMinions.goldEarned') return { ...p, gold: String(value ?? '') };
			if (field === 'damageDealt.totalToChampions') return { ...p, damage: String(value ?? '') };
			return p;
		});

		if (parserResult) regenExportPreview();
		else persistLightState();
	};

	// ---------------------------------------------------------------------------
	// indexedDB helpers
	// ---------------------------------------------------------------------------
	const openDB = (): Promise<IDBDatabase> => {
		if (db) return Promise.resolve(db);
		return new Promise((resolve, reject) => {
			if (typeof indexedDB === 'undefined') {
				reject(new Error('IndexedDB not available'));
				return;
			}
			const req = indexedDB.open(DB_NAME, DB_VERSION);
			req.onupgradeneeded = () => {
				const database = req.result;
				if (!database.objectStoreNames.contains(DB_STORE)) {
					database.createObjectStore(DB_STORE);
				}
			};
			req.onsuccess = () => {
				db = req.result;
				resolve(req.result);
			};
			req.onerror = () => reject(req.error ?? new Error('indexedDB open error'));
		});
	};

	const idbPutScreenshot = async (slotKey: string, file: File) => {
		const database = await openDB();
		return new Promise<void>((resolve, reject) => {
			const tx = database.transaction(DB_STORE, 'readwrite');
			const store = tx.objectStore(DB_STORE);
			const req = store.put(file, slotKey);
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error ?? new Error('idb put failed'));
		});
	};

	const idbGetScreenshot = async (slotKey: string): Promise<File | null> => {
		const database = await openDB();
		return new Promise((resolve, reject) => {
			const tx = database.transaction(DB_STORE, 'readonly');
			const store = tx.objectStore(DB_STORE);
			const req = store.get(slotKey);
			req.onsuccess = () => resolve(req.result ?? null);
			req.onerror = () => reject(req.error ?? new Error('idb get failed'));
		});
	};

	const idbDeleteScreenshot = async (slotKey: string) => {
		const database = await openDB();
		return new Promise<void>((resolve, reject) => {
			const tx = database.transaction(DB_STORE, 'readwrite');
			const store = tx.objectStore(DB_STORE);
			const req = store.delete(slotKey);
			req.onsuccess = () => resolve();
			req.onerror = () => reject(req.error ?? new Error('idb delete failed'));
		});
	};

	const slotKey = (index: number) => `${storageKey}:slot-${index}`;

	// ---------------------------------------------------------------------------
	// persistence: light (LS) vs heavy (IDB)
	// ---------------------------------------------------------------------------
	const persistLightState = () => {
		if (typeof localStorage === 'undefined') return;
		try {
		const payload = {
			parserResult,
			players,
			teamNames,
			teamDisplayNames,
			teamObjectives,
			playerStatAssignments,
			firstBloodId,
				config,
				screenshotsMeta: screenshots.map((shot, index) =>
					shot
						? {
								index,
								name: shot.name,
								type: shot.file.type || 'image/png'
							}
						: null
				)
			};
			localStorage.setItem(storageKey, JSON.stringify(payload));
		} catch {
			// ignore
		}
	};

	const persistScreenshotsHeavy = async () => {
		const existing = screenshots
			.map((shot, index) => ({ shot, index }))
			.filter((x) => x.shot !== null) as Array<{ shot: ScreenshotEntry; index: number }>;
		if (!existing.length) return;
		for (const { shot, index } of existing) {
			try {
				await idbPutScreenshot(slotKey(index), shot.file);
			} catch {
				// ignore per-slot
			}
		}
	};

	const restorePersistedState = async () => {
	if (typeof localStorage === 'undefined') return;
	try {
		const raw = localStorage.getItem(storageKey);
		if (!raw) return;
		const cached = JSON.parse(raw);

			if (cached?.parserResult) {
				parserResult = cached.parserResult;
			}
		if (Array.isArray(cached.players) && cached.players.length === TOTAL_ROWS) {
			players = cached.players;
		}
		if (cached.teamNames && typeof cached.teamNames === 'object') {
			teamNames = { ...DEFAULT_TEAM_NAMES, ...cached.teamNames };
		}
		if (cached.teamDisplayNames && typeof cached.teamDisplayNames === 'object') {
			teamDisplayNames = { ...DEFAULT_TEAM_NAMES, ...cached.teamDisplayNames };
		}
		if (cached.teamObjectives && typeof cached.teamObjectives === 'object') {
			teamObjectives = { ...teamObjectives, ...cached.teamObjectives };
		}
			if (cached.playerStatAssignments && typeof cached.playerStatAssignments === 'object') {
				playerStatAssignments = cached.playerStatAssignments;
			}
			if (typeof cached.firstBloodId === 'string') {
				firstBloodId = cached.firstBloodId;
			}
			if (cached.config && typeof cached.config === 'object') {
				config = { ...createDefaultConfig(), ...cached.config };
			}

			if (Array.isArray(cached.screenshotsMeta)) {
				const restored: Array<ScreenshotEntry | null> = await Promise.all(
					cached.screenshotsMeta.map(async (meta: any, idx: number) => {
						if (!meta) return null;
						try {
							const file = await idbGetScreenshot(slotKey(idx));
							if (!file) return null;
							return {
								id: uuid(),
								name: file.name,
								size: file.size,
								previewUrl: URL.createObjectURL(file),
								file
							};
						} catch {
							return null;
						}
					})
				);
				screenshots = restored;
			}

			if (parserResult) {
				regenExportPreview();
			}
		} catch {
			clearPersistedState();
		}
	};

	onMount(() => {
		void restorePersistedState();
	});

	const clearPersistedState = () => {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.removeItem(storageKey);
		} catch {
			// ignore
		}
	};

	// ---------------------------------------------------------------------------
	// shared handlers
	// ---------------------------------------------------------------------------
	const updateConfigBan = (side: TeamSide, index: number, value: string) => {
		const next = side === 'blue' ? [...config.blue_bans] : [...config.red_bans];
		next[index] = value;
		config = side === 'blue' ? { ...config, blue_bans: next } : { ...config, red_bans: next };
		persistLightState();
	};

	const setTeam1Side = (side: 'Blue Side' | 'Red Side') => {
		config = { ...config, team1_side: side };
		persistLightState();
	};

	const resetAfterScreenshotChange = () => {
		parserResult = null;
		exportPreview = '';
		parserError = null;
		playerStatAssignments = {};
		teamObjectives = createDefaultObjectives();
		teamDisplayNames = { ...DEFAULT_TEAM_NAMES };
		persistLightState();
	};

	const setScreenshot = (index: number, entry: ScreenshotEntry | null) => {
		if (index < 0 || index >= SLOT_COUNT) return;
		const next = [...screenshots];
		const prev = next[index];
		if (prev) URL.revokeObjectURL(prev.previewUrl);
		next[index] = entry;
		screenshots = next;

		if (!entry && next.every((shot) => !shot)) {
			// fully cleared via individual removes
			players = createEmptyPlayers(uuid);
			teamNames = { ...DEFAULT_TEAM_NAMES };
			teamObjectives = createDefaultObjectives();
			playerStatAssignments = {};
			parserResult = null;
			exportPreview = '';
			parserError = null;
			clearPersistedState();
			// also clear IDB slots
			void (async () => {
				for (let i = 0; i < SLOT_COUNT; i += 1) {
					try {
						await idbDeleteScreenshot(slotKey(i));
					} catch {
						// ignore
					}
				}
			})();
		} else {
			resetAfterScreenshotChange();
			persistLightState();

			if (entry) {
				// write just this slot
				void idbPutScreenshot(slotKey(index), entry.file);
			} else {
				// remove this slot
				void idbDeleteScreenshot(slotKey(index));
			}

			// if all 4 filled now, persist all heavy
			if (next.every((shot) => !!shot)) {
				void persistScreenshotsHeavy();
			}
		}
	};

	const removeScreenshot = (index: number) => {
		setScreenshot(index, null);
	};

	// clear-all handler (called from upload section)
	const clearAllScreenshots = async () => {
		// revoke current objectURLs
		screenshots.forEach((shot) => {
			if (shot) URL.revokeObjectURL(shot.previewUrl);
		});
		screenshots = emptyScreens();

		// reset everything just like when all slots are empty
		players = createEmptyPlayers(uuid);
		teamNames = { ...DEFAULT_TEAM_NAMES };
		teamObjectives = createDefaultObjectives();
		playerStatAssignments = {};
		firstBloodId = null;
		parserResult = null;
		exportPreview = '';
		parserError = null;

		clearPersistedState();

		// wipe 4 slots from indexedDB
		try {
			for (let i = 0; i < SLOT_COUNT; i += 1) {
				await idbDeleteScreenshot(slotKey(i));
			}
		} catch {
			// ignore
		}

		// re-store clean state
		persistLightState();
	};

	const buildParserConfig = () => ({
		team1_side: config.team1_side,
		blue_bans: config.blue_bans,
		red_bans: config.red_bans,
		roster: players.map((p) => ({
			team: p.team === 'blue' ? 'Blue Side' : 'Red Side',
			summoner: p.summoner,
			champion: p.champion
		}))
	});

	const submitToParser = async () => {
		parserError = null;
		copyFeedback = '';

		const filledShots = screenshots.filter((shot): shot is ScreenshotEntry => Boolean(shot));
		if (filledShots.length !== SLOT_COUNT) {
			parserError = 'Upload all four screenshots before running the parser.';
			return;
		}

		const cfg = buildParserConfig();
		if (cfg.roster.filter((r) => r.champion && r.summoner).length !== TOTAL_ROWS) {
			parserError = 'Fill champion and summoner for all 10 players before running the parser.';
			return;
		}

		const formData = new FormData();
		formData.append('config', JSON.stringify(cfg));
		filledShots.forEach((shot) => formData.append('images[]', shot.file, shot.name));

		parserRunning = true;
		parserResult = null;
		exportPreview = '';
		firstBloodId = null;

		try {
			const parserBase = publicEnv.PUBLIC_PARSER_API_URL?.trim?.();
			const runPath = parserBase
				? `${parserBase.replace(/\/$/, '')}/run`
				: collectionId
					? `/${collectionId}/upload/screenshot-import/run`
					: '/upload/screenshot-import/run';
			const res = await fetch(runPath, { method: 'POST', body: formData });
			const payload = await res.json();
			if (!res.ok) throw new Error(payload?.error ?? 'Parser run failed');
			populateFromParser(payload);
			// after success, persist light & heavy
			persistLightState();
			await persistScreenshotsHeavy();
		} catch (err) {
			parserError = err instanceof Error ? err.message : 'Unknown error';
		} finally {
			parserRunning = false;
		}
	};

	const hydrateFromParser = (payload: Record<string, any>) => {
		const template = createEmptyPlayers(uuid);
		const names = { ...DEFAULT_TEAM_NAMES };
		const displayNames: Record<TeamSide, string> = { ...DEFAULT_TEAM_NAMES };
		const teams = Array.isArray(payload?.teams) ? payload.teams : [];
		const statAssignments: Record<string, any> = {};
		const objectivesDraft = createDefaultObjectives();

		teams.slice(0, TEAM_ORDER.length).forEach((team, index) => {
			const side = TEAM_ORDER[index];
			if (team?.name) names[side] = team.name;
			if (team?.displayName) displayNames[side] = team.displayName;
			const parsedObjectives = objectivesArrayToRecord(team?.objectives_from_scoreboard_order);
			const hasParserObjectives =
				Array.isArray(team?.objectives_from_scoreboard_order) &&
				team.objectives_from_scoreboard_order.length > 0;
			objectivesDraft[side] = hasParserObjectives ? parsedObjectives : teamObjectives[side];
			const roster = Array.isArray(team?.players) ? team.players.slice(0, 5) : [];
			roster.forEach((entry: any, slotIndex: number) => {
				const abs = side === 'blue' ? slotIndex : 5 + slotIndex;
				const row = {
					id: uuid(),
					team: side,
					slot: slotIndex + 1,
					champion: entry?.champion ?? '',
					summoner: entry?.summoner ?? '',
					kda: entry?.combat?.kda ?? '',
					cs: entry?.income_and_minions?.minions_killed?.toString?.() ?? '',
					gold: entry?.income_and_minions?.gold_earned?.toString?.() ?? '',
					damage: entry?.damage_dealt?.total_to_champions?.toString?.() ?? ''
				};
				template[abs] = row;
				statAssignments[row.id] = clonePayload(entry ?? {});
			});
		});
	return {
		players: template,
		teamNames: names,
		displayNames,
		assignments: statAssignments,
		objectives: objectivesDraft
	};
};

const applyHydratedState = (hydrated: {
	players: PlayerRow[];
	teamNames: Record<TeamSide, string>;
	displayNames: Record<TeamSide, string>;
	assignments: Record<string, any>;
	objectives: Record<TeamSide, TeamObjectives>;
}) => {
	players = hydrated.players;
	teamNames = hydrated.teamNames;
	teamDisplayNames = hydrated.displayNames;
	pendingChampionSwap = null;
	pendingStatsSwap = null;
	playerStatAssignments = hydrated.assignments;
	teamObjectives = hydrated.objectives;
	firstBloodId = null;
	};

	const applyOverridesToPayload = (basePayload: Record<string, any>) => {
		const clone = clonePayload(basePayload);
		const playersByTeam = new Map<string, PlayerRow[]>();
		players.forEach((p) => {
			const label = teamNames[p.team];
			if (!playersByTeam.has(label)) playersByTeam.set(label, []);
			playersByTeam.get(label)!.push(p);
		});

		if (Array.isArray(clone.teams)) {
			clone.teams = clone.teams.map((team: any, idx: number) => {
				const overrides = playersByTeam.get(team?.name ?? '');
				if (!overrides) return team;
		const sorted = [...overrides].sort((a, b) => a.slot - b.slot);
		const updatedPlayers = (team.players ?? []).map((entry: any, i: number) => {
			const override = sorted[i];
			if (!override) return entry;
			const assigned = playerStatAssignments[override.id] ?? entry;
					const base = clonePayload(assigned ?? {});
					const isFirstBlood = firstBloodId === override.id;
					return {
						...base,
						team: team?.name ?? base.team,
						summoner: override.summoner,
						champion: override.champion,
							combat: {
								...(base.combat ?? {}),
								kda: override.kda || base.combat?.kda,
								firstblood: isFirstBlood
							},
							income_and_minions: {
								...(base.income_and_minions ?? {}),
								gold_earned: numericFromString(
									override.gold,
								base.income_and_minions?.gold_earned
							),
							minions_killed: numericFromString(
								override.cs,
								base.income_and_minions?.minions_killed
							)
						},
						damage_dealt: {
							...(base.damage_dealt ?? {}),
								total_to_champions: numericFromString(
									override.damage,
									base.damage_dealt?.total_to_champions
								)
							},
							misc: {
								...(base.misc ?? {})
							}
						};
					});
		const sideKey =
			team?.name === teamNames.blue
				? 'blue'
				: team?.name === teamNames.red
					? 'red'
					: TEAM_ORDER[idx];
		const objectiveInput = sideKey ? teamObjectives[sideKey] : undefined;
		const objectivesArray = objectiveInput
			? buildObjectiveArray(objectiveInput, team.objectives_from_scoreboard_order)
			: team.objectives_from_scoreboard_order;
		const nextTeam = {
			...team,
			players: updatedPlayers,
			objectives_from_scoreboard_order: objectivesArray
		};
		const displayName = teamDisplayNames[sideKey]?.trim?.();
		if (displayName) nextTeam.displayName = displayName;
		return nextTeam;
	});
}

		return clone;
	};

	const populateFromParser = (payload: Record<string, any>) => {
		parserResult = payload;
		const hydrated = hydrateFromParser(payload);
		applyHydratedState(hydrated);
		regenExportPreview();
	};

	const regenExportPreview = () => {
		if (!parserResult) {
			exportPreview = '';
			clearPersistedState();
			return;
		}

		const clone = applyOverridesToPayload(parserResult);
		exportPreview = JSON.stringify(clone, null, 2);
		persistLightState();
	};

	const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
		players = players.map((p) => (p.id === id ? { ...p, [field]: value } : p));
		if (parserResult) regenExportPreview();
		else persistLightState();
	};

	const updateObjective = (side: TeamSide, key: ObjectiveKey, value: string) => {
		const sanitized = sanitizeUserText(value);
		teamObjectives = {
			...teamObjectives,
			[side]: {
				...teamObjectives[side],
				[key]: sanitized
			}
		};
		if (parserResult) regenExportPreview();
		else persistLightState();
	};

	const copyExport = async () => {
		if (!exportPreview || typeof navigator === 'undefined') return;
		await navigator.clipboard.writeText(exportPreview);
		copyFeedback = 'Copied!';
		setTimeout(() => (copyFeedback = ''), 1600);
	};

	const setFirstBlood = (id: string | null) => {
		firstBloodId = id;
		if (parserResult) regenExportPreview();
		else persistLightState();
	};

	const applyScope = (scope: 'pickup' | 'tournament') => {
		saveScope = scope;
		if (scope !== 'tournament') {
			saveTournamentId = '';
			saveTournamentStage = '';
			return;
		}
		// default to first tournament when entering tournament mode
		if (!saveTournamentId && tournaments.length) {
			saveTournamentId = tournaments[0].tournamentId;
			saveTournamentStage = tournaments[0].stages?.[0]?.stageId ?? '';
		}
	};

	const applyTournament = (id: string) => {
		saveTournamentId = id;
		const match = tournaments.find((t) => t.tournamentId === id);
		if (match) {
			// keep stage if still valid, otherwise default to first stage
			const stillValid = match.stages?.some((s) => s.stageId === saveTournamentStage);
			saveTournamentStage = stillValid ? saveTournamentStage : match.stages?.[0]?.stageId ?? '';
		} else {
			saveTournamentStage = '';
		}
	};

const applyStage = (stageId: string) => {
	saveTournamentStage = stageId;
};

const applyTeamDisplayName = (side: TeamSide, value: string) => {
	const sanitized = sanitizeUserText(value);
	teamDisplayNames = { ...teamDisplayNames, [side]: sanitized };
	if (parserResult) regenExportPreview();
	else persistLightState();
};

 const buildGamePayload = () => {
		if (!parserResult) return null;
		const payload = applyOverridesToPayload(parserResult);
		if (collectionId) {
			payload.collectionIds = Array.from(new Set([...(payload.collectionIds ?? []), collectionId]));
		}
		payload.scope = saveScope;
		payload.tournamentId =
			saveScope === 'tournament' && selectedTournament ? selectedTournament.tournamentId : null;
		payload.tournamentName =
			saveScope === 'tournament' && selectedTournament ? selectedTournament.name : null;
		payload.tournamentStageId =
			saveScope === 'tournament' && selectedStage ? selectedStage.stageId : null;
		if (saveSlug.trim().length) payload.slug = saveSlug.trim();
		payload.sources = Array.isArray(payload.sources) ? payload.sources : [];
		payload.sources.push({ type: 'upload', reference: 'screenshot-import' });
		return payload;
	};

	const saveGame = async () => {
		saveError = null;
		saveSuccess = null;

		if (!parserResult) {
			saveError = 'Run the parser and verify assignments before saving.';
			return;
		}

		const payload = buildGamePayload();
		if (!payload) {
			saveError = 'No payload to save.';
			return;
		}

		saveRunning = true;
		try {
			const res = await fetch('/api/games', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const body = await res.json();
			if (!res.ok) {
				throw new Error(body?.error ?? 'Failed to save game');
			}
			saveSuccess = body?.slug ? `Saved as ${body.slug}` : 'Saved';
		} catch (err) {
			saveError = err instanceof Error ? err.message : 'Failed to save game';
		} finally {
			saveRunning = false;
		}
	};

	const toggleSwap = (id: string) => {
		if (!pendingChampionSwap) {
			pendingChampionSwap = id;
			return;
		}
		if (pendingChampionSwap === id) {
			pendingChampionSwap = null;
			return;
		}
		const { players: nextPlayers, assignments } = swapPlayersWithAssignments(
			players,
			playerStatAssignments,
			pendingChampionSwap,
			id
		);
		players = nextPlayers;
		playerStatAssignments = assignments;
		pendingChampionSwap = null;
		if (parserResult) regenExportPreview();
		else persistLightState();
	};

	const toggleStatsSwap = (id: string) => {
		if (!pendingStatsSwap) {
			pendingStatsSwap = id;
			return;
		}
		if (pendingStatsSwap === id) {
			pendingStatsSwap = null;
			return;
		}

		const { players: nextPlayers, assignments } = swapStatsWithAssignments(
			players,
			playerStatAssignments,
			pendingStatsSwap,
			id
		);
		players = nextPlayers;
		playerStatAssignments = assignments;
		pendingStatsSwap = null;
		if (parserResult) regenExportPreview();
		else persistLightState();
	};
</script>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10">
	<ScreenshotUploadSection
		{screenshots}
		on:setScreenshot={({ detail }) => setScreenshot(detail.index, detail.entry)}
		on:remove={({ detail }) => removeScreenshot(detail.index)}
		on:clearAll={clearAllScreenshots}
	/>

	<ConfigScoreboardSection
		{players}
		{config}
		{teamNames}
		teamOrder={TEAM_ORDER}
		{champions}
		{collectionPlayers}
		objectives={teamObjectives}
		on:updatePlayer={({ detail }) => updatePlayer(detail.id, detail.field, detail.value)}
		on:updateBan={({ detail }) => updateConfigBan(detail.side, detail.index, detail.value)}
		on:setTeam1Side={({ detail }) => setTeam1Side(detail.side)}
		{pendingChampionSwap}
		{pendingStatsSwap}
		on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
		on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
		on:updateObjective={({ detail }) => updateObjective(detail.side, detail.key, detail.value)}
	/>

		<ParserRunSection {parserRunning} {parserError} on:run={submitToParser} />

		{#if parserResult}
			<VerifyAssignmentsSection
				{players}
				{teamNames}
				team1Side={config.team1_side}
				teamDisplayNames={teamDisplayNames}
				teamOrder={TEAM_ORDER}
				{exportPreview}
				{copyFeedback}
				{pendingChampionSwap}
				{pendingStatsSwap}
				editablePlayers={editablePlayers}
				editableTeams={editableTeams}
				{firstBloodId}
				{tournaments}
				{saveScope}
				{saveTournamentId}
				{saveTournamentStage}
				{saveSlug}
				{saveRunning}
				{saveError}
				{saveSuccess}
				on:toggleSwap={({ detail }) => toggleSwap(detail.id)}
				on:toggleStatsSwap={({ detail }) => toggleStatsSwap(detail.id)}
				on:statChange={({ detail }) => handleEditableStatChange(detail.id, detail.field, detail.value)}
				on:copy={copyExport}
				on:setFirstBlood={({ detail }) => setFirstBlood(detail.id)}
				on:setScope={({ detail }) => applyScope(detail.scope)}
				on:setTeamDisplayName={({ detail }) => applyTeamDisplayName(detail.side, detail.value)}
				on:setTournamentId={({ detail }) => applyTournament(detail.value)}
				on:setTournamentStage={({ detail }) => applyStage(detail.value)}
				on:setSlug={({ detail }) => (saveSlug = detail.value)}
				on:save={saveGame}
				on:clear={() => {
					if (!parserResult) return;
					const hydrated = hydrateFromParser(parserResult);
				applyHydratedState(hydrated);
				regenExportPreview();
			}}
		/>
	{/if}
</div>
