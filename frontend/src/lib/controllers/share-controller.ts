// $lib/controllers/share-controller.ts
import { derived, get, writable } from 'svelte/store';
import { players } from '$lib/data/players';
import type { Player, PlayerType, Role } from '$lib/types/player';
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
};

type ShareController = ReturnType<typeof createShareController>;

type PersistedTeam = {
	id: string;
	name: string;
	slots: Record<string, string | null>;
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

// ---- rank helpers -----------------------------------------------------------
const normalizeRank = (p: Player): RankFilter => {
	// Try common fields you might have on Player
	const raw = ((p as any).rank ??
		(p as any).tier ??
		(p as any).elo ??
		(p as any).highestRank ??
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

export const createShareController = (options?: ShareControllerOptions) => {
	const collectionId = options?.collectionId ?? 'default';
	const playerByRiotId = new Map(
		players.map((player) => [player.riotId.toLowerCase(), player] as const)
	);

	const teams = writable<Team[]>(buildInitialTeams(options));
	const settings = writable<DraftSettings>(sanitizeSettings());
	const canAdmin = options?.isAdmin ?? true;
	const mode = writable<Mode>(canAdmin ? 'admin' : 'viewer');
	const tournamentId = writable<string | null>(options?.tournamentId ?? null);
	const tournamentStageId = writable<string | null>(options?.tournamentStageId ?? null);

	let isHydrating = false;
	let hasLoaded = false;
	let persistTimer: ReturnType<typeof setTimeout> | null = null;

	const assignedIds = derived(teams, ($teams) => {
		const ids = new Set<string>();

		for (const team of $teams) {
			for (const role of Object.keys(team.slots) as Role[]) {
				const player = team.slots[role];
				if (player?.riotId) ids.add(player.riotId);
			}
		}

		return ids;
	});

	const filteredPlayers = derived([assignedIds, settings], ([$assignedIds, $settings]) =>
		players
			.filter((player) => !$assignedIds.has(player.riotId))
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

	const resolvePlayer = (riotId: string | null | undefined): Player | null => {
		if (!riotId) return null;
		return playerByRiotId.get(riotId.toLowerCase()) ?? null;
	};

	const hydratePersistedTeams = (payload: PersistedTeam[]): Team[] => {
		if (!payload.length) return buildInitialTeams(options);

		return payload.map((team, index) => {
			const fallbackId = `team-${index + 1}`;
			const fallbackName = `Team ${index + 1}`;
			const base = createEmptyTeam(team.name ?? fallbackName, team.id ?? fallbackId);

			for (const [role, riotId] of Object.entries(team.slots ?? {})) {
				if (role in base.slots) {
					base.slots[role as Role] = resolvePlayer(riotId);
				}
			}

			return base;
		});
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

	const schedulePersist = () => {
		if (isHydrating || !hasLoaded) return;

		if (persistTimer) clearTimeout(persistTimer);
		persistTimer = setTimeout(() => {
			void persistDraftBoard();
		}, 400);
	};

	const persistDraftBoard = async () => {
		if (typeof fetch === 'undefined') return;
		if (get(mode) !== 'admin') return;

		const payload = {
			teams: serializeTeamsForPersistence(get(teams)),
			settings: sanitizeSettings(get(settings)),
			tournamentId: get(tournamentId),
			tournamentStageId: get(tournamentStageId)
		};

		try {
			await fetch(`/api/collections/${collectionId}/draft`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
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
					teams.set(hydratePersistedTeams(result.data.teams));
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
		if (!canAdmin || get(mode) !== 'admin') return;

		teams.update((current) =>
			current.map((team, index) => {
				// Ensure slot shape always comes from createEmptyTeam (handles "N/A" keys)
				let slots = team.slots;

				// de-dup player across all teams/roles
				let changed = false;
				if (player) {
					for (const slotRole of Object.keys(slots) as Role[]) {
						if (
							slots[slotRole]?.riotId === player.riotId &&
							(index !== teamIndex || slotRole !== role)
						) {
							slots = { ...slots, [slotRole]: null };
							changed = true;
						}
					}
				}

				if (index === teamIndex) {
					if (player) {
						if (slots[role]?.riotId !== player.riotId) {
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
		if (!canAdmin || get(mode) !== 'admin') return;
		teams.set(buildInitialTeams(options));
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
		if (!canAdmin || get(mode) !== 'admin') return;
		teams.update((arr) => {
			const nextNumber = nextAvailableTeamNumber(arr);
			const nextName = name ?? `Team ${nextNumber}`;
			const nextId = `team-${nextNumber}-${Date.now()}`;
			const t = createEmptyTeam(nextName, nextId); // guarantees all Role keys present (incl. "N/A")
			return [...arr, t];
		});
	};

	const removeTeam = (index: number) => {
		if (!canAdmin || get(mode) !== 'admin') return;
		teams.update((arr) => {
			if (arr.length <= 1) return arr;
			return arr.filter((_, i) => i !== index);
		});
	};

	const renameTeam = (index: number, nextName: string) => {
		if (!canAdmin || get(mode) !== 'admin') return;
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

	const getState = (self: ShareController) => ({
		collectionId,
		teams: get(self.teams),
		settings: get(self.settings),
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

	const api = {
		teams,
		settings,
		mode,
		tournamentId,
		tournamentStageId,
		exportJson,
		filteredPlayers,
		assignedIds,
		start,
		resetTeams,
		assignToSlot,
		autoBalance: () => {
			if (!canAdmin || get(mode) !== 'admin') return;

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
		},
		setSearchTerm,
		setRoleFilter,
		setTypeFilter,
		setTournament,
		setTournamentStage,

		// new
		setRankFilter,
		addTeam,
		removeTeam,
		renameTeam,

		getState: () => getState(api)
	};

	teams.subscribe(() => {
		if (isHydrating) return;
		schedulePersist();
	});

	settings.subscribe(() => {
		if (isHydrating) return;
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
