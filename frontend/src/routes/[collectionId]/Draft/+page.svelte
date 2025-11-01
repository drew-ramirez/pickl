<script lang="ts">
	import { onMount } from 'svelte';
	import TeamCard from '$lib/components/TeamCard.svelte';
	import { createShareController } from '$lib/controllers/share-controller';
	import type { Role } from '$lib/types/player';
	import type { Team } from '$lib/utils/teams';

	export let data: {
		collection: { collectionId: string; name: string };
		tournaments: Array<{
			tournamentId: string;
			name: string;
			stages: Array<{ stageId: string; name: string; format?: string }>;
		}>;
		viewer?: { isCollectionAdmin?: boolean };
	};

	const isCollectionAdmin = data.viewer?.isCollectionAdmin ?? false;

	const share = createShareController({
		collectionId: data.collection.collectionId,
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
		// renameTeam  // maybe later

		// filters
		setSearchTerm,
		setRoleFilter,
		setRankFilter,

		start
	} = share;

	onMount(start);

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
	const onRank = (e: Event) => setRankFilter((e.target as HTMLSelectElement).value as RankFilter);

	// OP.GG  & text helpers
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

	// Rank badge colors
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
				secondaryRole: player.secondaryRole
			})
		);
		dt.setData('text/plain', player.riotId);
	}

	// captain resolver
	const roleOrder: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];
	function captainOf(team: Team) {
		for (const r of roleOrder) {
			const p = team.slots[r];
			if (p?.wantsCaptain) return p;
		}
		return null;
	}
</script>

<section class="mx-auto max-w-[1480px] space-y-10 px-6 py-12">
	<!-- HEADER -->
	<header
		class="rounded-3xl border border-slate-900/60 bg-slate-900/30 px-6 py-8 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),_0_24px_60px_rgba(15,23,42,0.45)]"
	>
		<div class="space-y-3">
			<p class="text-xs font-semibold uppercase tracking-[0.5em] text-slate-500">
				Tournament Draft Board
			</p>
			<div class="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
				<div class="space-y-1.5">
					<h1 class="text-3xl font-semibold tracking-tight text-slate-100">
						{data.collection.name} Draft Board
					</h1>
					<p class="text-sm text-slate-400">
						Drag players into roster slots and refine via filters
					</p>
					<!-- explicit perms text -->
					<p class="text-xs text-slate-500">
						Viewing as
						<span class="font-semibold {$mode === 'admin' ? 'text-emerald-300' : 'text-slate-300'}">
							{$mode === 'admin' ? 'Admin' : 'Viewer'}
						</span>
					</p>
				</div>

				{#if isCollectionAdmin}
					<div class="flex flex-wrap items-center gap-2">
						<span
							class={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] ${
								$mode === 'admin'
									? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
									: 'border-slate-700/80 bg-slate-800/60 text-slate-300'
							}`}
						>
							{$mode === 'admin' ? 'Admin' : 'Viewer'} Mode
						</span>

						<button
							type="button"
							class="ml-2 rounded-md border border-slate-700/70 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
							disabled={$mode !== 'admin'}
							on:click={() => addTeam()}
						>
							Add Team
						</button>
						<button
							type="button"
							class="rounded-md border border-slate-700/70 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
							disabled={$mode !== 'admin' || $teams.length === 0}
							on:click={() => removeTeam(Math.max(0, $teams.length - 1))}
						>
							Remove Last Team
						</button>
						<button
							type="button"
							class="rounded-md border border-slate-700/70 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
							disabled={$mode !== 'admin'}
							on:click={resetTeams}
						>
							Reset Draft
						</button>
					</div>
				{/if}
			</div>
		</div>
	</header>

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
					assign={(role, player) => assignToSlot(index, role, player)}
				/>

				<!-- Team name at bottom -->
				<div
					class="mt-3 rounded-md border border-slate-800 bg-slate-900/60 px-2 py-1 text-center text-xs font-semibold text-slate-200"
				>
					{team.name}
				</div>
			</div>
		{/each}
	</div>

	<!-- FILTERS -->
	<form
		class="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-900/60 bg-slate-950/35 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
	>
		<label
			class="flex flex-col gap-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500"
		>
			Search
			<input
				class="mt-1 w-56 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-pink-500/60 focus:outline-none focus:ring-0"
				type="search"
				placeholder="Twitch or Riot ID"
				value={$settings.searchTerm}
				on:input={onSearch}
			/>
		</label>

		<label
			class="flex flex-col gap-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500"
		>
			Primary Role
			<select
				class="mt-1 w-44 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:outline-none focus:ring-0"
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
			class="flex flex-col gap-1 text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-500"
		>
			Rank
			<select
				class="mt-1 w-48 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 focus:border-pink-500/60 focus:outline-none focus:ring-0"
				value={$settings.rankFilter}
				on:change={onRank}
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
				>{$teams.length} Teams</span
			>
			<span
				class="rounded-full border border-pink-500/40 bg-pink-500/10 px-3 py-1 text-xs font-semibold text-pink-200"
				>{$filteredPlayers.length} Players</span
			>
		</div>
	</form>

	<!-- DRAFT POOL -->
	<section class="rounded-3xl border border-slate-900/50 bg-slate-900/25 p-6">
		<h3 class="mb-4 text-sm font-semibold uppercase tracking-[0.3em] text-slate-500">Draft Pool</h3>

		{#if $filteredPlayers.length === 0}
			<p
				class="rounded-2xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-sm text-slate-400"
			>
				No players match the current filters.
			</p>
		{:else}
			<ul
				class="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
			>
				{#each $filteredPlayers as p}
					<li>
						<!-- Card is the drag handle (role=button for a11y) -->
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
									class="absolute right-2 top-2 rounded-sm border px-1.5 py-[1px] text-[10px] {rankBadgeClasses(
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
									class="absolute bottom-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-sm border border-slate-700/70 bg-slate-800/60 hover:border-pink-500/60"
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
</section>
