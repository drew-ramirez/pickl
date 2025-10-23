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

type DraftSettings = {
	searchTerm: string;
	roleFilter: Role | 'All';
	typeFilter: PlayerType | 'All';
};

type ShareControllerOptions = {
	initialTeams?: Team[];
	collectionId?: string;
};

type ShareController = ReturnType<typeof createShareController>;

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
	const teams = writable<Team[]>(buildInitialTeams(options));
	const settings = writable<DraftSettings>(sanitizeSettings());
	const mode = writable<Mode>('admin');

	const assignedIds = derived(teams, ($teams) => {
		const ids = new Set<string>();

		for (const team of $teams) {
			for (const role of coreRoles) {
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

	const assignToSlot = (teamIndex: number, role: Role, player: Player | null) => {
		if (get(mode) !== 'admin') return;

		teams.update((current) =>
			current.map((team, index) => {
				const slots = { ...team.slots };
				let changed = false;

				if (player) {
					for (const slotRole of coreRoles) {
						if (slots[slotRole]?.riotId === player.riotId) {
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

				if (!changed) return team;
				return { ...team, slots };
			})
		);
	};

	const resetTeams = () => {
		if (get(mode) !== 'admin') return;
		teams.set(buildInitialTeams(options));
	};

	let initialized = false;

	const start = () => {
		if (initialized) return () => {};
		initialized = true;
		return () => {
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
		exportJson: get(self.exportJson)
	});

	const api = {
		teams,
		settings,
		mode,
		exportJson,
		filteredPlayers,
		assignedIds,
		start,
		resetTeams,
		assignToSlot,
		setSearchTerm,
		setRoleFilter,
		setTypeFilter,
		getState: () => getState(api)
	};

	return api;
};

export type { ShareController, DraftSettings };
