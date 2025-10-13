import { derived, get, writable } from 'svelte/store';
import { players } from '$lib/data/players';
import type { Player, PlayerType, Role } from '$lib/types/player';
import { coreRoles, initialTeams, type Team } from '$lib/utils/teams';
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
	type ShareState
} from '$lib/stores/share-utils';

type Mode = 'admin' | 'viewer';

type ShareControllerOptions = {
	initialTeams?: Team[];
};

type ShareController = ReturnType<typeof createShareController>;

const normalizeTeams = (input: Team[]): Team[] =>
	input.map((team, index) => ({
		...team,
		id: team.id ?? `team-${index + 1}`,
		name: team.name ?? `Team ${index + 1}`,
		slots: {
			Top: team.slots?.Top ?? null,
			Jungle: team.slots?.Jungle ?? null,
			Middle: team.slots?.Middle ?? null,
			Bot: team.slots?.Bot ?? null,
			Support: team.slots?.Support ?? null,
			'N/A': team.slots?.['N/A'] ?? null
		}
	}));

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
		const state: ShareState = {
			version: 1,
			teams: get(teams),
			settings: get(settings)
		};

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
		teams.set(initialTeams());
		syncUrls();
	};

	const initialize = async () => {
		const tokenFromUrl = consumeAdminTokenFromUrl();
		const extracted = extractShareState();

		if (Array.isArray(extracted.state?.teams)) {
			teams.set(normalizeTeams(extracted.state.teams));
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
