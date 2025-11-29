<script lang="ts">
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
import TeamCard from '$lib/components/TeamCard.svelte';
import PageHero from '$lib/components/layout/PageHero.svelte';
	import { createShareController } from '$lib/controllers/share-controller';
	import type { Role } from '$lib/types/player';
	import { coreRoles, type Team } from '$lib/utils/teams';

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

		start
	} = share;

	onMount(() => {
		start();
		connectToDraftStream();
		return () => {
			eventSource?.close();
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
		$teams.length > 0 &&
		$teams.every((team) => coreRoles.every((role) => Boolean(team.slots[role])));

	$: draftedTeamCount = $teams.length;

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
		return 'border-slate-700/70 bg-slate-800/50 text-slate-300';
	}

	// drag payload for roster drops
	function dragStart(player: any, e: DragEvent) {
		const dt = e.dataTransfer;
		if (!dt) return;
		dt.setData(
			'application/x-player',
			JSON.stringify({
				riotId: player.riotId,
				twitchUsername: player.twitchUsername,
				peakRank: player.peakRank,
				primaryRole: player.primaryRole,
				secondaryRole: player.secondaryRole,
				// include wantsCaptain so the drop target can read it if needed
				wantsCaptain: player.wantsCaptain
			})
		);
		dt.setData('text/plain', player.riotId);
	}

	// Build OP.GG multisearch for a team (default NA)
	function toOpggMultiUrl(team: Team, region = 'na') {
		const roles: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];
		const ids = roles.map((r) => team.slots[r]?.riotId).filter(Boolean) as string[];
		if (!ids.length) return null;
		const encoded = ids.map((id) => encodeURIComponent(sanitize(id)).replace(/%20/g, '+'));
		const query = encoded.join('%2C%2C'); // ",," encoded
		return `https://op.gg/lol/multisearch/${region}?summoners=${query}`;
	}

	let eventSource: EventSource | null = null;

	function broadcastTeams() {
		// send current teams to server to fan out
		const current = get(teams);
		fetch(`/api/collections/${collectionId}/draft`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ teams: current })
		}).catch((err) => {
			console.error('[draft-board] failed to broadcast teams', err);
		});
	}

	function connectToDraftStream() {
		const url = `/api/collections/${collectionId}/draft/stream`;
		const es = new EventSource(url);
		eventSource = es;

		es.onmessage = (event) => {
			if (!event.data) return;
			try {
				const msg = JSON.parse(event.data);
				if (msg?.type === 'draft-updated' && Array.isArray(msg.teams)) {
					// push new teams into the store
					teams.set(msg.teams);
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

<section class="mx-auto max-w-[1400px] space-y-10 px-6 pt-4 pb-12">
	<!-- HEADER -->
	<PageHero
		eyebrow="Tournament Draft Board"
		title={`${data.collection.name} Draft Board`}
		subtitle="Drag players into roster slots and refine via filters"
	>
		{#if isCollectionAdmin}
			{#snippet rightActions()}
				<span
					class={`rounded-full border px-3 py-1 text-xs font-semibold tracking-[0.3em] uppercase ${
						$mode === 'admin'
							? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200 shadow-[0_0_18px_rgba(16,185,129,0.25)]'
							: 'border-slate-700/80 bg-slate-900/50 text-slate-300'
					}`}
				>
					{$mode === 'admin' ? 'Admin' : 'Viewer'} Mode
				</span>
			{/snippet}
		{/if}

		{#if isCollectionAdmin}
			{#snippet leftActions()}
				<div class="flex flex-wrap items-center gap-2">
					<button
						type="button"
						class="rounded-md border border-slate-700/70 bg-slate-800/60 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
						disabled={$mode !== 'admin'}
						on:click={() => {
							addTeam();
							broadcastTeams();
						}}
					>
						Add Team
					</button>

					<button
						type="button"
						class="rounded-md border border-slate-700/70 bg-slate-800/60 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
						disabled={$mode !== 'admin' || $teams.length === 0}
						on:click={() => {
							removeTeam(Math.max(0, $teams.length - 1));
							broadcastTeams();
						}}
					>
						Remove Last Team
					</button>
					<button
						type="button"
						class="rounded-md border border-sky-500/60 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:border-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
						disabled={$mode !== 'admin' || $teams.length === 0}
						on:click={() => {
							autoBalance();
							broadcastTeams();
						}}
					>
						Auto-Balance
					</button>
					<button
						type="button"
						class="rounded-md border border-rose-700/60 bg-rose-600/10 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:border-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
						disabled={$mode !== 'admin'}
						on:click={() => {
							resetTeams();
							broadcastTeams();
						}}
					>
						Reset Draft
					</button>

					<button
						type="button"
						class="rounded-md border border-emerald-500/70 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
						disabled={$mode !== 'admin' || !allTeamsFilled}
						on:click={openSaveDraftModal}
					>
						Save Draft
					</button>
				</div>
			{/snippet}
		{/if}
	</PageHero>

	<!-- TEAM ROSTERS -->
	<div class="grid grid-cols-7 gap-3">
		{#each $teams as team, index}
			<div class="flex flex-col rounded-xl border border-slate-900/60 bg-slate-900/30 p-3">
				<!-- Captain at top -->
				<div class="mb-2 text-[11px] tracking-wider text-slate-400">
					<span class="uppercase">Captain:</span>
					<span class="ml-1 font-medium text-slate-200">
						{#if captainOf(team)}
							{captainOf(team)!.twitchUsername || captainOf(team)!.riotId}
						{:else}
							Unassigned
						{/if}
					</span>
				</div>

				<!-- Slots -->
				<TeamCard
					{team}
					compact
					readOnly={$mode !== 'admin'}
					assign={(role, player) => {
						// first update locally
						assignToSlot(index, role, player);
						// then broadcast to others
						broadcastTeams();
					}}
				/>

				<!-- Team name + op.gg -->
				<div
					class="mt-3 flex items-center justify-between rounded-md border border-slate-800 bg-slate-900/60 px-2 py-1"
				>
					<div class="min-w-0 truncate text-xs font-semibold text-slate-200">
						{team.name}
					</div>

					{#if toOpggMultiUrl(team)}
						<a
							class="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-sm border border-slate-700/70 bg-slate-800/60 hover:border-pink-500/60"
							href={toOpggMultiUrl(team)}
							target="_blank"
							rel="noopener noreferrer"
							aria-label="Open OP.GG multi-search for {team.name}"
							draggable="false"
							on:mousedown|stopPropagation
							on:click|stopPropagation
							on:dragstart|stopPropagation
						>
							<svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
							class="ml-2 inline-flex h-5 w-5 items-center justify-center rounded-sm border border-slate-800/40 text-slate-600 opacity-50"
							aria-hidden="true"
							title="Add players to enable multi-search"
						>
							<svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
				</div>
			</div>
		{/each}
	</div>

	<!-- FILTERS -->
	<form
		class="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-900/60 bg-slate-950/35 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
	>
		<label
			class="flex flex-col gap-1 text-[10px] font-semibold tracking-[0.25em] text-slate-500 uppercase"
		>
			Search
			<input
				class="mt-1 w-56 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
				type="search"
				placeholder="Twitch or Riot ID"
				value={$settings.searchTerm}
				on:input={onSearch}
			/>
		</label>

		<label
			class="flex flex-col gap-1 text-[10px] font-semibold tracking-[0.25em] text-slate-500 uppercase"
		>
			Primary Role
			<select
				class="mt-1 w-44 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
				value={$settings.roleFilter}
				on:change={onRole}
			>
				<option value="All">All Roles</option>
				<option value="Top">Top</option>
				<option value="Jungle">Jungle</option>
				<option value="Middle">Middle</option>
				<option value="Bot">Bot</option>
				<option value="Support">Support</option>
			</select>
		</label>

		<label
			class="flex flex-col gap-1 text-[10px] font-semibold tracking-[0.25em] text-slate-500 uppercase"
		>
			Rank
			<select
				class="mt-1 w-48 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
				bind:value={rankSelected}
			>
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

		<div class="ml-auto flex items-center gap-2">
			<span
				class="rounded-full border border-slate-800/70 bg-slate-900/60 px-3 py-1 text-xs font-semibold text-slate-200"
			>
				{$teams.length} Teams
			</span>
			<span
				class="rounded-full border border-pink-500/40 bg-pink-500/10 px-3 py-1 text-xs font-semibold text-pink-200"
			>
				{displayPlayers.length} Players
			</span>
		</div>
	</form>

	<!-- DRAFT POOL -->
	<section class="rounded-3xl border border-slate-900/50 bg-slate-900/25 p-6">
		<h3 class="mb-4 text-sm font-semibold tracking-[0.3em] text-slate-500 uppercase">Draft Pool</h3>

		{#if displayPlayers.length === 0}
			<p
				class="rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-sm text-slate-400"
			>
				No players match the current filters.
			</p>
		{:else}
			<ul
				class="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
			>
				{#each displayPlayers as p}
					<li>
						<!-- Card is the drag handle -->
						<div
							role="button"
							tabindex="0"
							class="relative rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2.5 hover:border-slate-600 focus:border-pink-500/60 focus:outline-none"
							aria-label="Drag {p.twitchUsername || p.riotId}"
							draggable="true"
							on:dragstart={(e) => dragStart(p, e)}
						>
							{#if p.peakRank}
								<span
									class="absolute top-2 right-2 rounded-sm border px-1.5 py-[1px] text-[10px] {rankBadgeClasses(
										p.peakRank
									)}"
								>
									{p.peakRank}
								</span>
							{/if}

							<div class="min-w-0 truncate pr-14 text-[13px] font-medium text-slate-100">
								{p.twitchUsername || p.riotId}
							</div>
							<div class="min-w-0 truncate text-[12px] text-slate-400">
								{p.riotId}
							</div>
							<div class="text-[12px] text-slate-400">
								{p.primaryRole}
								{#if p.secondaryRole && p.secondaryRole !== 'N/A'}
									• {p.secondaryRole}
								{/if}
							</div>

							{#if toOpggUrl(p.riotId)}
								<a
									class="absolute right-1.5 bottom-1.5 inline-flex h-5 w-5 items-center justify-center rounded-sm border border-slate-700/70 bg-slate-800/60 hover:border-pink-500/60"
									href={toOpggUrl(p.riotId)}
									target="_blank"
									rel="noopener noreferrer"
									aria-label="Open OP.GG for {p.riotId}"
									draggable="false"
									on:mousedown|stopPropagation
									on:click|stopPropagation
									on:dragstart|stopPropagation
								>
									<svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if showSaveDraftModal}
		<div
			class="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
			role="dialog"
			aria-modal="true"
		>
			<div
				class="w-full max-w-lg rounded-2xl border border-slate-800/70 bg-slate-950/95 p-6 shadow-lg"
			>
				<header class="flex items-start justify-between">
					<div>
						<h2 class="text-lg font-semibold text-slate-100">Save Draft as Tournament</h2>
						<p class="mt-1 text-sm text-slate-400">
							All {draftedTeamCount} teams are filled. Name the tournament and choose a bracket format
							to publish it.
						</p>
					</div>
					<button
						type="button"
						class="rounded-full border border-slate-700/70 p-1 text-slate-300 hover:text-slate-100"
						on:click={closeSaveDraftModal}
						aria-label="Close"
					>
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
							<path
								d="M6 6L18 18M18 6L6 18"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
							/>
						</svg>
					</button>
				</header>

				<form class="mt-5 space-y-4" on:submit|preventDefault={saveDraftAsTournament}>
					<label class="block text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase">
						Tournament Name
						<input
							class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
							type="text"
							placeholder="e.g. Tiewhy TCS Winter 2025"
							bind:value={tournamentName}
							required
							maxlength={120}
						/>
					</label>

					<div class="grid gap-4 md:grid-cols-2">
						<label class="block text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase">
							Stage Name
							<input
								class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
								type="text"
								placeholder="Main Stage"
								bind:value={stageName}
								required
								maxlength={80}
							/>
						</label>

						<label class="block text-xs font-semibold tracking-[0.3em] text-slate-500 uppercase">
							Bracket Format
							<select
								class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:ring-0 focus:outline-none"
								bind:value={stageFormat}
							>
								{#each stageFormatOptions as option}
									<option value={option.value}>{option.label}</option>
								{/each}
							</select>
						</label>
					</div>

					{#if saveError}
						<p
							class="rounded-md border border-rose-600/70 bg-rose-600/10 px-3 py-2 text-sm text-rose-200"
						>
							{saveError}
						</p>
					{/if}

					{#if saveSuccess}
						<div
							class="space-y-3 rounded-md border border-emerald-600/50 bg-emerald-500/10 p-4 text-sm text-emerald-200"
						>
							<p>Tournament saved! You can continue drafting or head over to set up the bracket.</p>
							<a
								class="inline-flex items-center gap-2 rounded-md border border-emerald-400/60 bg-emerald-500/10 px-3 py-1.5 text-emerald-100 hover:border-emerald-300"
								href={`/${collectionId}/bracket/live${createdTournamentId ? `?tournamentId=${createdTournamentId}` : ''}`}
							>
								Go generate a Bracket
								<span aria-hidden="true">→</span>
							</a>
						</div>
					{/if}

					<div class="flex items-center justify-end gap-2 pt-2">
						<button
							type="button"
							class="rounded-md border border-slate-700/70 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-500"
							on:click={closeSaveDraftModal}
						>
							Cancel
						</button>
						<button
							type="submit"
							class="rounded-md border border-pink-600/70 bg-pink-500/20 px-4 py-1.5 text-sm font-semibold text-pink-100 transition hover:border-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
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
					</div>
				</form>
			</div>
		</div>
	{/if}
</section>
