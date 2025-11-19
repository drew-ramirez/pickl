<script lang="ts">
	import { get } from 'svelte/store';
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import { champions, championSplashCentered, resolveChampion } from '$lib/data/champions';
	import { getProfileIconUrl } from '$lib/utils/riot-assets';
	import type {
		CrystalBallQuestionTemplate,
		CrystalBallSectionTemplate,
		PickEmTemplateDocument,
		SaveUserPickemsInput,
		UserTournamentPickems
	} from '$lib/types/pickems';
	import type { PickemStanding } from '$lib/server/mongo/users-repository';

	import {
		PickemsHeader,
		CrystalSection,
		QuestionModal,
		StandingsTable
	} from '$lib/components/pickems';

	import {
		buildSignature,
		buildInitialCrystalAnswers,
		getQuestionSummary as _getQuestionSummary,
		readOptions,
		hasSelections as _hasSelections,
		getQuestionThumbnail,
		buildPlayerCatalogFromTournament,
		buildTeamCatalogFromTournament,
		type CrystalAnswerState
	} from '$lib/utils/pickems';

	type TournamentInfo = NonNullable<PageData['tournaments']>[number];
	type Picker = 'champion' | 'player' | 'team' | 'options' | null;
	type PlayerCatalogEntry = [string, { gameName: string; profileIconId: number }];
	type TeamCatalogEntry = { id: string; name: string; logo: string };

	type NavLink = { label: string; href: string; active: boolean };

	const navRoutes = [
		{ label: 'Crystal Ball', segment: 'crystalball' },
		{ label: 'Knockouts', segment: 'knockouts' },
		{ label: 'Leaderboard', segment: 'leaderboard' }
	];
	const navSegments = navRoutes.map((item) => item.segment);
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

	// props
	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

	// derived top-level values
	const tournaments = $derived((data?.tournaments ?? []) as TournamentInfo[]);
	const collectionId = $derived(data.collectionId);
	const viewerCanSubmit = $derived(Boolean(data.viewer));
	const templateSignature = (input: PickEmTemplateDocument | null | undefined) =>
		input
			? `${input.collectionId}|${input.tournamentId}|${input.revision}|${input.updatedAt ?? ''}|${
					input.autoCloseAt ?? ''
				}`
			: 'none';
	let templateState = $state<PickEmTemplateDocument | null>(null);
	let templateSignatureState = $state<string>('');
	const normalizeStatus = (status?: string | null) =>
		status === 'processing' ? 'processing' : status === 'processed' || status === 'completed' ? 'processed' : 'open';
	let computationStatus = $state<'open' | 'processing' | 'processed'>(
		normalizeStatus(data.template?.computationStatus)
	);
	let computationCompletedAt = $state<string | null>(data.template?.computationCompletedAt ?? null);

	// keep in sync with incoming page data
	$effect(() => {
		const incoming = (data.template ?? null) as PickEmTemplateDocument | null;
		templateState = incoming;
		templateSignatureState = templateSignature(incoming);
		computationStatus = normalizeStatus(incoming?.computationStatus);
		computationCompletedAt = incoming?.computationCompletedAt ?? null;
	});

	let now = $state(Date.now());
	const standings = $derived((data.standings ?? []) as PickemStanding[]);

	const autoCloseAt = $derived(templateState?.autoCloseAt ?? null);
	const closeTimestamp = $derived(autoCloseAt ? new Date(autoCloseAt).getTime() : null);
	const lockedAtLabel = $derived(autoCloseAt ? new Date(autoCloseAt).toLocaleString() : null);
	const isPickemsLocked = $derived(closeTimestamp !== null ? now >= closeTimestamp : false);
	const canEdit = $derived(viewerCanSubmit && !isPickemsLocked);

	$effect(() => {
		const nextSignature = templateSignature(data.template ?? null);
		if (nextSignature !== templateSignatureState) {
			templateState = data.template ?? null;
			templateSignatureState = nextSignature;
			computationStatus = normalizeStatus((data.template ?? null)?.computationStatus);
			computationCompletedAt = (data.template ?? null)?.computationCompletedAt ?? null;
		}
	});

	// local owned state
	let resolvedPickems = $state<UserTournamentPickems | null>(null);
	let resolvedPickemsFingerprint = $state<string | null>(null);
	let selectedTournamentId = $state<string | null>(null);
	let crystalAnswers = $state<Record<string, CrystalAnswerState>>({});
	let crystalVersion = $state(1);
	let isSaving = $state(false);
	let saveError = $state<string | null>(null);
	let currentSignature = $state('');
	let activeQuestion = $state<CrystalBallQuestionTemplate | null>(null);
	let modalAnswer = $state<CrystalAnswerState>({ answerIds: [], customAnswer: null });
	let picker = $state<Picker>(null);
	let saveTimer: ReturnType<typeof setTimeout> | null = null;
	let playerCatalog = $state<PlayerCatalogEntry[]>([]);
	let teamCatalog = $state<TeamCatalogEntry[]>([]);

	onMount(() => {
		const tick = setInterval(() => {
			now = Date.now();
		}, 1000);

		const onSettingsUpdated = (event: Event) => {
			const detail = (event as CustomEvent<{ autoCloseAt: string | null }>).detail;
			if (!detail) return;
			const nextClose = detail.autoCloseAt ?? null;
			if (templateState) {
				templateState = { ...templateState, autoCloseAt: nextClose };
				templateSignatureState = templateSignature(templateState);
			}
		};

		const onStatusUpdated = (event: Event) => {
			const detail = (event as CustomEvent<{
				collectionId: string;
				tournamentId: string | null;
				status: 'open' | 'processing' | 'processed';
				computedAt?: string | null;
			}>).detail;
			if (!detail) return;
			if (detail.tournamentId !== selectedTournamentId) return;
			computationStatus = normalizeStatus(detail.status);
			if ('computedAt' in detail) {
				computationCompletedAt = detail.computedAt ?? computationCompletedAt;
			}
		};

		window.addEventListener('pickems:settings-updated', onSettingsUpdated as EventListener);
		window.addEventListener('pickems:status-updated', onStatusUpdated as EventListener);

		return () => {
			clearInterval(tick);
			window.removeEventListener('pickems:settings-updated', onSettingsUpdated as EventListener);
			window.removeEventListener('pickems:status-updated', onStatusUpdated as EventListener);
		};
	});

	$effect(() => {
		if (isPickemsLocked && saveTimer) {
			clearTimeout(saveTimer);
			saveTimer = null;
		}
		if (isPickemsLocked && activeQuestion) {
			closeModal();
		}
	});

	// sections and selected tournament
	const crystalSections = $derived(
		(templateState?.crystalBall?.sections ?? []) as CrystalBallSectionTemplate[]
	);
	const selectedTournament = $derived(
		selectedTournamentId
			? (tournaments.find((t) => t.tournamentId === selectedTournamentId) ?? null)
			: null
	);

	// keep incoming data mirrored into local owned state
	$effect(() => {
		const base = data.userPickems ?? null;
		const nextFingerprint = base
			? `${base.tournamentId ?? ''}|${base.crystalBall?.version ?? 0}|${JSON.stringify(
					base.crystalBall?.answers ?? []
				)}`
			: null;

		if (resolvedPickemsFingerprint !== nextFingerprint) {
			resolvedPickems = base;
			resolvedPickemsFingerprint = nextFingerprint;
		}

		const nextSelected = data.selectedTournamentId ?? null;
		if (selectedTournamentId !== nextSelected) selectedTournamentId = nextSelected;

		const nextVersion = templateState?.revision ?? resolvedPickems?.crystalBall?.version ?? 1;
		if (crystalVersion !== nextVersion) crystalVersion = nextVersion;
	});

	// rebuild my local state when the signature of inputs changes
	$effect(() => {
		const signature = buildSignature(selectedTournamentId, templateState, resolvedPickems);
		if (signature !== currentSignature) {
			currentSignature = signature;
			initializeState(resolvedPickems);
		}
	});

	// keep tournament roster in sync for player pickers
	$effect(() => {
		playerCatalog = buildPlayerCatalogFromTournament(selectedTournament);
		teamCatalog = buildTeamCatalogFromTournament(selectedTournament);
	});

	// init from template + saved picks
	function initializeState(picks: UserTournamentPickems | null) {
		activeQuestion = null;

		if (!templateState) {
			crystalAnswers = {};
			saveError = null;
			return;
		}

		crystalAnswers = buildInitialCrystalAnswers(crystalSections, picks);
		saveError = null;
	}

	// single setter for answers
	function setCrystalAnswer(
		questionId: string,
		updater: (state: CrystalAnswerState) => CrystalAnswerState
	) {
		if (!canEdit) return;
		const current = crystalAnswers[questionId] ?? { answerIds: [], customAnswer: null };
		const updated = updater({ ...current });
		crystalAnswers = { ...crystalAnswers, [questionId]: updated };
		saveError = null;
	}

	// summary string adapter
	const getQuestionSummary = (q: CrystalBallQuestionTemplate) => {
		const state = crystalAnswers[q.questionId];
		if (!state) return 'No prediction yet';

		if (pickerForQuestion(q) === 'champion' && state.answerIds?.length) {
			const championId = state.answerIds[0];
			const champion = championId ? resolveChampion(championId) : null;
			return champion?.displayName ?? championId ?? 'No prediction yet';
		}

		return _getQuestionSummary(crystalAnswers, q);
	};

	const hasSelections = $derived(_hasSelections(crystalAnswers));

	// picker helpers
	function defaultPickerForCategory(category?: string): Picker {
		if (!category) return 'options';
		const c = category.toLowerCase();
		if (c === 'players') return 'player';
		if (c === 'teams') return 'team';
		if (c === 'champions') return 'champion';
		return 'options';
	}
	function pickerForQuestion(question: CrystalBallQuestionTemplate): Picker {
		const metaPicker = (question.metadata as any)?.picker as Picker | undefined;
		return metaPicker ?? defaultPickerForCategory(question.category);
	}

	// compute a single artwork url for a question
	function getQuestionArtwork(question: CrystalBallQuestionTemplate): string | null {
		const state = crystalAnswers[question.questionId];
		const pickerType = pickerForQuestion(question);
		const base = getQuestionThumbnail(question);

		if (pickerType === 'champion' && state?.answerIds?.length) {
			const championId = state.answerIds[0];
			const url = championId ? championSplashCentered(championId) : null;
			return url ?? base ?? null;
		}

		if (pickerType === 'player' && state?.answerIds?.length) {
			const selectedId = state.answerIds[0];
			const entry = playerCatalog.find(([id]) => id === selectedId);
			if (entry) {
				const iconUrl = getProfileIconUrl(entry[1].profileIconId);
				return iconUrl ?? base ?? null;
			}
		}

		if (pickerType === 'team' && state?.answerIds?.length) {
			const selectedTeamId = state.answerIds[0];
			const entry = teamCatalog.find((team) => team.id === selectedTeamId);
			if (entry?.logo) {
				return entry.logo;
			}
		}

		return base ?? null;
	}

	// modal open/close
	function openQuestion(question: CrystalBallQuestionTemplate) {
		if (!canEdit) return;
		picker = pickerForQuestion(question);
		activeQuestion = question;

		// seed modal state from existing answers
		const current = crystalAnswers[question.questionId] ?? { answerIds: [], customAnswer: null };
		modalAnswer = {
			answerIds: [...(current.answerIds ?? [])],
			customAnswer: current.customAnswer ?? null
		};
	}
	function closeModal() {
		activeQuestion = null;
		picker = null;
		modalAnswer = { answerIds: [], customAnswer: null };
	}

	// modal persistence
	function persistModalAnswer(question: CrystalBallQuestionTemplate, value: CrystalAnswerState) {
		setCrystalAnswer(question.questionId, () => ({
			answerIds: [...(value.answerIds ?? [])],
			customAnswer:
				value.customAnswer !== undefined && value.customAnswer !== null ? value.customAnswer : null
		}));
		queueAutoSave();
	}

	// autosave
	function queueAutoSave() {
		if (!canEdit || !templateState || !selectedTournamentId) return;
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(() => {
			saveTimer = null;
			void runAutoSave();
		}, 400);
	}
	async function runAutoSave() {
		if (!templateState || !selectedTournamentId || !canEdit) return;

		isSaving = true;
		try {
			const payload = buildPayload();
			const response = await fetch('/api/pickems', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			if (!response.ok) {
				const body = await response.json().catch(() => ({}));
				throw new Error(body?.error ?? 'Failed to save picks.');
			}

			const body = (await response.json()) as { pickems: UserTournamentPickems | null };
			resolvedPickems = body.pickems ?? null;
			resolvedPickemsFingerprint = body.pickems
				? `${body.pickems.tournamentId ?? ''}|${body.pickems.crystalBall?.version ?? 0}|${JSON.stringify(
						body.pickems.crystalBall?.answers ?? []
					)}`
				: null;
			saveError = null;
		} catch (error) {
			saveError = error instanceof Error ? error.message : 'Unable to save picks.';
		} finally {
			isSaving = false;
		}
	}

	// modal interactions
	function toggleModalOption(optionId: string) {
		if (!activeQuestion) return;
		const current = modalAnswer.answerIds ?? [];
		let next: CrystalAnswerState;

		if (activeQuestion.answerFormat === 'single-choice') {
			next = { ...modalAnswer, answerIds: [optionId] };
		} else {
			next = current.includes(optionId)
				? { ...modalAnswer, answerIds: current.filter((id) => id !== optionId) }
				: { ...modalAnswer, answerIds: [...current, optionId] };
		}

		modalAnswer = next;
		persistModalAnswer(activeQuestion, next);
	}
	function updateModalCustomAnswer(value: string) {
		if (!activeQuestion) return;
		const trimmed = value.trim();
		let next: CrystalAnswerState;

		if (activeQuestion.answerFormat === 'numeric') {
			const numericValue = trimmed.length ? Number(trimmed) : null;
			next = {
				...modalAnswer,
				customAnswer: numericValue !== null && Number.isFinite(numericValue) ? numericValue : null
			};
		} else {
			next = { ...modalAnswer, customAnswer: trimmed.length ? trimmed : null };
		}

		modalAnswer = next;
		persistModalAnswer(activeQuestion, next);
	}

	// payload builder
	function buildPayload(): SaveUserPickemsInput {
		const answers = Object.entries(crystalAnswers)
			.map(([questionId, state]) => ({
				questionId,
				answerIds: (state.answerIds ?? []).filter((id) => id.trim().length > 0),
				customAnswer:
					state.customAnswer !== null && state.customAnswer !== undefined
						? state.customAnswer
						: null
			}))
			.filter(
				(entry) =>
					entry.answerIds.length > 0 ||
					(entry.customAnswer !== null &&
						entry.customAnswer !== undefined &&
						`${entry.customAnswer}`.length > 0)
			);

		return {
			collectionId,
			tournamentId: selectedTournamentId ?? '',
			crystalBall: templateState?.crystalBall
				? { version: crystalVersion ?? templateState.revision ?? 1, answers }
				: undefined
		};
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') {
			event.preventDefault();
			closeModal();
		}
	}}
/>

<PickemsHeader
	selectedTournamentName={selectedTournament?.name ?? null}
	{isSaving}
	{saveError}
	closeAt={autoCloseAt}
	locked={isPickemsLocked}
	{navLinks}
	computationStatus={computationStatus}
	computationCompletedAt={computationCompletedAt}
/>

<section class="space-y-8">
	{#if tournaments.length === 0}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
		>
			no tournaments are attached to this collection yet. add a tournament to enable pick'ems.
		</div>
	{:else if !selectedTournamentId}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
		>
			choose a tournament from the dropdown above to configure pick'ems.
		</div>
	{:else if !templateState}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
		>
			no pick'ems template is available for this tournament yet. create one to unlock the dashboard.
		</div>
	{:else}
		{#if isPickemsLocked}
			<div
				class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-6 py-4 text-sm text-rose-200"
			>
				Pick'Em submissions are locked
				{#if lockedAtLabel}
					<span> as of {lockedAtLabel}</span>
				{/if}
				.
			</div>
		{/if}

		{#if !viewerCanSubmit}
			<div
				class="rounded-xl border border-slate-900/70 bg-amber-500/10 px-6 py-4 text-sm text-amber-200"
			>
				Sign in to participate in Pick'ems and submit your predictions!
			</div>
		{/if}

		{#each crystalSections as section}
			<CrystalSection
				{section}
				{getQuestionSummary}
				{canEdit}
				disabledLabel={viewerCanSubmit ? 'Picks locked' : "Sign in to join Pick'ems"}
				{getQuestionArtwork}
				onOpenQuestion={openQuestion}
			/>
		{/each}

		{#if standings.length}
			<StandingsTable {standings} />
		{:else}
			<div
				class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-5 text-sm text-slate-400"
			>
				no standings have been recorded yet.
			</div>
		{/if}
	{/if}
</section>

{#if activeQuestion}
	<QuestionModal
		{activeQuestion}
		{modalAnswer}
		{readOptions}
		{toggleModalOption}
		{closeModal}
		{picker}
		championCatalog={champions}
		{playerCatalog}
		{teamCatalog}
	/>
{/if}
