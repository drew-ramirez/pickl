// $lib/controllers/share-controller.ts
import { derived, get, writable } from 'svelte/store';
import type { Player, PlayerType, Role } from '$lib/types/player';
import { createManualDraftPlayer } from '$lib/utils/draft-page';
import {
	balanceInhouseTeams,
	createManualLobbyPlayer,
	createPlaceholderLobbyPlayer,
	defaultDraftLobbyState,
	defaultRankPoints,
	fillLobbyPlayers,
	lobbyPlayerRoles,
	lobbyIdentityKey,
	normalizeRiotId,
	normalizeLobbyRoles,
	parseInhouseLobbyText,
	rankBucketForPlayer,
	rankBucketValues,
	sanitizeInhouseParticipantCount,
	withLobbyRoles,
	type DraftLobbyPlayer,
	type DraftLobbyState,
	type DraftMode,
	type InhouseBalanceResult,
	type InhouseParticipantCount,
	type RankBucket as InhouseRankBucket
} from '$lib/utils/inhouse-draft';
import {
	coreRoles,
	createEmptyTeam,
	initialTeams,
	rosterExport,
	type Team
} from '$lib/utils/teams';

type Mode = 'admin' | 'viewer';

export type RankFilter =
	| 'All'
	| 'Bronze'
	| 'Silver'
	| 'Gold'
	| 'Platinum'
	| 'Emerald'
	| 'Diamond'
	| 'Master'
	| 'Grandmaster'
	| 'Challenger';

export type DraftSettings = {
	searchTerm: string;
	roleFilter: Role | 'All';
	typeFilter: PlayerType | 'All';
	rankFilter: RankFilter;
};

type ShareControllerOptions = {
	initialTeams?: Team[];
	collectionId?: string;
	tournamentId?: string | null;
	tournamentStageId?: string | null;
	isAdmin?: boolean;
	importedPlayers?: Player[];
	initialDraftMode?: DraftMode;
};

type ShareController = ReturnType<typeof createShareController>;

type PersistedTeam = {
	id: string;
	name: string;
	slots: Record<string, string | null>;
};

type DraftSnapshot = {
	teams?: unknown[] | null;
	settings?: DraftSettings | null;
	tournamentId?: string | null;
	tournamentStageId?: string | null;
};

const validRoles: Array<Role | 'All'> = ['All', ...coreRoles];
const validTypes: Array<PlayerType | 'All'> = ['All', 'Primary Player', 'Substitute Player'];
const validRanks: RankFilter[] = [
	'All',
	'Bronze',
	'Silver',
	'Gold',
	'Platinum',
	'Emerald',
	'Diamond',
	'Master',
	'Grandmaster',
	'Challenger'
];

const defaultSettings: DraftSettings = {
	searchTerm: '',
	roleFilter: 'All',
	typeFilter: 'All',
	rankFilter: 'All'
};

const rankWeights: Record<RankFilter, number> = {
	All: 0,
	Bronze: 1,
	Silver: 2,
	Gold: 3,
	Platinum: 4,
	Emerald: 5,
	Diamond: 6,
	Master: 7,
	Grandmaster: 8,
	Challenger: 9
};

const sanitizeSettings = (settings?: DraftSettings): DraftSettings => ({
	searchTerm:
		typeof settings?.searchTerm === 'string' ? settings.searchTerm : defaultSettings.searchTerm,
	roleFilter: validRoles.includes(settings?.roleFilter as Role | 'All')
		? (settings?.roleFilter as Role | 'All')
		: defaultSettings.roleFilter,
	typeFilter: validTypes.includes(settings?.typeFilter as PlayerType | 'All')
		? (settings?.typeFilter as PlayerType | 'All')
		: defaultSettings.typeFilter,
	rankFilter: validRanks.includes(settings?.rankFilter as RankFilter)
		? (settings?.rankFilter as RankFilter)
		: defaultSettings.rankFilter
});

const cloneTeam = (team: Team, index: number): Team => {
	const fallbackId = `team-${index + 1}`;
	const fallbackName = `Team ${index + 1}`;
	const base = createEmptyTeam(team.name ?? fallbackName, team.id ?? fallbackId);

	for (const role of Object.keys(base.slots) as Role[]) {
		base.slots[role] = team.slots?.[role] ?? null;
	}

	return base;
};

const buildInitialTeams = (options?: ShareControllerOptions): Team[] => {
	if (options?.initialTeams?.length) {
		return options.initialTeams.map((team, index) => cloneTeam(team, index));
	}

	return initialTeams();
};

const inhouseTeams = (): Team[] => [
	createEmptyTeam('Blue Side', 'inhouse-blue'),
	createEmptyTeam('Red Side', 'inhouse-red')
];

const sanitizeDraftMode = (value: unknown): DraftMode =>
	value === 'inhouse' || value === 'tournament' ? value : 'tournament';

const sanitizeRankPoints = (value: unknown): Record<InhouseRankBucket, number> => {
	const next = { ...defaultRankPoints };
	if (!value || typeof value !== 'object') return next;
	const candidate = value as Record<string, unknown>;

	for (const rank of rankBucketValues) {
		const raw = candidate[rank];
		const points = typeof raw === 'number' ? raw : Number(raw);
		if (Number.isFinite(points)) next[rank] = Math.min(99, Math.max(0, Math.round(points)));
	}

	return next;
};

const sanitizeLobbyState = (value?: DraftLobbyState | null): DraftLobbyState => {
	const defaults = defaultDraftLobbyState();
	const rankPoints = sanitizeRankPoints(value?.rankPoints);
	const participantCount = sanitizeInhouseParticipantCount(value?.participantCount);
	const players = Array.isArray(value?.players)
		? value.players
				.filter((player): player is DraftLobbyPlayer => Boolean(player?.riotId))
				.map((player) => ({
					...player,
					riotId: normalizeRiotId(player.riotId),
					lobbyId: player.lobbyId || lobbyIdentityKey(player.riotId),
					roles: lobbyPlayerRoles(player),
					rankBucket: rankBucketValues.includes(player.rankBucket) ? player.rankBucket : 'Unranked',
					draftPoints: Number.isFinite(player.draftPoints)
						? Math.min(99, Math.max(0, Math.round(player.draftPoints)))
						: (rankPoints[player.rankBucket] ?? 0)
				}))
				.slice(0, participantCount)
		: [];

	return {
		players: fillLobbyPlayers(players, participantCount, rankPoints),
		rankPoints,
		opggRegion: value?.opggRegion?.trim() || defaults.opggRegion,
		participantCount: participantCount ?? defaults.participantCount
	};
};

// ---- rank helpers -----------------------------------------------------------
const normalizeRank = (p: Player): RankFilter => {
	// Try common fields you might have on Player
	const raw = ((p as any).rank ??
		(p as any).tier ??
		(p as any).elo ??
		(p as any).highestRank ??
		(p as any).peakRank ??
		(p as any).lastRank ??
		'') as string;
	const s = String(raw).trim().toLowerCase();
	if (!s) return 'All';

	if (s.startsWith('bronze')) return 'Bronze';
	if (s.startsWith('silver')) return 'Silver';
	if (s.startsWith('gold')) return 'Gold';
	if (s.startsWith('plat')) return 'Platinum';
	if (s.startsWith('emerald')) return 'Emerald';
	if (s.startsWith('diamond')) return 'Diamond';
	if (s.startsWith('master')) return 'Master';
	if (s.startsWith('grand') || s === 'gm' || s.startsWith('gm')) return 'Grandmaster';
	if (s.startsWith('chall')) return 'Challenger';
	return 'All';
};
// ----------------------------------------------------------------------------
const rankScore = (player: Player): number => rankWeights[normalizeRank(player)] ?? 0;

const serpentineOrder = (size: number): number[] => {
	const order: number[] = [];
	let left = 0;
	let right = size - 1;
	while (left <= right) {
		order.push(left);
		if (left !== right) order.push(right);
		left += 1;
		right -= 1;
	}
	return order.slice(0, size);
};

export function mergeDraftPlayerPool(
	basePlayers: Player[],
	importedPlayers: Player[] = []
): Player[] {
	const byKey = new Map<string, Player>();

	for (const player of basePlayers) {
		if (!player.riotId) continue;
		byKey.set(lobbyIdentityKey(player.riotId), {
			...player,
			riotId: normalizeRiotId(player.riotId)
		});
	}

	for (const player of importedPlayers) {
		if (!player.riotId) continue;
		const key = lobbyIdentityKey(player.riotId);
		const existing = byKey.get(key);
		if (!existing) {
			byKey.set(key, { ...player, riotId: normalizeRiotId(player.riotId) });
			continue;
		}

		byKey.set(key, {
			...existing,
			riotId: normalizeRiotId(player.riotId),
			puuid: player.puuid ?? existing.puuid ?? null,
			profileIconId: player.profileIconId ?? existing.profileIconId ?? null,
			summonerName: player.summonerName ?? existing.summonerName ?? null,
			tagLine: player.tagLine ?? existing.tagLine ?? null,
			platformId: player.platformId ?? existing.platformId ?? null,
			accountRegion: player.accountRegion ?? existing.accountRegion ?? null
		});
	}

	return [...byKey.values()];
}

export const createShareController = (options?: ShareControllerOptions) => {
	const collectionId = options?.collectionId ?? 'default';
	const players = mergeDraftPlayerPool([], options?.importedPlayers ?? []);
	const playerByRiotId = new Map(
		players.map((player) => [lobbyIdentityKey(player.riotId), player] as const)
	);
	const initialDraftMode: DraftMode =
		options?.initialDraftMode === 'inhouse' ? 'inhouse' : 'tournament';
	const initialTournamentTeams = buildInitialTeams(options);
	const initialInhouseTeams = inhouseTeams();

	const teams = writable<Team[]>(
		initialDraftMode === 'inhouse' ? initialInhouseTeams : initialTournamentTeams
	);
	const settings = writable<DraftSettings>(sanitizeSettings());
	const draftMode = writable<DraftMode>(initialDraftMode);
	const lobby = writable<DraftLobbyState>(defaultDraftLobbyState());
	const balanceSummary = writable<InhouseBalanceResult | null>(null);
	let tournamentTeamsCache = initialTournamentTeams;
	let inhouseTeamsCache = initialInhouseTeams;
	const canAdmin = options?.isAdmin ?? true;
	const mode = writable<Mode>(canAdmin ? 'admin' : 'viewer');
	const tournamentId = writable<string | null>(options?.tournamentId ?? null);
	const tournamentStageId = writable<string | null>(options?.tournamentStageId ?? null);

	let isHydrating = false;
	let hasLoaded = false;
	let persistTimer: ReturnType<typeof setTimeout> | null = null;
	const canEditPersistedDraft = () => canAdmin && get(mode) === 'admin';
	const canEditLobbyDraft = () => get(draftMode) === 'inhouse' || canEditPersistedDraft();

	const assignedIds = derived(teams, ($teams) => {
		const ids = new Set<string>();

		for (const team of $teams) {
			for (const role of Object.keys(team.slots) as Role[]) {
				const player = team.slots[role];
				if (player?.riotId) ids.add(lobbyIdentityKey(player.riotId));
			}
		}

		return ids;
	});

	const filteredPlayers = derived([assignedIds, settings], ([$assignedIds, $settings]) =>
		players
			.filter((player) => !$assignedIds.has(lobbyIdentityKey(player.riotId)))
			.filter((player) =>
				[player.twitchUsername, player.riotId]
					.join(' ')
					.toLowerCase()
					.includes($settings.searchTerm.toLowerCase())
			)
			.filter((player) =>
				$settings.roleFilter === 'All' ? true : player.primaryRole === $settings.roleFilter
			)
			.filter((player) =>
				$settings.typeFilter === 'All' ? true : player.playerType === $settings.typeFilter
			)
			.filter((player) =>
				$settings.rankFilter === 'All' ? true : normalizeRank(player) === $settings.rankFilter
			)
	);

	const exportJson = derived(teams, ($teams) => rosterExport($teams));

	const resolvePlayer = (
		riotId: string | null | undefined,
		lobbyPlayers = get(lobby).players,
		role: Role = 'N/A'
	): Player | null => {
		if (!riotId) return null;
		const normalizedRiotId = normalizeRiotId(riotId);
		const key = lobbyIdentityKey(normalizedRiotId);
		const lobbyPlayer = lobbyPlayers.find((player) => lobbyIdentityKey(player.riotId) === key);
		return lobbyPlayer ?? playerByRiotId.get(key) ?? createManualDraftPlayer(normalizedRiotId, role);
	};

	const hydratePersistedTeams = (
		payload: PersistedTeam[],
		lobbyPlayers = get(lobby).players
	): Team[] => {
		if (!payload.length) return buildInitialTeams(options);

		return payload.map((team, index) => {
			const fallbackId = `team-${index + 1}`;
			const fallbackName = `Team ${index + 1}`;
			const base = createEmptyTeam(team.name ?? fallbackName, team.id ?? fallbackId);

			for (const [role, riotId] of Object.entries(team.slots ?? {})) {
				if (role in base.slots) {
					base.slots[role as Role] = resolvePlayer(riotId, lobbyPlayers, role as Role);
				}
			}

			return base;
		});
	};

	const hydrateIncomingTeams = (payload: unknown[]): Team[] => {
		const persistedTeams: PersistedTeam[] = [];

		for (const item of payload) {
			if (!item || typeof item !== 'object') continue;
			const candidate = item as Record<string, unknown>;
			const id =
				typeof candidate.id === 'string' ? candidate.id : `team-${persistedTeams.length + 1}`;
			const name =
				typeof candidate.name === 'string' ? candidate.name : `Team ${persistedTeams.length + 1}`;
			const slots: Record<string, string | null> = {};
			const rawSlots =
				candidate.slots && typeof candidate.slots === 'object' ? candidate.slots : {};

			for (const [role, slotValue] of Object.entries(rawSlots)) {
				if (slotValue === null || typeof slotValue === 'string') {
					slots[role] = slotValue;
				} else if (slotValue && typeof slotValue === 'object') {
					const player = slotValue as Record<string, unknown>;
					slots[role] = typeof player.riotId === 'string' ? player.riotId : null;
				}
			}

			persistedTeams.push({ id, name, slots });
		}

		return hydratePersistedTeams(persistedTeams);
	};

	const serializeTeamsForPersistence = ($teams: Team[]): PersistedTeam[] =>
		$teams.map((t, index) => {
			const fallbackId = `team-${index + 1}`;
			const fallbackName = `Team ${index + 1}`;
			const slots = Object.fromEntries(
				(Object.keys(t.slots) as Role[]).map((role) => [role, t.slots[role]?.riotId ?? null])
			);

			return {
				id: t.id || fallbackId,
				name: t.name || fallbackName,
				slots
			};
		});

	const serializeDraftBoardForPersistence = () => ({
		teams: serializeTeamsForPersistence(get(teams)),
		settings: sanitizeSettings(get(settings)),
		tournamentId: get(tournamentId),
		tournamentStageId: get(tournamentStageId)
	});

	const schedulePersist = () => {
		if (isHydrating || !hasLoaded) return;

		if (persistTimer) clearTimeout(persistTimer);
		persistTimer = setTimeout(() => {
			void persistDraftBoard();
		}, 400);
	};

	const persistDraftBoard = async (broadcast = false) => {
		if (typeof fetch === 'undefined') return;
		if (get(mode) !== 'admin') return;
		if (get(draftMode) === 'inhouse') return;

		const payload = {
			...serializeDraftBoardForPersistence(),
			broadcast
		};
		const headers: Record<string, string> = { 'content-type': 'application/json' };
		if (broadcast) headers['x-draft-broadcast'] = '1';

		try {
			await fetch(`/api/collections/${collectionId}/draft`, {
				method: 'PUT',
				headers,
				body: JSON.stringify(payload)
			});
		} catch (error) {
			console.error('[draft-board] Failed to save roster', error);
		}
	};

	const loadDraftBoard = async () => {
		if (typeof fetch === 'undefined') {
			hasLoaded = true;
			return;
		}

		try {
			const response = await fetch(`/api/collections/${collectionId}/draft`);
			if (!response.ok) {
				hasLoaded = true;
				return;
			}

			const result: {
				data: {
					teams?: PersistedTeam[];
					settings?: DraftSettings | null;
					tournamentId?: string | null;
					tournamentStageId?: string | null;
				} | null;
			} = await response.json();

			if (result?.data?.teams || result?.data?.settings) {
				isHydrating = true;

				if (result.data.teams) {
					const hydratedTeams = hydratePersistedTeams(result.data.teams);
					teams.set(hydratedTeams);
					tournamentTeamsCache = hydratedTeams;
				}

				if (result.data.settings) {
					settings.set(sanitizeSettings(result.data.settings));
				}

				if ('tournamentId' in result.data) {
					tournamentId.set(result.data.tournamentId ?? null);
				}

				if ('tournamentStageId' in result.data) {
					tournamentStageId.set(result.data.tournamentStageId ?? null);
				}

				isHydrating = false;
			}
		} catch (error) {
			console.error('[draft-board] Failed to load roster', error);
		} finally {
			isHydrating = false;
			hasLoaded = true;
		}
	};

	const assignToSlot = (teamIndex: number, role: Role, player: Player | null) => {
		if (!canEditPersistedDraft()) return;

		teams.update((current) =>
			current.map((team, index) => {
				// Ensure slot shape always comes from createEmptyTeam (handles "N/A" keys)
				let slots = team.slots;

				// de-dup player across all teams/roles
				let changed = false;
				if (player) {
					for (const slotRole of Object.keys(slots) as Role[]) {
						if (
							slots[slotRole]?.riotId &&
							lobbyIdentityKey(slots[slotRole]!.riotId) === lobbyIdentityKey(player.riotId) &&
							(index !== teamIndex || slotRole !== role)
						) {
							slots = { ...slots, [slotRole]: null };
							changed = true;
						}
					}
				}

				if (index === teamIndex) {
					if (player) {
						if (
							!slots[role]?.riotId ||
							lobbyIdentityKey(slots[role]!.riotId) !== lobbyIdentityKey(player.riotId)
						) {
							slots = { ...slots, [role]: player };
							changed = true;
						}
					} else if (slots[role]) {
						slots = { ...slots, [role]: null };
						changed = true;
					}
				}

				return changed ? { ...team, slots } : team;
			})
		);
	};

	const resetTeams = () => {
		if (!canEditLobbyDraft()) return;
		teams.set(get(draftMode) === 'inhouse' ? inhouseTeams() : buildInitialTeams(options));
		balanceSummary.set(null);
	};

	const nextAvailableTeamNumber = (arr: Team[]) => {
		const taken = new Set<number>();

		for (const team of arr) {
			const match = /^Team\s+(\d+)$/i.exec(team.name ?? '');
			if (!match) continue;
			const number = Number(match[1]);
			if (Number.isFinite(number) && number > 0) taken.add(number);
		}

		let next = 1;
		while (taken.has(next)) next += 1;
		return next;
	};

	// ---- new team management -------------------------------------------------
	const addTeam = (name?: string) => {
		if (!canEditPersistedDraft()) return;
		teams.update((arr) => {
			const nextNumber = nextAvailableTeamNumber(arr);
			const nextName = name ?? `Team ${nextNumber}`;
			const nextId = `team-${nextNumber}-${Date.now()}`;
			const t = createEmptyTeam(nextName, nextId); // guarantees all Role keys present (incl. "N/A")
			return [...arr, t];
		});
	};

	const removeTeam = (index: number) => {
		if (!canEditPersistedDraft()) return;
		teams.update((arr) => {
			if (arr.length <= 1) return arr;
			return arr.filter((_, i) => i !== index);
		});
	};

	const renameTeam = (index: number, nextName: string) => {
		if (!canEditPersistedDraft()) return;
		teams.update((arr) => {
			const copy = arr.slice();
			if (copy[index]) copy[index] = { ...copy[index], name: nextName || copy[index].name };
			return copy;
		});
	};
	// -------------------------------------------------------------------------

	let initialized = false;

	const start = () => {
		if (initialized) return () => {};
		initialized = true;
		void loadDraftBoard();

		return () => {
			if (persistTimer) {
				clearTimeout(persistTimer);
				persistTimer = null;
			}
			initialized = false;
		};
	};

	const setSearchTerm = (value: string) => {
		settings.update((current) => ({ ...current, searchTerm: value }));
	};

	const setRoleFilter = (value: Role | 'All') => {
		if (!validRoles.includes(value)) return;
		settings.update((current) => ({ ...current, roleFilter: value }));
	};

	const setTypeFilter = (value: PlayerType | 'All') => {
		if (!validTypes.includes(value)) return;
		settings.update((current) => ({ ...current, typeFilter: value }));
	};

	const setRankFilter = (value: RankFilter) => {
		if (!validRanks.includes(value)) return;
		settings.update((current) => ({ ...current, rankFilter: value }));
	};

	const setDraftMode = (value: DraftMode) => {
		const nextMode = sanitizeDraftMode(value);
		const currentMode = get(draftMode);
		if (nextMode === currentMode) return;

		const currentTeams = get(teams);

		if (currentMode === 'tournament') {
			tournamentTeamsCache = currentTeams;
		} else {
			inhouseTeamsCache = currentTeams.length ? currentTeams : inhouseTeams();
		}

		draftMode.set(nextMode);
		if (nextMode === 'inhouse') {
			teams.set(inhouseTeamsCache.length ? inhouseTeamsCache : inhouseTeams());
		} else {
			teams.set(tournamentTeamsCache.length ? tournamentTeamsCache : buildInitialTeams(options));
		}
		balanceSummary.set(null);
	};

	const importLobbyText = (text: string) => {
		if (!canEditLobbyDraft()) return;
		lobby.update((current) => {
			const parsed = parseInhouseLobbyText(text, players, current.rankPoints).slice(
				0,
				current.participantCount
			);
			const existingByKey = new Map(
				current.players.map((player) => [lobbyIdentityKey(player.riotId), player] as const)
			);

			const nextPlayers = parsed.map((player) => {
				const existing =
					existingByKey.get(lobbyIdentityKey(player.riotId)) ??
					(player.matchedRiotId
						? existingByKey.get(lobbyIdentityKey(player.matchedRiotId))
						: undefined);
				if (!existing) return player;
				return {
					...player,
					primaryRole: existing.primaryRole,
					secondaryRole: existing.secondaryRole,
					roles: lobbyPlayerRoles(existing),
					rankBucket: existing.rankBucket,
					draftPoints: existing.draftPoints,
					wantsCaptain: existing.wantsCaptain
				};
			});

			return {
				...current,
				players: fillLobbyPlayers(nextPlayers, current.participantCount, current.rankPoints)
			};
		});
		balanceSummary.set(null);
	};

	const updateLobbyPlayer = (
		lobbyId: string,
		update: (player: DraftLobbyPlayer, state: DraftLobbyState) => DraftLobbyPlayer
	) => {
		if (!canEditLobbyDraft()) return;
		lobby.update((current) => ({
			...current,
			players: current.players.map((player) =>
				player.lobbyId === lobbyId ? update(player, current) : player
			)
		}));
		balanceSummary.set(null);
	};

	const setLobbyPlayerPrimaryRole = (lobbyId: string, role: Role) => {
		if (!validRoles.includes(role)) return;
		updateLobbyPlayer(lobbyId, (player) => withLobbyRoles(player, role === 'N/A' ? [] : [role]));
	};

	const setLobbyPlayerSecondaryRole = (lobbyId: string, role: Role) => {
		if (!validRoles.includes(role)) return;
		updateLobbyPlayer(lobbyId, (player) => {
			const roles = lobbyPlayerRoles(player);
			const primary = roles[0] ?? (player.primaryRole !== 'N/A' ? player.primaryRole : null);
			return withLobbyRoles(
				player,
				normalizeLobbyRoles(role === 'N/A' ? [primary] : [primary, role])
			);
		});
	};

	const toggleLobbyPlayerRole = (lobbyId: string, role: Role) => {
		if (!coreRoles.includes(role)) return;
		updateLobbyPlayer(lobbyId, (player) => {
			const roles = lobbyPlayerRoles(player);
			const next = roles.includes(role)
				? roles.filter((selectedRole) => selectedRole !== role)
				: [...roles, role];
			return withLobbyRoles(player, next);
		});
	};

	const setLobbyPlayerRank = (lobbyId: string, rankBucket: InhouseRankBucket) => {
		if (!rankBucketValues.includes(rankBucket)) return;
		updateLobbyPlayer(lobbyId, (player, current) => ({
			...player,
			rankBucket,
			peakRank: rankBucket,
			lastRank: rankBucket,
			draftPoints: current.rankPoints[rankBucket] ?? player.draftPoints
		}));
	};

	const setLobbyPlayerNameAt = (index: number, name: string) => {
		if (!canEditLobbyDraft()) return;
		const participantCount = get(lobby).participantCount;
		if (!Number.isInteger(index) || index < 0 || index >= participantCount) return;
		lobby.update((current) => {
			const players = current.players.slice(0, current.participantCount);
			const existing = players[index];
			const nextPlayer = createManualLobbyPlayer(name, current.rankPoints);

			if (!nextPlayer) {
				players[index] = createPlaceholderLobbyPlayer(index, current.rankPoints);
				return {
					...current,
					players: fillLobbyPlayers(players, current.participantCount, current.rankPoints)
				};
			}

			if (existing) {
				const roles = lobbyPlayerRoles(existing);
				nextPlayer.primaryRole = roles[0] ?? 'N/A';
				nextPlayer.secondaryRole = roles[1] ?? 'N/A';
				nextPlayer.roles = roles;
				nextPlayer.rankBucket = existing.rankBucket;
				nextPlayer.peakRank = existing.rankBucket;
				nextPlayer.lastRank = existing.rankBucket;
				nextPlayer.draftPoints = existing.draftPoints;
				nextPlayer.wantsCaptain = existing.wantsCaptain;
			}

			players[index] = nextPlayer;
			return {
				...current,
				players: fillLobbyPlayers(players, current.participantCount, current.rankPoints)
			};
		});
		balanceSummary.set(null);
	};

	const setLobbyParticipantCount = (count: InhouseParticipantCount) => {
		if (!canEditLobbyDraft()) return;
		const participantCount = sanitizeInhouseParticipantCount(count);
		lobby.update((current) => ({
			...current,
			participantCount,
			players: fillLobbyPlayers(current.players, participantCount, current.rankPoints)
		}));
		teams.set(inhouseTeams());
		balanceSummary.set(null);
	};

	const setLobbyPlayerPoints = (lobbyId: string, points: number) => {
		updateLobbyPlayer(lobbyId, (player) => ({
			...player,
			draftPoints: Number.isFinite(points) ? Math.min(99, Math.max(0, Math.round(points))) : 0
		}));
	};

	const removeLobbyPlayer = (lobbyId: string) => {
		if (!canEditLobbyDraft()) return;
		lobby.update((current) => ({
			...current,
			players: current.players.map((player, index) =>
				player.lobbyId === lobbyId
					? createPlaceholderLobbyPlayer(index, current.rankPoints)
					: player
			)
		}));
		balanceSummary.set(null);
	};

	const clearLobbyPlayers = () => {
		if (!canEditLobbyDraft()) return;
		lobby.update((current) => ({
			...current,
			players: fillLobbyPlayers([], current.participantCount, current.rankPoints)
		}));
		teams.set(inhouseTeams());
		balanceSummary.set(null);
	};

	const resetLobbyPlayerRoles = () => {
		if (!canEditLobbyDraft()) return;
		lobby.update((current) => ({
			...current,
			players: current.players.map((player) => {
				const knownPlayer =
					player.matchedRiotId != null
						? playerByRiotId.get(lobbyIdentityKey(player.matchedRiotId))
						: playerByRiotId.get(lobbyIdentityKey(player.riotId));

				const roles = knownPlayer ? lobbyPlayerRoles(knownPlayer) : [];
				return withLobbyRoles(player, roles);
			})
		}));
		balanceSummary.set(null);
	};

	const resetLobbyPlayerLevels = () => {
		if (!canEditLobbyDraft()) return;
		lobby.update((current) => {
			const rankPoints = { ...defaultRankPoints };

			return {
				...current,
				rankPoints,
				players: current.players.map((player) => {
					const knownPlayer =
						player.matchedRiotId != null
							? playerByRiotId.get(lobbyIdentityKey(player.matchedRiotId))
							: playerByRiotId.get(lobbyIdentityKey(player.riotId));
					const rankBucket = knownPlayer ? rankBucketForPlayer(knownPlayer) : 'Silver';

					return {
						...player,
						peakRank: rankBucket,
						lastRank: rankBucket,
						rankBucket,
						draftPoints: rankPoints[rankBucket] ?? 0
					};
				})
			};
		});
		balanceSummary.set(null);
	};

	const setRankPoint = (rankBucket: InhouseRankBucket, points: number) => {
		if (!rankBucketValues.includes(rankBucket)) return;
		if (!Number.isFinite(points)) return;
		const nextPoints = Math.min(99, Math.max(0, Math.round(points)));
		lobby.update((current) => ({
			...current,
			rankPoints: {
				...current.rankPoints,
				[rankBucket]: nextPoints
			},
			players: current.players.map((player) =>
				player.rankBucket === rankBucket ? { ...player, draftPoints: nextPoints } : player
			)
		}));
		balanceSummary.set(null);
	};

	const setOpggRegion = (value: string) => {
		if (!canEditLobbyDraft()) return;
		lobby.update((current) => ({ ...current, opggRegion: value.trim() || 'na' }));
	};

	const getState = (self: ShareController) => ({
		collectionId,
		teams: get(self.teams),
		settings: get(self.settings),
		draftMode: get(self.draftMode),
		lobby: get(self.lobby),
		balanceSummary: get(self.balanceSummary),
		mode: get(self.mode),
		tournamentId: get(self.tournamentId),
		tournamentStageId: get(self.tournamentStageId),
		exportJson: get(self.exportJson)
	});

	const setTournament = (value: string | null) => {
		tournamentId.set(value?.trim().length ? value : null);
	};

	const setTournamentStage = (value: string | null) => {
		tournamentStageId.set(value?.trim().length ? value : null);
	};

	const applyDraftSnapshot = (snapshot: DraftSnapshot) => {
		if (!snapshot || typeof snapshot !== 'object') return;
		isHydrating = true;
		try {
			if (Array.isArray(snapshot.teams)) {
				const hydratedTeams = hydrateIncomingTeams(snapshot.teams);
				tournamentTeamsCache = hydratedTeams;
				if (get(draftMode) === 'tournament') {
					teams.set(hydratedTeams);
				}
			}

			if (snapshot.settings) {
				settings.set(sanitizeSettings(snapshot.settings));
			}

			if ('tournamentId' in snapshot) {
				tournamentId.set(snapshot.tournamentId ?? null);
			}

			if ('tournamentStageId' in snapshot) {
				tournamentStageId.set(snapshot.tournamentStageId ?? null);
			}
		} finally {
			isHydrating = false;
		}
	};

	const broadcastDraftBoard = async () => {
		if (get(draftMode) === 'inhouse') return;
		await persistDraftBoard(true);
	};

	const api = {
		teams,
		settings,
		draftMode,
		lobby,
		balanceSummary,
		mode,
		tournamentId,
		tournamentStageId,
		exportJson,
		playerPool: players,
		filteredPlayers,
		assignedIds,
		start,
		resetTeams,
		assignToSlot,
		autoBalance: () => {
			if (get(draftMode) === 'inhouse') {
				const currentLobby = get(lobby);
				const result = balanceInhouseTeams(currentLobby.players, {
					participantCount: currentLobby.participantCount
				});
				balanceSummary.set(result);
				if (result.ok) {
					teams.set(result.teams);
				}
				return;
			}

			if (!canEditPersistedDraft()) return;

			teams.update((current) => {
				if (!current.length) return current;

				const uniquePlayers = new Map<string, Player>();
				for (const player of players) {
					const riotId = player.riotId?.toLowerCase();
					if (!riotId) continue;
					uniquePlayers.set(riotId, player);
				}

				const poolByRole: Record<Role, Player[]> = Object.fromEntries(
					coreRoles.map((role) => [role, [] as Player[]])
				) as Record<Role, Player[]>;

				for (const candidate of uniquePlayers.values()) {
					const primary = candidate.primaryRole as Role;
					if (!coreRoles.includes(primary)) continue;
					poolByRole[primary].push(candidate);
				}

				const balanced = current.map((team, index) => {
					const base = createEmptyTeam(
						team.name ?? `Team ${index + 1}`,
						team.id ?? `team-${index + 1}`
					);
					return {
						...team,
						slots: base.slots
					};
				});

				const order = serpentineOrder(balanced.length);
				const used = new Set<string>();

				for (const role of coreRoles) {
					const pool = poolByRole[role];
					if (!pool?.length) continue;

					const scored = pool
						.map((player) => ({
							player,
							score: rankScore(player) + Math.random() * 0.3
						}))
						.sort((a, b) => b.score - a.score)
						.map((entry) => entry.player);

					let assignIndex = 0;
					for (const player of scored) {
						if (assignIndex >= balanced.length) break;
						const riotId = player.riotId?.toLowerCase();
						if (!riotId || used.has(riotId)) continue;
						const teamIndex = order[assignIndex] ?? assignIndex;
						if (!balanced[teamIndex]) continue;
						balanced[teamIndex].slots[role] = player;
						used.add(riotId);
						assignIndex += 1;
					}
				}

				return balanced;
			});
			balanceSummary.set(null);
		},
		setSearchTerm,
		setRoleFilter,
		setTypeFilter,
		setTournament,
		setTournamentStage,

		// new
		setDraftMode,
		importLobbyText,
		setLobbyPlayerPrimaryRole,
		setLobbyPlayerSecondaryRole,
		toggleLobbyPlayerRole,
		setLobbyPlayerRank,
		setLobbyPlayerNameAt,
		setLobbyParticipantCount,
		setLobbyPlayerPoints,
		removeLobbyPlayer,
		clearLobbyPlayers,
		resetLobbyPlayerRoles,
		resetLobbyPlayerLevels,
		setRankPoint,
		setOpggRegion,
		setRankFilter,
		addTeam,
		removeTeam,
		renameTeam,
		applyDraftSnapshot,
		broadcastDraftBoard,
		serializeDraftBoardForPersistence,

		getState: () => getState(api)
	};

	teams.subscribe(() => {
		if (isHydrating) return;
		if (get(draftMode) === 'inhouse') return;
		schedulePersist();
	});

	settings.subscribe(() => {
		if (isHydrating) return;
		if (get(draftMode) === 'inhouse') return;
		schedulePersist();
	});

	tournamentId.subscribe(() => {
		if (isHydrating) return;
		schedulePersist();
	});

	tournamentStageId.subscribe(() => {
		if (isHydrating) return;
		schedulePersist();
	});

	return api;
};

export type { ShareController };
