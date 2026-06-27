<script lang="ts">
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
	import TeamCard from '$lib/components/TeamCard.svelte';
	import DraftModeToggle from '$lib/components/draft/DraftModeToggle.svelte';
	import InhouseDraftBoard from '$lib/components/draft/InhouseDraftBoard.svelte';
	import InhouseMatchModal from '$lib/components/draft/InhouseMatchModal.svelte';
	import PageHeader from '$lib/components/layout/PageHeader.svelte';
	import Panel from '$lib/components/system/Panel.svelte';
	import ModalShell from '$lib/components/system/ModalShell.svelte';
	import { createShareController } from '$lib/controllers/share-controller';
	import type { Role } from '$lib/types/player';
	import { coreRoles, type Team } from '$lib/utils/teams';
	import {
		balanceInhouseTeams,
		lobbyIdentityKey,
		rankBucketOptions,
		type DraftMode,
		type InhouseParticipantCount,
		type RankBucket as InhouseRankBucket
	} from '$lib/utils/inhouse-draft';

	export let data: {
		collection: { collectionId: string; name: string };
		tournaments: Array<{
			tournamentId: string;
			name: string;
			stages: Array<{ stageId: string; name: string; format?: string }>;
			teams?: Array<{
				id: string;
				name: string;
				players: Array<{
					role: string;
					riotId: string | null;
					twitchUsername: string | null;
				}>;
			}>;
		}>;
		viewer?: { isCollectionAdmin?: boolean };
	};

	const collectionId = data.collection.collectionId;
	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	const share = createShareController({
		collectionId,
		isAdmin: isCollectionAdmin
	});

	const {
		teams,
		filteredPlayers,
		settings,
		draftMode,
		lobby,
		balanceSummary,
		mode,

		// team actions
		assignToSlot,
		resetTeams,
		addTeam,
		removeTeam,
		autoBalance,

		// controller filters (rank handled locally below)
		setSearchTerm,
		setRoleFilter,
		setDraftMode,
		importLobbyText,
		setLobbyPlayerPrimaryRole,
		setLobbyPlayerRank,
		setLobbyPlayerNameAt,
		setLobbyParticipantCount,
		removeLobbyPlayer,
		clearLobbyPlayers,
		resetLobbyPlayerRoles,
		resetLobbyPlayerLevels,
		setRankPoint,
		setOpggRegion,
		applyDraftSnapshot,
		broadcastDraftBoard,

		start
	} = share;

	const visibleRankBucketOptions = rankBucketOptions.filter(
		(option) => option.value !== 'Unranked'
	);

	onMount(() => {
		start();
		connectToDraftStream();
		return () => {
			eventSource?.close();
			if (inhouseCopyTimer) clearTimeout(inhouseCopyTimer);
		};
	});

	const stageFormatOptions = [
		{ value: 'single-elim', label: 'Single Elimination' },
		{ value: 'double-elim', label: 'Double Elimination' },
		{ value: 'round-robin', label: 'Round Robin' },
		{ value: 'swiss', label: 'Swiss' }
	] as const;

	let showSaveDraftModal = false;
	let tournamentName = '';
	let stageName = 'Main Stage';
	let stageFormat: (typeof stageFormatOptions)[number]['value'] = stageFormatOptions[0].value;
	let savingTournament = false;
	let saveError: string | null = null;
	let saveSuccess = false;
	let createdTournamentId: string | null = null;
	let lobbyImportText = '';
	let showLobbyImport = false;
	let showInhouseMatchModal = false;
	let inhouseCopyStatus = '';
	let inhouseCopyTimer: ReturnType<typeof setTimeout> | null = null;
	let localDraftModeOverride: DraftMode | null = null;
	let inhouseBalanceVariation = 0;

	type InhouseSwapTarget = {
		teamIndex: number;
		role: Role;
	};

	const sanitizeName = (value: string) =>
		value
			.replace(/[\u200B-\u200D\uFEFF]/g, '')
			.replace(/[^a-zA-Z0-9\s\-'&_]/g, '')
			.replace(/\s+/g, ' ')
			.trim();

	const normalizeStageId = (value: string) =>
		value
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'stage-1';

	$: allTeamsFilled =
		isCollectionAdmin &&
		$draftMode === 'tournament' &&
		$teams.length > 0 &&
		$teams.every((team) => coreRoles.every((role) => Boolean(team.slots[role])));

	$: draftedTeamCount = $teams.length;
	$: canEditDraft = isCollectionAdmin && $mode === 'admin';
	$: activeDraftMode = canEditDraft ? $draftMode : (localDraftModeOverride ?? $draftMode);
	$: if (canEditDraft && localDraftModeOverride) {
		localDraftModeOverride = null;
	}
	$: canManageTournamentTeams = canEditDraft && $draftMode === 'tournament';
	$: lobbyUniqueCount = new Set($lobby.players.map((player) => lobbyIdentityKey(player.riotId)))
		.size;
	$: canAutoBalanceInhouse =
		activeDraftMode === 'inhouse' &&
		$lobby.players.length === $lobby.participantCount &&
		lobbyUniqueCount === $lobby.participantCount &&
		$lobby.players.every(
			(player) => player.rankBucket !== 'Unranked' && Number.isFinite(player.draftPoints)
		);
	$: inhouseTeamsForDisplay = $teams.length >= 2 ? $teams.slice(0, 2) : $teams;
	$: inhouseBalancedReady =
		activeDraftMode === 'inhouse' &&
		inhouseTeamsForDisplay.length === 2 &&
		inhouseTeamsForDisplay.every((team) => assignedCount(team) === $lobby.participantCount / 2);
	$: if (showInhouseMatchModal && !inhouseBalancedReady) {
		showInhouseMatchModal = false;
	}

	function resetModalState() {
		saveError = null;
		saveSuccess = false;
		savingTournament = false;
		createdTournamentId = null;
	}

	function openSaveDraftModal() {
		if (!allTeamsFilled) return;
		resetModalState();
		showSaveDraftModal = true;
		if (!tournamentName) {
			tournamentName = sanitizeName(`${data.collection.name} Draft ${new Date().getFullYear()}`);
		}
	}

	function closeSaveDraftModal() {
		showSaveDraftModal = false;
	}

	function buildTournamentTeamsPayload() {
		const currentTeams = get(teams);
		return currentTeams.map((team) => ({
			id: team.id,
			name: sanitizeName(team.name) || team.name,
			players: coreRoles
				.map((role) => {
					const player = team.slots[role];
					if (!player) return null;
					const riotId = typeof player.riotId === 'string' ? player.riotId.trim() : null;
					const twitchUsername =
						typeof player.twitchUsername === 'string' ? player.twitchUsername.trim() : null;
					return {
						role,
						riotId: riotId && riotId.length ? riotId : null,
						twitchUsername: twitchUsername && twitchUsername.length ? twitchUsername : null
					};
				})
				.filter(
					(
						player
					): player is { role: Role; riotId: string | null; twitchUsername: string | null } =>
						Boolean(player)
				)
		}));
	}

	async function saveDraftAsTournament() {
		if (!allTeamsFilled || savingTournament) return;
		saveError = null;
		saveSuccess = false;
		savingTournament = true;

		const sanitizedTournamentName = sanitizeName(tournamentName) || 'Drafted Tournament';
		const sanitizedStageName = sanitizeName(stageName) || 'Main Stage';
		const stageId = normalizeStageId(sanitizedStageName);

		const payload = {
			name: sanitizedTournamentName,
			stages: [
				{
					name: sanitizedStageName,
					stageId,
					format: stageFormat,
					order: 1
				}
			],
			teams: buildTournamentTeamsPayload()
		};

		try {
			const response = await fetch(`/api/collections/${collectionId}/tournaments`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});

			if (!response.ok) {
				const result = await response.json().catch(() => ({}));
				throw new Error(result?.error ?? 'Failed to save tournament.');
			}

			const result = (await response.json()) as {
				data?: { tournamentId?: string | null; name: string };
			};

			saveSuccess = true;
			createdTournamentId = result?.data?.tournamentId ?? null;
		} catch (error) {
			console.error('[draft-board] Failed to create tournament', error);
			saveError = error instanceof Error ? error.message : 'Failed to save tournament.';
		} finally {
			savingTournament = false;
		}
	}

	// ---------- filter handlers ----------
	const onSearch = (e: Event) => setSearchTerm((e.target as HTMLInputElement).value);
	const onRole = (e: Event) => setRoleFilter((e.target as HTMLSelectElement).value as Role | 'All');
	type RankFilter =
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

	// Local rank selection (kept on the page so it never blanks the list)
	let rankSelected: RankFilter = 'All';

	function canonicalRank(val: string | null | undefined): RankFilter {
		const v = String(val ?? '').toLowerCase();
		if (v.startsWith('chal')) return 'Challenger';
		if (v.startsWith('grand')) return 'Grandmaster';
		if (v.startsWith('mast')) return 'Master';
		if (v.startsWith('diam')) return 'Diamond';
		if (v.startsWith('emer')) return 'Emerald';
		if (v.startsWith('plat')) return 'Platinum';
		if (v.startsWith('gold')) return 'Gold';
		if (v.startsWith('silv')) return 'Silver';
		if (v.startsWith('bron')) return 'Bronze';
		return 'All';
	}

	let displayPlayers: any[] = [];
	$: displayPlayers =
		rankSelected === 'All'
			? $filteredPlayers
			: $filteredPlayers.filter(
					(p: any) => canonicalRank(p?.peakRank ?? p?.lastRank) === rankSelected
				);

	// ---------- Captain helpers ----------
	function isCaptainFlag(v: unknown): boolean {
		if (typeof v === 'boolean') return v;
		if (typeof v === 'string') {
			const s = v.trim().toLowerCase();
			return s === 'yes' || s === 'true' || s === 'y' || s === '1';
		}
		if (typeof v === 'number') return v === 1;
		return false;
	}

	const roleOrder: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];

	function captainOf(team: Team) {
		for (const r of roleOrder) {
			const p = team.slots[r] as any;
			if (p && isCaptainFlag(p.wantsCaptain)) return p;
		}
		return null;
	}

	// ---------- OP.GG & text helpers ----------
	function sanitize(str: string) {
		return String(str ?? '')
			.replace(/[\u200B-\u200D\uFEFF\u2066-\u2069]/g, '')
			.replace(/\s+/g, ' ')
			.trim();
	}
	function splitRiotId(riotId: string): { name: string; tag: string | null } {
		const s = sanitize(riotId);
		const i = s.indexOf('#');
		if (i === -1) return { name: s, tag: null };
		const name = sanitize(s.slice(0, i));
		const tag = sanitize(s.slice(i + 1));
		return { name, tag: tag || null };
	}
	function toOpggUrl(riotId: string, region = 'na') {
		const { name, tag } = splitRiotId(riotId);
		if (!name || !tag) return null; // need both for /name-tag route
		return `https://op.gg/lol/summoners/${region}/${encodeURIComponent(name)}-${encodeURIComponent(tag)}`;
	}

	function rankBadgeClasses(rank?: string | null) {
		const r = (rank ?? '').toLowerCase();
		if (r.includes('challenger')) return 'border-blue-400 bg-blue-700/30 text-blue-200';
		if (r.includes('grandmaster')) return 'border-rose-500 bg-rose-700/30 text-rose-200';
		if (r.includes('master')) return 'border-purple-500 bg-purple-700/30 text-purple-200';
		if (r.includes('diamond')) return 'border-sky-500 bg-sky-700/30 text-sky-200';
		if (r.includes('emerald')) return 'border-emerald-500 bg-emerald-700/25 text-emerald-200';
		if (r.includes('platinum')) return 'border-teal-500 bg-teal-700/30 text-teal-200';
		if (r.includes('gold')) return 'border-yellow-600 bg-yellow-700/30 text-yellow-200';
		if (r.includes('silver')) return 'border-stone-500 bg-stone-700/40 text-stone-200';
		if (r.includes('bronze')) return 'border-orange-800 bg-orange-900/40 text-orange-200';
		return 'border-[var(--border-default)] bg-black/40 text-white/60';
	}

	// drag payload for roster drops
	function dragStart(player: any, e: DragEvent) {
		const dt = e.dataTransfer;
		if (!dt) return;
		dt.setData(
			'application/x-player',
			JSON.stringify({
				timestamp: player.timestamp ?? '',
				riotId: player.riotId,
				twitchUsername: player.twitchUsername,
				peakRank: player.peakRank,
				lastRank: player.lastRank,
				primaryRole: player.primaryRole,
				secondaryRole: player.secondaryRole,
				playerType: player.playerType ?? 'Primary Player',
				availableDuringSchedule: player.availableDuringSchedule ?? true,
				// include wantsCaptain so the drop target can read it if needed
				wantsCaptain: player.wantsCaptain,
				lobbyId: player.lobbyId,
				displayName: player.displayName,
				source: player.source,
				rankBucket: player.rankBucket,
				draftPoints: player.draftPoints,
				matchedRiotId: player.matchedRiotId
			})
		);
		dt.setData('text/plain', player.riotId);
	}

	// Build OP.GG multisearch for a team (default NA)
	function toOpggMultiUrl(team: Team, region = 'na') {
		const roles: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];
		const ids = roles
			.map((r) => team.slots[r]?.riotId)
			.filter((id): id is string => {
				if (!id) return false;
				const { name, tag } = splitRiotId(id);
				return Boolean(name && tag);
			});
		if (!ids.length) return null;
		const encoded = ids.map((id) => encodeURIComponent(sanitize(id)).replace(/%20/g, '+'));
		const query = encoded.join('%2C%2C'); // ",," encoded
		return `https://op.gg/lol/multisearch/${region}?summoners=${query}`;
	}

	const assignedCount = (team: Team) =>
		coreRoles.reduce((count, role) => count + (team.slots[role] ? 1 : 0), 0);

	const teamPointTotal = (team: Team) =>
		coreRoles.reduce((sum, role) => {
			const points = Number((team.slots[role] as any)?.draftPoints ?? 0);
			return sum + (Number.isFinite(points) ? points : 0);
		}, 0);

	const inhousePlayerName = (player: {
		displayName?: string;
		twitchUsername?: string;
		riotId: string;
	}) => player.displayName || player.twitchUsername || player.riotId;

	function setInhousePlayerRole(lobbyId: string, role: Role) {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		setLobbyPlayerPrimaryRole(lobbyId, role);
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function setInhousePlayerRank(lobbyId: string, rankBucket: InhouseRankBucket) {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		setLobbyPlayerRank(lobbyId, rankBucket);
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function updateInhouseRankPoint(rankBucket: InhouseRankBucket, points: number) {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		setRankPoint(rankBucket, points);
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function updateInhouseParticipantCount(count: InhouseParticipantCount) {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		setLobbyParticipantCount(count);
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function updateInhouseRegion(region: string) {
		if (!canEditDraft) return;
		setOpggRegion(region);
		void broadcastDraftBoard();
	}

	function resetInhousePositions() {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		resetLobbyPlayerRoles();
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function resetInhouseLevels() {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		resetLobbyPlayerLevels();
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function removeInhousePlayer(lobbyId: string) {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		removeLobbyPlayer(lobbyId);
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function updateInhousePlayerName(index: number, value: string) {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		const trimmed = sanitize(value);
		const nextValue = trimmed === `Player ${index + 1}` ? '' : trimmed;
		setLobbyPlayerNameAt(index, nextValue);
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function applyLocalInhouseBalance(variation: number) {
		const result = balanceInhouseTeams($lobby.players, {
			participantCount: $lobby.participantCount,
			variation
		});
		balanceSummary.set(result);
		if (result.ok) {
			teams.set(result.teams);
			inhouseBalanceVariation = result.variationIndex ?? variation;
		}
		return result;
	}

	function swapInhousePlayers(source: InhouseSwapTarget, target: InhouseSwapTarget) {
		if (!inhouseBalancedReady) return;
		if (source.teamIndex === target.teamIndex && source.role === target.role) return;

		teams.update((current) => {
			if (current.length < 2) return current;
			const next = current.map((team) => ({
				...team,
				slots: { ...team.slots }
			}));
			const sourceTeam = next[source.teamIndex];
			const targetTeam = next[target.teamIndex];
			if (!sourceTeam || !targetTeam) return current;

			const sourcePlayer = sourceTeam.slots[source.role] ?? null;
			const targetPlayer = targetTeam.slots[target.role] ?? null;

			if (!sourcePlayer || !targetPlayer) return current;
			sourceTeam.slots[source.role] = targetPlayer;
			targetTeam.slots[target.role] = sourcePlayer;
			return next;
		});

		const nextTeams = get(teams).slice(0, 2);
		if (nextTeams.length === 2) {
			balanceSummary.set({
				ok: true,
				teams: nextTeams,
				totals: [teamPointTotal(nextTeams[0]), teamPointTotal(nextTeams[1])],
				pointGap: Math.abs(teamPointTotal(nextTeams[0]) - teamPointTotal(nextTeams[1])),
				warnings: [],
				variationIndex: get(balanceSummary)?.variationIndex ?? inhouseBalanceVariation,
				variationCount: get(balanceSummary)?.variationCount ?? 1
			});
		}

		if (canEditDraft) void broadcastDraftBoard();
	}

	function buildInhouseMatchSummary() {
		const [blueTeam, redTeam] = inhouseTeamsForDisplay;
		if (!blueTeam || !redTeam) return '';

		const lines = [
			`${blueTeam.name} vs ${redTeam.name}`,
			`${blueTeam.name}: ${teamPointTotal(blueTeam)} pts`,
			`${redTeam.name}: ${teamPointTotal(redTeam)} pts`,
			`Gap: ${Math.abs(teamPointTotal(blueTeam) - teamPointTotal(redTeam))}`,
			'',
			blueTeam.name
		];

		for (const role of coreRoles) {
			const player = blueTeam.slots[role] as any;
			lines.push(`${role}: ${player ? inhousePlayerName(player) : 'Open'}`);
		}

		lines.push('', redTeam.name);
		for (const role of coreRoles) {
			const player = redTeam.slots[role] as any;
			lines.push(`${role}: ${player ? inhousePlayerName(player) : 'Open'}`);
		}

		return lines.join('\n');
	}

	function copyTextFallback(text: string) {
		if (typeof document === 'undefined') return false;
		const textarea = document.createElement('textarea');
		textarea.value = text;
		textarea.setAttribute('readonly', '');
		textarea.style.position = 'fixed';
		textarea.style.left = '-9999px';
		document.body.appendChild(textarea);
		textarea.select();
		const copied = document.execCommand('copy');
		document.body.removeChild(textarea);
		return copied;
	}

	async function copyInhouseMatchSummary() {
		const text = buildInhouseMatchSummary();
		if (!text) return;

		try {
			if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(text);
			} else if (!copyTextFallback(text)) {
				throw new Error('Clipboard unavailable');
			}
			inhouseCopyStatus = 'Copied';
		} catch (error) {
			console.error('[draft-board] Failed to copy inhouse match', error);
			inhouseCopyStatus = 'Copy failed';
		}

		if (inhouseCopyTimer) clearTimeout(inhouseCopyTimer);
		inhouseCopyTimer = setTimeout(() => {
			inhouseCopyStatus = '';
		}, 1800);
	}

	function changeDraftMode(nextMode: DraftMode) {
		if (!canEditDraft) {
			localDraftModeOverride = nextMode;
			return;
		}

		setDraftMode(nextMode);
		void broadcastDraftBoard();
	}

	function importLobbyPlayers() {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		importLobbyText(lobbyImportText);
		void broadcastDraftBoard();
	}

	function clearInhouseLobby() {
		if (!canEditDraft) return;
		inhouseBalanceVariation = 0;
		clearLobbyPlayers();
		lobbyImportText = '';
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function addDraftTeam() {
		if (!canManageTournamentTeams) return;
		addTeam();
		void broadcastDraftBoard();
	}

	function removeDraftTeam(index: number) {
		if (!canManageTournamentTeams || $teams.length <= 1) return;
		removeTeam(index);
		void broadcastDraftBoard();
	}

	function removeLastDraftTeam() {
		removeDraftTeam(Math.max(0, $teams.length - 1));
	}

	function resetDraftBoard() {
		if (!canEditDraft) return;
		resetTeams();
		showInhouseMatchModal = false;
		void broadcastDraftBoard();
	}

	function autoBalanceDraftBoard() {
		if (activeDraftMode === 'inhouse') {
			if (!canAutoBalanceInhouse) return;
			const variation = showInhouseMatchModal ? inhouseBalanceVariation + 1 : inhouseBalanceVariation;

			if (canEditDraft) {
				const result = balanceInhouseTeams($lobby.players, {
					participantCount: $lobby.participantCount,
					variation
				});
				balanceSummary.set(result);
				if (result.ok) {
					teams.set(result.teams);
					inhouseBalanceVariation = result.variationIndex ?? variation;
				}
				showInhouseMatchModal = Boolean(get(balanceSummary)?.ok);
				void broadcastDraftBoard();
				return;
			}

			const result = applyLocalInhouseBalance(variation);
			showInhouseMatchModal = result.ok;
			return;
		}

		if (!canEditDraft || $teams.length === 0) return;
		autoBalance();
		void broadcastDraftBoard();
	}

	let eventSource: EventSource | null = null;

	function connectToDraftStream() {
		const url = `/api/collections/${collectionId}/draft/stream`;
		const es = new EventSource(url);
		eventSource = es;

		es.onmessage = (event) => {
			if (!event.data) return;
			try {
				const msg = JSON.parse(event.data);
				if (msg?.type === 'draft-updated') {
					applyDraftSnapshot(msg);
				}
			} catch (err) {
				console.error('[draft-board] failed to parse event', err);
			}
		};

		es.onerror = (err) => {
			console.warn('[draft-board] stream error, will retry', err);
			es.close();
			// optional: basic retry
			setTimeout(connectToDraftStream, 3000);
		};
	}
</script>

{#snippet draftHeaderActions()}
	<DraftModeToggle activeMode={activeDraftMode} onChange={changeDraftMode} />
{/snippet}

<section class="draft-page-shell" class:inhouse-shell={activeDraftMode === 'inhouse'}>
	<PageHeader
		title="Draft Board"
		description={activeDraftMode === 'inhouse'
			? 'Tune an inhouse lobby and generate a balanced match.'
			: 'Drag players into roster slots and refine via filters.'}
		actionsAlign="end"
		actions={draftHeaderActions}
	/>

	{#if activeDraftMode === 'tournament'}
		<div class="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
			<section class="min-w-0 space-y-4">
				<div class="flex flex-wrap items-end justify-between gap-3">
					<div>
						<p class="text-xs font-semibold text-[var(--color-accent)]">Draft board</p>
					</div>

					<div class="flex flex-wrap items-center justify-end gap-2">
						<div class="flex flex-wrap items-center gap-2 rounded-[8px] bg-black/20 p-1">
							<button
								type="button"
								class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(156,106,255,0.34)] bg-[var(--color-accent)] px-3 text-xs font-bold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
								onclick={addDraftTeam}
								disabled={!canEditDraft}
								title={canEditDraft ? 'Add team' : 'Sign in as collection admin to edit teams'}
							>
								Add Team
							</button>
							<button
								type="button"
								class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-white/70 transition hover:border-[var(--color-accent)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
								onclick={removeLastDraftTeam}
								disabled={!canEditDraft || $teams.length <= 1}
								title={canEditDraft
									? 'Remove last team'
									: 'Sign in as collection admin to edit teams'}
							>
								Remove Last
							</button>
							<button
								type="button"
								class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-white/70 transition hover:border-[var(--color-accent)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
								onclick={autoBalanceDraftBoard}
								disabled={!canEditDraft || $teams.length === 0}
							>
								Auto-Balance
							</button>
							<button
								type="button"
								class="inline-flex h-8 items-center rounded-[5px] border border-[rgba(255,0,72,0.28)] bg-black/30 px-3 text-xs font-semibold text-white/58 transition hover:border-[var(--color-danger)] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
								onclick={resetDraftBoard}
								disabled={!canEditDraft}
							>
								Reset
							</button>
						</div>
					</div>
				</div>

				<section class="grid auto-rows-fr grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
					{#each $teams as team, index}
						<article
							class="surface-card flex min-h-[14rem] flex-col p-3 transition hover:border-[rgba(156,106,255,0.42)]"
						>
							<header class="mb-3 flex items-start justify-between gap-3">
								<div class="min-w-0">
									<div class="flex items-center gap-2">
										<h2 class="truncate text-sm font-semibold text-white">{team.name}</h2>
										<span class="text-[11px] font-semibold text-white/38">
											{assignedCount(team)}/{coreRoles.length}
										</span>
									</div>
									<p class="mt-1 truncate text-xs text-[var(--text-muted)]">
										Captain:
										<span class="font-semibold text-[var(--color-accent-soft)]">
											{#if captainOf(team)}
												{captainOf(team)!.twitchUsername || captainOf(team)!.riotId}
											{:else}
												Unassigned
											{/if}
										</span>
									</p>
								</div>

								<div class="flex shrink-0 items-center gap-1">
									{#if toOpggMultiUrl(team)}
										<a
											class="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] text-white/70 hover:border-[var(--color-accent)] hover:text-white"
											href={toOpggMultiUrl(team)}
											target="_blank"
											rel="noopener noreferrer"
											aria-label="Open OP.GG multi-search for {team.name}"
											draggable="false"
											onmousedown={(event) => event.stopPropagation()}
											onclick={(event) => event.stopPropagation()}
											ondragstart={(event) => event.stopPropagation()}
										>
											<svg
												width="12"
												height="12"
												viewBox="0 0 24 24"
												fill="none"
												aria-hidden="true"
											>
												<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
												<path
													d="M20 20L16.65 16.65"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
												/>
											</svg>
										</a>
									{:else}
										<span
											class="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--border-default)] bg-black/35 text-white/25"
										>
											<svg
												width="12"
												height="12"
												viewBox="0 0 24 24"
												fill="none"
												aria-hidden="true"
											>
												<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
												<path
													d="M20 20L16.65 16.65"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
												/>
											</svg>
										</span>
									{/if}

									<button
										type="button"
										class="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[rgba(255,0,72,0.22)] bg-black/30 text-white/42 transition hover:border-[var(--color-danger)] hover:text-[var(--color-danger)] disabled:cursor-not-allowed disabled:opacity-35"
										onclick={() => removeDraftTeam(index)}
										disabled={!canEditDraft || $teams.length <= 1}
										aria-label="Remove {team.name}"
										title="Remove team"
									>
										<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
											<path
												d="M5 12H19"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
											/>
										</svg>
									</button>
								</div>
							</header>

							<TeamCard
								{team}
								compact
								shell={false}
								readOnly={$mode !== 'admin'}
								assign={(role, player) => {
									assignToSlot(index, role, player);
									void broadcastDraftBoard();
								}}
							/>
						</article>
					{/each}
				</section>
			</section>

			<aside class="min-w-0 xl:sticky xl:top-24 xl:self-start">
				<Panel
					title="Player Pool"
					description="Filter, drag, and assign players without leaving the board."
					accent="purple"
					bodyClass="p-4"
				>
					<form class="grid gap-3">
						<label class="ui-label">
							Search
							<input
								class="ui-input w-full"
								type="search"
								placeholder="Twitch or Riot ID"
								value={$settings.searchTerm}
								oninput={onSearch}
							/>
						</label>

						<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
							<label class="ui-label">
								Primary Role
								<select class="ui-input w-full" value={$settings.roleFilter} onchange={onRole}>
									<option value="All">All Roles</option>
									<option value="Top">Top</option>
									<option value="Jungle">Jungle</option>
									<option value="Middle">Middle</option>
									<option value="Bot">Bot</option>
									<option value="Support">Support</option>
								</select>
							</label>
							<label class="ui-label">
								Rank
								<select class="ui-input w-full" bind:value={rankSelected}>
									<option value="All">All Ranks</option>
									<option value="Bronze">Bronze</option>
									<option value="Silver">Silver</option>
									<option value="Gold">Gold</option>
									<option value="Platinum">Platinum</option>
									<option value="Emerald">Emerald</option>
									<option value="Diamond">Diamond</option>
									<option value="Master">Master</option>
									<option value="Grandmaster">Grandmaster</option>
									<option value="Challenger">Challenger</option>
								</select>
							</label>
						</div>
					</form>

					<div
						class="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border-default)] pt-3"
					>
						<span class="text-xs font-semibold text-[var(--text-muted)]">
							{displayPlayers.length} players visible
						</span>
						<span class="text-xs font-semibold text-[var(--color-accent-soft)]">
							Drag to a role slot
						</span>
					</div>

					{#if displayPlayers.length === 0}
						<p class="ui-empty-state mt-4 px-4 py-6">No players match the current filters.</p>
					{:else}
						<ul class="scrollbar-theme mt-4 max-h-[46rem] space-y-2 overflow-y-auto pr-1">
							{#each displayPlayers as p}
								<li>
									<button
										type="button"
										class="group relative grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[6px] border border-[rgba(185,185,185,0.16)] bg-black/28 px-3 py-2 text-left transition hover:border-[var(--color-accent)] hover:bg-[rgba(156,106,255,0.08)] focus:outline-none"
										aria-label="Drag {p.twitchUsername || p.riotId}"
										draggable="true"
										ondragstart={(e) => dragStart(p, e)}
									>
										<div class="min-w-0">
											<p class="truncate text-sm font-semibold text-white">
												{p.twitchUsername || p.riotId}
											</p>
											<p class="truncate text-xs text-white/45">{p.riotId}</p>
											<p class="mt-1 truncate text-xs text-[var(--color-accent-soft)]">
												{p.primaryRole}
												{#if p.secondaryRole && p.secondaryRole !== 'N/A'}
													- {p.secondaryRole}
												{/if}
											</p>
										</div>

										<div class="flex shrink-0 flex-col items-end gap-2">
											{#if p.peakRank}
												<span
													class={`rounded-[4px] border bg-black/65 px-1.5 py-[1px] text-[10px] ${rankBadgeClasses(
														p.peakRank
													)}`}
												>
													{p.peakRank}
												</span>
											{/if}
											{#if toOpggUrl(p.riotId)}
												<a
													class="inline-flex h-6 w-6 items-center justify-center rounded-[4px] border border-[rgba(156,106,255,0.35)] bg-[var(--surface-accent-muted)] text-white/70 hover:border-[var(--color-accent)] hover:text-white"
													href={toOpggUrl(p.riotId)}
													target="_blank"
													rel="noopener noreferrer"
													aria-label="Open OP.GG for {p.riotId}"
													draggable="false"
													onmousedown={(event) => event.stopPropagation()}
													onclick={(event) => event.stopPropagation()}
													ondragstart={(event) => event.stopPropagation()}
												>
													<svg
														width="12"
														height="12"
														viewBox="0 0 24 24"
														fill="none"
														aria-hidden="true"
													>
														<circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
														<path
															d="M20 20L16.65 16.65"
															stroke="currentColor"
															stroke-width="2"
															stroke-linecap="round"
														/>
													</svg>
												</a>
											{/if}
										</div>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				</Panel>
			</aside>
		</div>
	{:else}
		<InhouseDraftBoard
			lobby={$lobby}
			canEdit={canEditDraft}
			showImport={showLobbyImport}
			importText={lobbyImportText}
			rankOptions={visibleRankBucketOptions}
			canFindMatch={canAutoBalanceInhouse}
			findTitle={canAutoBalanceInhouse
				? 'Make teams'
				: `Load ${$lobby.participantCount} unique players and choose a visible rank for each player`}
			onClearAll={clearInhouseLobby}
			onResetPositions={resetInhousePositions}
			onResetLevels={resetInhouseLevels}
			onRegionChange={updateInhouseRegion}
			onParticipantCountChange={updateInhouseParticipantCount}
			onToggleImport={() => {
				showLobbyImport = !showLobbyImport;
			}}
			onImportTextChange={(value) => {
				lobbyImportText = value;
			}}
			onImportSubmit={importLobbyPlayers}
			onRankPointChange={updateInhouseRankPoint}
			onNameCommit={updateInhousePlayerName}
			onRemovePlayer={removeInhousePlayer}
			onRoleChange={setInhousePlayerRole}
			onRankChange={setInhousePlayerRank}
			onFindMatch={autoBalanceDraftBoard}
		/>
	{/if}
</section>

{#if showInhouseMatchModal && inhouseBalancedReady}
	<InhouseMatchModal
		teams={inhouseTeamsForDisplay}
		opggRegion={$lobby.opggRegion}
		copyStatus={inhouseCopyStatus}
		onClose={() => {
			showInhouseMatchModal = false;
		}}
		onCopy={copyInhouseMatchSummary}
		onRebalance={autoBalanceDraftBoard}
		onSwap={swapInhousePlayers}
	/>
{/if}

{#if showSaveDraftModal}
	{#snippet draftModalActions()}
		<button type="button" class="ui-button ui-button--ghost" onclick={closeSaveDraftModal}
			>Cancel</button
		>
		<button
			type="submit"
			form="save-draft-form"
			class="ui-button ui-button--success"
			disabled={savingTournament || saveSuccess}
		>
			{#if savingTournament}
				Saving...
			{:else if saveSuccess}
				Saved
			{:else}
				Save Tournament
			{/if}
		</button>
	{/snippet}

	<ModalShell
		open={showSaveDraftModal}
		title="Save Draft as Tournament"
		description={`All ${draftedTeamCount} teams are filled. Name the tournament and choose a bracket format to publish it.`}
		onClose={closeSaveDraftModal}
		class="max-w-lg"
		actions={draftModalActions}
	>
		<form
			id="save-draft-form"
			class="space-y-4"
			onsubmit={(event) => {
				event.preventDefault();
				saveDraftAsTournament();
			}}
		>
			<label class="ui-label">
				Tournament Name
				<input
					class="ui-input"
					type="text"
					placeholder="e.g. Tiewhy TCS Winter 2025"
					bind:value={tournamentName}
					required
					maxlength={120}
				/>
			</label>

			<div class="grid gap-4 md:grid-cols-2">
				<label class="ui-label">
					Stage Name
					<input
						class="ui-input"
						type="text"
						placeholder="Main Stage"
						bind:value={stageName}
						required
						maxlength={80}
					/>
				</label>
				<label class="ui-label">
					Bracket Format
					<select class="ui-input" bind:value={stageFormat}>
						{#each stageFormatOptions as option}
							<option value={option.value}>{option.label}</option>
						{/each}
					</select>
				</label>
			</div>

			{#if saveError}
				<p class="status-chip status-chip--danger text-sm">{saveError}</p>
			{/if}

			{#if saveSuccess}
				<div
					class="space-y-3 rounded-md border border-[rgba(0,255,89,0.34)] bg-[rgba(0,255,89,0.08)] p-4 text-sm text-white"
				>
					<p>Tournament saved! You can continue drafting or head over to set up the bracket.</p>
					<a
						class="inline-flex items-center gap-2 text-sm text-[var(--text-default)] underline decoration-[var(--border-strong)] hover:text-[var(--color-accent)]"
						href={`/${collectionId}/bracket/live${createdTournamentId ? `?tournamentId=${createdTournamentId}` : ''}`}
					>
						Go generate a Bracket
						<span aria-hidden="true">-&gt;</span>
					</a>
				</div>
			{/if}
		</form>
	</ModalShell>
{/if}

<style>
	.draft-page-shell {
		display: grid;
		gap: 1.25rem;
		margin-inline: auto;
		width: 100%;
		max-width: 1480px;
		color: var(--text-default);
	}

	.draft-page-shell.inhouse-shell {
		max-width: 1480px;
	}
</style>
