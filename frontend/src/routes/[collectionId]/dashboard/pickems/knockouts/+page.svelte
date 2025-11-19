<script lang="ts">
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
	import KnockoutBracket from '$lib/components/pickems/KnockoutBracket.svelte';
	import type { KnockoutMatchSnapshot } from '$lib/types/knockouts';
	import type { PageData } from './$types';

	type NavLink = { label: string; href: string; active: boolean };

	const props = $props<{ data: PageData }>();
	const data = props.data;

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

	const selectedTournament = data.selectedTournament ?? null;
	const autoCloseAt = data.template?.autoCloseAt ?? null;
	const locked = Boolean(data.locked);
	const bracket = data.bracket ?? null;
	const viewer = data.viewer ?? null;
	const viewerIsAdmin = $derived(Boolean(viewer?.isCollectionAdmin));
	const initialComputationStatus = normalizeStatus(data.template?.computationStatus);
	let computationState = $state<'open' | 'processing' | 'processed'>(initialComputationStatus);
	let computationCompletedAt = $state<string | null>(data.template?.computationCompletedAt ?? null);
	const viewerCanSubmit = $derived(Boolean(viewer));
	const loginHref = $derived(() => {
		const params = new URLSearchParams();
		if (data.collectionId) params.set('collectionId', data.collectionId);
		const redirectTarget = `${$page.url.pathname}${$page.url.search ?? ''}`;
		params.set('redirectTo', redirectTarget);
		return `/auth/discord?${params.toString()}`;
	});

	type KnockoutPick = { matchId: string; teamId: string | null };

	function picksArrayToMap(entries: KnockoutPick[]): Record<string, string | null> {
		const map: Record<string, string | null> = {};
		for (const pick of entries) {
			map[pick.matchId] = pick.teamId ?? null;
		}
		return map;
	}

	const initialPicks = picksArrayToMap(data.knockoutPicks?.picks ?? []);

	// 👇 these must be let, not const
	let picks = $state<Record<string, string | null>>({ ...initialPicks });
	let baseline = $state(JSON.stringify(initialPicks));
	let isSaving = $state(false);
	let saveError = $state<string | null>(null);
	let saveStatus = $state<'idle' | 'success' | 'error'>('idle');

	const dependents = buildDependents(bracket ? bracket.matches : []);

	onMount(() => {
		const handler: EventListener = (event) => {
			const detail = (event as CustomEvent<{
				collectionId: string;
				tournamentId: string | null;
				status: 'open' | 'processing' | 'processed';
			}>).detail;
			if (!detail) return;
			if (detail.tournamentId !== (data.selectedTournamentId ?? null)) return;
			computationState = normalizeStatus(detail.status);
			if ('computedAt' in detail) {
				computationCompletedAt = detail.computedAt ?? computationCompletedAt;
			}
		};
		window.addEventListener('pickems:status-updated', handler);
		return () => {
			window.removeEventListener('pickems:status-updated', handler);
		};
	});

	$effect(() => {
		// refresh from incoming data
		const fresh = picksArrayToMap(data.knockoutPicks?.picks ?? []);
		picks = fresh;
		baseline = JSON.stringify(fresh);
	});

	const dirty = $derived(JSON.stringify(picks) !== baseline);

	function buildDependents(matches: KnockoutMatchSnapshot[]): Map<string, Set<string>> {
		const map = new Map<string, Set<string>>();
		for (const match of matches) {
			for (const slot of [match.a, match.b]) {
				if (slot && typeof slot === 'object' && 'matchId' in slot) {
					const parent = slot.matchId;
					if (!map.has(parent)) map.set(parent, new Set());
					map.get(parent)!.add(match.matchId);
				}
			}
		}
		return map;
	}

	function clearDependents(matchId: string) {
		const children = dependents.get(matchId);
		if (!children) return;
		for (const child of children) {
			if (picks[child] !== undefined) {
				const next = { ...picks };
				delete next[child];
				picks = next;
				clearDependents(child);
			}
		}
	}

	function handlePick(matchId: string, teamId: string | null) {
		const next = { ...picks, [matchId]: teamId };
		picks = next;
		clearDependents(matchId);
	}

	async function saveKnockoutPicks() {
		if (!data.collectionId || !data.selectedTournamentId || locked) return;
		isSaving = true;
		saveStatus = 'idle';
		saveError = null;
		try {
			const response = await fetch(`/api/collections/${data.collectionId}/pickems/knockouts`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					tournamentId: data.selectedTournamentId,
					stageId: bracket?.stageId ?? null,
					picks: Object.entries(picks).map(([matchId, teamId]) => ({
						matchId,
						teamId
					}))
				})
			});
			if (!response.ok) {
				const errorBody = await response.json().catch(() => ({}));
				throw new Error(errorBody?.error ?? 'Failed to save picks.');
			}
			const result = (await response.json()) as {
				data?: { picks?: Array<{ matchId: string; teamId: string | null }> } | null;
			};
			const saved = result?.data?.picks ?? [];
			const normalized = saved.reduce<Record<string, string | null>>((map, pick) => {
				map[pick.matchId] = pick.teamId ?? null;
				return map;
			}, {});
			picks = normalized;
			baseline = JSON.stringify(normalized);
			saveStatus = 'success';

			setTimeout(() => {
				if (saveStatus === 'success') {
					saveStatus = 'idle';
				}
			}, 2500);
		} catch (err) {
			saveError = err instanceof Error ? err.message : 'Failed to save picks.';
			saveStatus = 'error';
		} finally {
			isSaving = false;
		}
	}
</script>

<PickemsHeader
	selectedTournamentName={selectedTournament?.name ?? null}
	closeAt={autoCloseAt}
	{locked}
	{isSaving}
	{saveError}
	{navLinks}
	computationStatus={computationState}
	computationCompletedAt={computationCompletedAt}
/>

{#if computationState === 'processing'}
	<div
		class="mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
	>
		Pick'ems results are being computed. Scores will update automatically once processing completes.
	</div>
{/if}

{#if bracket}
	{#if !viewerCanSubmit}
		<div
			class="rounded-xl border border-slate-900/70 bg-amber-500/10 px-6 py-4 text-sm text-amber-200"
		>
			Sign in to participate in Pick'ems and submit your predictions!
		</div>
	{/if}
	<div class="space-y-4">
		<KnockoutBracket
			matches={bracket.matches}
			teams={bracket.teams}
			{picks}
			{locked}
			onPick={handlePick}
		/>

		{#if !locked}
			<div
				class="flex items-center justify-between rounded-2xl border border-white/10 bg-slate-900/60 px-6 py-4"
			>
				<div class="text-sm text-slate-300">
					{#if saveStatus === 'success'}
						<span class="text-emerald-300">Knockout picks saved.</span>
					{:else if saveStatus === 'error'}
						<span class="text-rose-300">{saveError ?? 'Failed to save picks.'}</span>
					{:else}
						<span>{dirty ? 'Unsaved changes' : 'All picks saved'}</span>
					{/if}
				</div>

				{#if viewerCanSubmit}
					<button
						type="button"
						class="rounded-full border border-pink-500/60 bg-pink-500/20 px-6 py-2 text-sm font-semibold text-pink-100 transition hover:bg-pink-500/30 disabled:cursor-not-allowed disabled:opacity-40"
						disabled={!dirty || isSaving}
						onclick={saveKnockoutPicks}
					>
						{#if isSaving}Saving…{:else}Save Knockout Picks{/if}
					</button>
				{:else}
					<button
						type="button"
						class="cursor-not-allowed rounded-full border border-pink-500/40 bg-pink-500/10 px-6 py-2 text-sm font-semibold text-pink-100/70 opacity-60"
						disabled
						title="Sign in to participate"
					>
						Sign In To Submit Picks
					</button>
				{/if}
			</div>
		{:else}
			<p
				class="rounded-2xl border border-white/10 bg-slate-900/60 px-4 py-3 text-center text-sm text-slate-300"
			>
				Pickems for this tournament are locked.
			</p>
		{/if}
	</div>
{:else}
	<div
		class="rounded-3xl border border-slate-900/70 bg-slate-900/30 px-6 py-12 text-center text-slate-300"
	>
		<p class="text-xl font-semibold text-slate-100">Knockout bracket is not available.</p>
	</div>
{/if}
