<script lang="ts">
	import { page } from '$app/stores';
	import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
	import Pagination from '$lib/components/system/Pagination.svelte';
	import { buildPickemsNavLinks, type PickemsNavLink } from '$lib/utils/pickems-nav';
	import type { PageData } from './$types';

	type StandingEntry = NonNullable<PageData['standings']>[number];

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

	const pathname = $derived($page.url.pathname);
	const search = $derived($page.url.search ?? '');
	const navLinks = $derived<PickemsNavLink[]>(buildPickemsNavLinks(pathname, search));

	const selectedTournament = $derived(data.selectedTournament ?? null);
	const autoCloseAt = $derived(data.template?.autoCloseAt ?? null);
	const standings = $derived<StandingEntry[]>(data.standings ?? []);
	const pageNumber = $derived(data.page ?? 1);
	const totalPages = $derived(data.totalPages ?? 1);
	const pageSize = $derived(data.pageSize ?? 10);
	const total = $derived(data.total ?? standings.length);
	const startRank = $derived((pageNumber - 1) * pageSize);
	const hasLive = $derived(standings.some((entry) => entry.liveTotalPoints !== undefined));

	const avatarUrl = (entry: {
		userId: string;
		avatar?: string | null;
		discriminator?: string | null;
	}) => {
		if (entry.avatar) {
			return `https://cdn.discordapp.com/avatars/${entry.userId}/${entry.avatar}.png?size=64`;
		}
		const fallbackIndex =
			typeof entry.discriminator === 'string' && entry.discriminator.length
				? Number.parseInt(entry.discriminator, 10) % 5
				: 0;
		return `https://cdn.discordapp.com/embed/avatars/${fallbackIndex}.png`;
	};

	function hrefFor(p: number): string {
		const searchParams = new URLSearchParams($page.url.search);
		searchParams.set('page', String(p));
		return `${$page.url.pathname}?${searchParams.toString()}`;
	}
</script>

<PickemsHeader
	selectedTournamentName={selectedTournament?.name ?? null}
	closeAt={autoCloseAt}
	locked={false}
	isSaving={false}
	saveError={null}
	{navLinks}
/>

{#if !selectedTournament}
	<div
		class="rounded-3xl border border-slate-900/70 bg-slate-900/30 px-6 py-12 text-center text-slate-300"
	>
		<p class="text-lg font-semibold text-slate-100">Select a tournament to view standings.</p>
	</div>
{:else if standings.length === 0}
	<div
		class="rounded-3xl border border-slate-900/70 bg-slate-900/30 px-6 py-12 text-center text-slate-300"
	>
		<p class="text-lg font-semibold text-slate-100">No Pick'ems submissions yet.</p>
	</div>
{:else}
	<section
		class="rounded-3xl border border-white/10 bg-slate-950/40 px-6 py-6 shadow-[0_20px_60px_rgba(2,6,23,0.65)]"
	>
		<header
			class="mb-4 flex items-center justify-between text-xs tracking-[0.2em] text-white/50 uppercase"
		>
			<span>Rankings</span>
			<div class="flex items-center gap-4 text-[11px]">
				<span>
					Showing {standings.length ? `${startRank + 1}-${startRank + standings.length}` : '0'} of
					{total}
				</span>
				<span>Points</span>
			</div>
		</header>
		<div class="space-y-3">
			{#each standings as entry, index}
				<div
					class="flex items-center justify-between rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-3 shadow-[0_12px_24px_rgba(0,0,0,0.35)]"
				>
					<div class="flex items-center gap-3">
						<span class="w-8 text-right text-sm font-semibold text-white/70"
							>{startRank + index + 1}.</span
						>
						<img
							src={avatarUrl(entry)}
							alt={`${entry.displayName}'s avatar`}
							class="h-10 w-10 rounded-full border border-white/10 object-cover"
							loading="lazy"
						/>
						<div>
							<p class="text-base font-semibold text-white">{entry.displayName}</p>
							<p class="text-xs text-white/50">@{entry.username}</p>
						</div>
					</div>
					<div class="text-right">
						<p class="text-lg font-semibold text-white">
							{hasLive ? entry.liveTotalPoints ?? entry.totalPoints ?? 0 : entry.totalPoints ?? 0}
						</p>
					</div>
				</div>
			{/each}
		</div>

		{#if totalPages > 1}
			<Pagination page={pageNumber} {totalPages} hrefFor={hrefFor} class="mt-6" />
		{/if}
	</section>
{/if}
