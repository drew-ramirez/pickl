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

export type DraftSettings = {
	searchTerm: string;
	roleFilter: Role | 'All';
	typeFilter: PlayerType | 'All';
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

const defaultSettings: DraftSettings = {
	searchTerm: '',
	roleFilter: 'All',
	typeFilter: 'All'
};

const sanitizeSettings = (settings?: DraftSettings): DraftSettings => ({
	searchTerm:
		typeof settings?.searchTerm === 'string' ? settings.searchTerm : defaultSettings.searchTerm,
	roleFilter: validRoles.includes(settings?.roleFilter as Role | 'All')
		? (settings?.roleFilter as Role | 'All')
		: defaultSettings.roleFilter,
	typeFilter: validTypes.includes(settings?.typeFilter as PlayerType | 'All')
		? (settings?.typeFilter as PlayerType | 'All')
		: defaultSettings.typeFilter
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
		$teams.map((team, index) => {
			const fallbackId = `team-${index + 1}`;
			const fallbackName = `Team ${index + 1}`;
			const slots = Object.fromEntries(
				Object.keys(team.slots).map((role) => [role, team.slots[role as Role]?.riotId ?? null])
			);

			return {
				id: team.id || fallbackId,
				name: team.name || fallbackName,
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
				const slots = { ...team.slots };
				let changed = false;

				if (player) {
					for (const slotRole of Object.keys(slots) as Role[]) {
						if (
							slots[slotRole]?.riotId === player.riotId &&
							(index !== teamIndex || slotRole !== role)
						) {
							slots[slotRole] = null;
							changed = true;
						}
					}
				}

				if (index === teamIndex) {
					if (player) {
						if (slots[role]?.riotId !== player.riotId) {
							slots[role] = player;
							changed = true;
						}
					} else if (slots[role]) {
						slots[role] = null;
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
		setSearchTerm,
		setRoleFilter,
		setTypeFilter,
		setTournament,
		setTournamentStage,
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
