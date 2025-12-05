<script lang="ts">
	import { page } from '$app/stores';
	import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
	import StatusCard from '$lib/components/pickems/StatusCard.svelte';
	import type { PageData } from './$types';

	type NavLink = { label: string; href: string; active: boolean };

	// local copy of the StatusCard entry type
	type LeaderEntry = {
		label: string;
		value: number | string;
		percent?: number;
		icon?: string | null;
	};

	type LabeledLeaderEntry = LeaderEntry & { valueLabel?: string };

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

	const navRoutes = [
		{ label: 'Crystal Ball', segment: 'crystalball' },
		{ label: 'Knockouts', segment: 'knockouts' },
		{ label: 'Leaderboard', segment: 'leaderboard' },
		{ label: 'CB Status', segment: 'status' }
	] as const;

	const navSegments = navRoutes.map((route) => route.segment);

	const pathname = $derived($page.url.pathname);
	const search = $derived($page.url.search ?? '');

	const buildNavBasePath = (path: string): string => {
		for (const seg of navSegments) {
			const suffix = `/${seg}`;
			if (path.endsWith(suffix)) {
				return path.slice(0, -suffix.length);
			}
		}
		return path.replace(/\/$/, '');
	};

	const navBasePath = $derived(buildNavBasePath(pathname));

	const navLinks = $derived<NavLink[]>(
		navRoutes.map((route) => ({
			label: route.label,
			href: `${navBasePath}/${route.segment}${search}`,
			active:
				pathname.endsWith(`/${route.segment}`) ||
				(!navSegments.some((seg) => pathname.endsWith(`/${seg}`)) &&
					route.segment === 'crystalball')
		}))
	);

	const status = $derived(data.status);
	const selectedTournament = $derived(data.selectedTournament ?? null);
	const autoCloseAt = $derived(data.template?.autoCloseAt ?? null);

	const locked = $derived(
		Boolean(autoCloseAt) && !Number.isNaN(Date.parse(autoCloseAt))
			? Date.now() >= Date.parse(autoCloseAt)
			: false
	);

	const formatSeconds = (value: number): string => {
		if (!Number.isFinite(value) || value <= 0) return '--';
		const minutes = Math.floor(value / 60);
		const seconds = Math.floor(value % 60);
		return `${minutes}:${seconds.toString().padStart(2, '0')}`;
	};

	const toSecondsEntry = (entry: LeaderEntry): LabeledLeaderEntry => ({
		...entry,
		valueLabel: formatSeconds(Number(entry.value))
	});

	const mapWithLabel = (entries: LabeledLeaderEntry[]): LabeledLeaderEntry[] =>
		entries.map((entry) => ({
			...entry,
			value: entry.valueLabel ?? entry.value
		}));
</script>

<PickemsHeader
	selectedTournamentName={selectedTournament?.name ?? null}
	closeAt={autoCloseAt}
	locked={locked}
	isSaving={false}
	saveError={null}
	{navLinks}
/>

{#if !status}
	<p class="mt-6 rounded-xl border border-slate-900/70 bg-slate-900/30 px-4 py-3 text-sm text-slate-400">
		no status data available.
	</p>
{:else}
	<section class="mt-6 space-y-6">
		<!-- Champions -->
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<StatusCard title="Champions – Most Picked" entries={status.champions.mostPicked} />
			<StatusCard title="Champions – Most Banned" entries={status.champions.mostBanned} />
			<StatusCard title="Champions – Highest Winrate" entries={status.champions.highestWinrate} />
			<StatusCard title="Champions – Lowest Winrate" entries={status.champions.lowestWinrate} />

			<div class="lg:col-span-2">
				<StatusCard title="Champions – Most Kills" entries={status.champions.mostKills} />
			</div>
		</div>

		<!-- Players: combat / clutch -->
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<StatusCard title="Players – Highest KDA" entries={status.players.highestKda} />
			<StatusCard title="Players – Most Unique Champs" entries={status.players.mostUniqueChamps} />
			<StatusCard title="Players – Pentakills" entries={status.players.pentakills} />
			<StatusCard title="Players – First Bloods" entries={status.players.firstBloods} />

			<div class="lg:col-span-2">
				<StatusCard title="Players – Kills (Single Game)" entries={status.players.killsSingle} />
			</div>
		</div>

		<!-- Players: damage / utility -->
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<StatusCard
				title="Players – Objective Damage (Single Game)"
				entries={status.players.objectiveDamageSingle}
			/>
			<StatusCard
				title="Players – Total Damage (Single Game)"
				entries={status.players.totalDamageSingle}
			/>
			<StatusCard title="Players – Wards Destroyed" entries={status.players.wardsDestroyed} />
			<StatusCard title="Players – Assists (Single Game)" entries={status.players.assistsSingle} />

			<div class="lg:col-span-2">
				<StatusCard
					title="Players – Gold Earned (Single Game)"
					entries={status.players.goldSingle}
				/>
			</div>
		</div>

		<!-- Teams: macro / comps -->
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<StatusCard title="Teams – Unique Champs" entries={status.teams.uniqueChamps} />
			<StatusCard title="Teams – Most Kills" entries={status.teams.mostKills} />
			<StatusCard title="Teams – Objectives (Barons + Dragons)" entries={status.teams.objectives} />
			<StatusCard title="Teams – Towers" entries={status.teams.towers} />

			<div class="lg:col-span-2">
				<StatusCard
					title="Teams – Longest Game"
					entries={mapWithLabel(status.teams.longestGame.map(toSecondsEntry))}
				/>
			</div>
		</div>

		<!-- Teams: tempo -->
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<div class="lg:col-span-2">
				<StatusCard
					title="Teams – Shortest Game"
					entries={mapWithLabel(status.teams.shortestGame.map(toSecondsEntry))}
				/>
			</div>
		</div>

		<!-- Event -->
		<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
			<StatusCard title="Event – Pentakills" entries={status.event.pentakills} />
			<StatusCard title="Event – Side Wins" entries={status.event.sideWins} />
			<StatusCard title="Event – Side Dragons" entries={status.event.sideDragons} />
			<StatusCard title="Event – Towers" entries={status.event.towers} />

			<div class="lg:col-span-2">
				<StatusCard
					title="Event – Longest Game"
					entries={mapWithLabel(status.event.longestGame.map(toSecondsEntry))}
				/>
			</div>
		</div>
	</section>
{/if}
