<script lang="ts">
	import { page } from '$app/stores';
	import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
	import type { PageData } from './$types';
	import { onMount } from 'svelte';

	type NavLink = { label: string; href: string; active: boolean };

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

	const navRoutes = [
		{ label: 'Crystal Ball', segment: 'crystalball' },
		{ label: 'Knockouts', segment: 'knockouts' },
		{ label: 'Leaderboard', segment: 'leaderboard' }
	];
	const navSegments = navRoutes.map((route) => route.segment);
	const pathname = $derived($page.url.pathname);
	const search = $derived($page.url.search ?? '');
	const buildNavBasePath = (path: string) => {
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

const normalizeStatus = (status?: string | null) =>
	status === 'processing' ? 'processing' : status === 'processed' || status === 'completed' ? 'processed' : 'open';

	const selectedTournament = $derived(data.selectedTournament ?? null);
	const autoCloseAt = $derived(data.template?.autoCloseAt ?? null);
	const standings = $derived(data.standings ?? []);
	let computationStatus = $state<'open' | 'processing' | 'processed'>(
		normalizeStatus(data.template?.computationStatus)
	);
	let computationCompletedAt = $state<string | null>(data.template?.computationCompletedAt ?? null);

	onMount(() => {
		const handler: EventListener = (event) => {
			const detail = (event as CustomEvent<{
				collectionId: string;
				tournamentId: string | null;
				status: 'open' | 'processing' | 'processed';
				computedAt?: string | null;
			}>).detail;
			if (!detail) return;
			if (detail.tournamentId !== (data.selectedTournamentId ?? null)) return;
			computationStatus = normalizeStatus(detail.status);
			if ('computedAt' in detail) {
				computationCompletedAt = detail.computedAt ?? computationCompletedAt;
			}
		};
		window.addEventListener('pickems:status-updated', handler);
		return () => {
			window.removeEventListener('pickems:status-updated', handler);
		};
	});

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
</script>

<PickemsHeader
	selectedTournamentName={selectedTournament?.name ?? null}
	closeAt={autoCloseAt}
	locked={false}
	isSaving={false}
	saveError={null}
	{navLinks}
	computationStatus={computationStatus}
	computationCompletedAt={computationCompletedAt}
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
			<span>Points</span>
		</header>
		<div class="space-y-3">
			{#each standings as entry, index}
				<div
					class="flex items-center justify-between rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-3 shadow-[0_12px_24px_rgba(0,0,0,0.35)]"
				>
					<div class="flex items-center gap-3">
						<span class="w-6 text-right text-sm font-semibold text-white/70">{index + 1}.</span>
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
						<p class="text-lg font-semibold text-white">{entry.totalPoints ?? 0}</p>
						<p class="text-[11px] tracking-[0.2em] text-white/40 uppercase">pts</p>
					</div>
				</div>
			{/each}
		</div>
	</section>
{/if}
