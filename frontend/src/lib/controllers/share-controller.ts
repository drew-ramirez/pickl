import { derived, get, writable } from 'svelte/store';
import { players } from '$lib/data/players';
import type { Player, PlayerType, Role } from '$lib/types/player';
import { coreRoles, createEmptyTeam, initialTeams, type Team } from '$lib/utils/teams';
import {
	ADMIN_VISIBILITY_PARAM,
	ADMIN_VISIBILITY_VALUE,
	SHARE_PARAM,
	buildAdminLink,
	buildViewerLink,
	consumeAdminTokenFromUrl,
	encodeState,
	extractShareState,
	getStoredAdminToken,
	hashAdminToken,
	hasAdminSession,
	makeAdminToken,
	persistAdminToken,
	type ShareSettings,
	type ShareState,
	type ShareTeamSnapshot
} from '$lib/stores/share-utils';

type Mode = 'admin' | 'viewer';

type ShareControllerOptions = {
	initialTeams?: Team[];
	collectionId?: string;
};

type ShareController = ReturnType<typeof createShareController>;

const validRoles: Array<Role | 'All'> = ['All', ...coreRoles];
const validTypes: Array<PlayerType | 'All'> = ['All', 'Primary Player', 'Substitute Player'];

const sanitizeSettings = (settings?: ShareSettings): ShareSettings => ({
	searchTerm: typeof settings?.searchTerm === 'string' ? settings.searchTerm : '',
	roleFilter: validRoles.includes(settings?.roleFilter as Role | 'All')
		? (settings?.roleFilter as Role | 'All')
		: 'All',
	typeFilter: validTypes.includes(settings?.typeFilter as PlayerType | 'All')
		? (settings?.typeFilter as PlayerType | 'All')
		: 'All'
});

export const createShareController = (options?: ShareControllerOptions) => {
	const collectionId = options?.collectionId ?? 'default';
	const playerByRiotId = new Map(
		players.map((player) => [player.riotId.toLowerCase(), player] as const)
	);

	const resolvePlayer = (value: unknown): Player | null => {
		if (!value) return null;

		if (typeof value === 'string') {
			return playerByRiotId.get(value.toLowerCase()) ?? null;
		}

		if (typeof value === 'object' && value !== null && 'riotId' in (value as Player)) {
			const candidate = value as Player;
			return playerByRiotId.get(candidate.riotId.toLowerCase()) ?? candidate;
		}

		return null;
	};

	const hydrateTeams = (snapshots?: ShareTeamSnapshot[]): Team[] => {
		const source = Array.isArray(snapshots) && snapshots.length > 0 ? snapshots : undefined;
		const baseTeams = source ?? options?.initialTeams ?? initialTeams();

		return (source ?? baseTeams).map((snapshot, index) => {
			const id =
				typeof snapshot?.id === 'string' && snapshot.id.trim().length > 0
					? snapshot.id
					: `team-${index + 1}`;
			const name =
				typeof snapshot?.name === 'string' && snapshot.name.trim().length > 0
					? snapshot.name
					: `Team ${index + 1}`;

			const team = createEmptyTeam(name, id);
			const slotsSource = (snapshot?.slots ?? {}) as Record<string, unknown>;

			for (const role of coreRoles) {
				team.slots[role] = resolvePlayer(slotsSource[role]) ?? null;
			}

			return team;
		});
	};

	const serializeTeams = ($teams: Team[]): ShareTeamSnapshot[] =>
		$teams.map((team, index) => {
			const defaultId = `team-${index + 1}`;
			const defaultName = `Team ${index + 1}`;
			const snapshot: ShareTeamSnapshot = {};

			if (team.id && team.id !== defaultId) snapshot.id = team.id;
			if (team.name && team.name !== defaultName) snapshot.name = team.name;

			const slots: Array<[Role, string]> = [];

			for (const role of coreRoles) {
				const slotPlayer = team.slots[role];
				if (slotPlayer?.riotId) {
					slots.push([role, slotPlayer.riotId]);
				}
			}

			if (slots.length > 0) {
				snapshot.slots = Object.fromEntries(slots) as ShareTeamSnapshot['slots'];
			}

			return snapshot;
		});

	const teams = writable<Team[]>(options?.initialTeams ?? initialTeams());
	const settings = writable<ShareSettings>({
		searchTerm: '',
		roleFilter: 'All',
		typeFilter: 'All'
	});
	const mode = writable<Mode>('admin');
	const adminToken = writable<string | null>(null);
	const adminTokenHash = writable<string | null>(null);
	const sharePayload = writable('');
	const viewerUrl = writable('');
	const adminUrl = writable<string | null>(null);
	const isReady = writable(false);

	const assignedIds = derived(
		teams,
		($teams) =>
			new Set(
				$teams.flatMap((team) =>
					coreRoles
						.map((role) => team.slots[role]?.riotId)
						.filter((id): id is string => Boolean(id))
				)
			)
	);

	const filteredPlayers = derived([assignedIds, settings], ([$assignedIds, $settings]) =>
		players
			.filter((p) => !$assignedIds.has(p.riotId))
			.filter((p) =>
				[p.twitchUsername, p.riotId]
					.join(' ')
					.toLowerCase()
					.includes($settings.searchTerm.toLowerCase())
			)
			.filter((p) =>
				$settings.roleFilter === 'All' ? true : p.primaryRole === $settings.roleFilter
			)
			.filter((p) =>
				$settings.typeFilter === 'All' ? true : p.playerType === $settings.typeFilter
			)
	);

	const exportJson = derived(teams, ($teams) =>
		JSON.stringify(
			$teams.map((team) => ({
				name: team.name,
				roster: coreRoles.map((role) => ({
					role,
					player: team.slots[role]?.twitchUsername ?? null,
					riotId: team.slots[role]?.riotId ?? null
				}))
			})),
			null,
			2
		)
	);

	const buildShareState = (): ShareState => {
		const snapshotTeams = serializeTeams(get(teams));
		const currentSettings = get(settings);

		const state: ShareState = {
			version: 1,
			teams: snapshotTeams
		};

		const hasCustomSettings =
			currentSettings.searchTerm.trim().length > 0 ||
			currentSettings.roleFilter !== 'All' ||
			currentSettings.typeFilter !== 'All';

		if (hasCustomSettings) {
			state.settings = currentSettings;
		}

		const hash = get(adminTokenHash);
		if (hash) state.adminTokenHash = hash;

		return state;
	};

	const syncUrls = () => {
		if (typeof window === 'undefined') return;
		if (!get(isReady)) return;

		const state = buildShareState();
		const payload = encodeState(state);
		sharePayload.set(payload);

		const baseUrl = `${window.location.origin}${window.location.pathname}`;
		viewerUrl.set(buildViewerLink(state, { baseUrl }));

		const token = get(adminToken);
		adminUrl.set(token ? buildAdminLink(state, token, { baseUrl }) : null);

		const url = new URL(window.location.href);

		if (payload) {
			url.searchParams.set(SHARE_PARAM, payload);
		} else {
			url.searchParams.delete(SHARE_PARAM);
		}

		if (get(mode) === 'admin') {
			url.searchParams.set(ADMIN_VISIBILITY_PARAM, ADMIN_VISIBILITY_VALUE);
		} else if (url.searchParams.get(ADMIN_VISIBILITY_PARAM) === ADMIN_VISIBILITY_VALUE) {
			url.searchParams.delete(ADMIN_VISIBILITY_PARAM);
		}

		const next = `${url.pathname}${url.search}${url.hash}`;
		const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
		if (next !== current) {
			window.history.replaceState(window.history.state, '', next);
		}
	};

	const assignToSlot = (teamIndex: number, role: Role, player: Player | null) => {
		if (get(mode) !== 'admin') return;

		teams.update((current) =>
			current.map((team, index) => {
				let changed = false;
				const slots = { ...team.slots };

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

				return changed ? { ...team, slots } : team;
			})
		);

		syncUrls();
	};

	const resetTeams = () => {
		if (get(mode) !== 'admin') return;
		teams.set(options?.initialTeams ?? initialTeams());
		syncUrls();
	};

	const initialize = async () => {
		const tokenFromUrl = consumeAdminTokenFromUrl();
		const extracted = extractShareState();

		if (Array.isArray(extracted.state?.teams)) {
			teams.set(hydrateTeams(extracted.state.teams));
		}

		if (extracted.state?.settings) {
			settings.set(sanitizeSettings(extracted.state.settings));
		}

		if (extracted.state?.adminTokenHash) {
			adminTokenHash.set(extracted.state.adminTokenHash);
			const hasSession = await hasAdminSession(extracted.state.adminTokenHash);
			mode.set(hasSession ? 'admin' : 'viewer');
			adminToken.set(hasSession ? getStoredAdminToken() : null);
		} else {
			mode.set('admin');
		}

		if (get(mode) === 'admin') {
			const existingToken = getStoredAdminToken() ?? tokenFromUrl ?? makeAdminToken();
			if (existingToken) {
				adminToken.set(existingToken);
				persistAdminToken(existingToken);
				adminTokenHash.set(await hashAdminToken(existingToken));
			}
		}

		isReady.set(true);
		syncUrls();
	};

	let initialized = false;

	const start = () => {
		if (initialized) return () => {};
		initialized = true;
		void initialize();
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
		viewerUrl: get(self.viewerUrl),
		adminUrl: get(self.adminUrl),
		shareCode: get(self.sharePayload),
		exportJson: get(self.exportJson)
	});

	const api = {
		teams,
		settings,
		mode,
		sharePayload,
		viewerUrl,
		adminUrl,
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

	teams.subscribe(syncUrls);
	settings.subscribe(syncUrls);

	return api;
};

export type { ShareController };
