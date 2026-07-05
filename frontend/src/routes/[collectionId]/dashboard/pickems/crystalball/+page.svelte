<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import { buildPickemsNavLinks, type PickemsNavLink } from '$lib/utils/pickems-nav';
	import { champions } from '$lib/data/champions';
	import type {
		CrystalBallQuestionTemplate,
		CrystalBallSectionTemplate,
		PickEmTemplateDocument,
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
		readOptions,
		buildPlayerCatalogFromTournament,
		buildTeamCatalogFromTournament,
		type CrystalAnswerState
	} from '$lib/utils/pickems';
	import {
		buildCrystalBallPayload,
		getCrystalQuestionArtwork,
		getCrystalQuestionSummary,
		pickemsFingerprint,
		pickerForQuestion,
		templateSignature,
		type Picker,
		type PlayerCatalogEntry,
		type TeamCatalogEntry
	} from './_components/crystalball-helpers';

	type TournamentInfo = NonNullable<PageData['tournaments']>[number];

	const pathname = $derived($page.url.pathname);
	const search = $derived($page.url.search ?? '');
	const navLinks = $derived<PickemsNavLink[]>(buildPickemsNavLinks(pathname, search));

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

	const tournaments = $derived((data?.tournaments ?? []) as TournamentInfo[]);
	const collectionId = $derived(data.collectionId);
	const viewerCanSubmit = $derived(Boolean(data.viewer));
	let templateState = $state<PickEmTemplateDocument | null>(null);
	let templateSignatureState = $state<string>('');

	$effect(() => {
		const incoming = (data.template ?? null) as PickEmTemplateDocument | null;
		templateState = incoming;
		templateSignatureState = templateSignature(incoming);
	});

	let now = $state(Date.now());
	const standings = $derived((data.standings ?? []) as PickemStanding[]);

	const autoCloseAt = $derived(templateState?.autoCloseAt ?? null);
	const closeTimestamp = $derived(autoCloseAt ? new Date(autoCloseAt).getTime() : null);
	const lockedAtLabel = $derived(autoCloseAt ? new Date(autoCloseAt).toLocaleString() : null);
	const isPickemsLocked = $derived(closeTimestamp !== null ? now >= closeTimestamp : false);
	const canEdit = $derived(viewerCanSubmit && !isPickemsLocked);
	const showSignInNotice = $derived(!viewerCanSubmit);
	const showLockedNotice = $derived(viewerCanSubmit && isPickemsLocked);

	$effect(() => {
		const nextSignature = templateSignature(data.template ?? null);
		if (nextSignature !== templateSignatureState) {
			templateState = data.template ?? null;
			templateSignatureState = nextSignature;
		}
	});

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

		window.addEventListener('pickems:settings-updated', onSettingsUpdated as EventListener);

		return () => {
			clearInterval(tick);
			window.removeEventListener('pickems:settings-updated', onSettingsUpdated as EventListener);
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

	const crystalSections = $derived(
		(templateState?.crystalBall?.sections ?? []) as CrystalBallSectionTemplate[]
	);
	const selectedTournament = $derived(
		selectedTournamentId
			? (tournaments.find((t) => t.tournamentId === selectedTournamentId) ?? null)
			: null
	);

	$effect(() => {
		const base = data.userPickems ?? null;
		const nextFingerprint = pickemsFingerprint(base);

		if (resolvedPickemsFingerprint !== nextFingerprint) {
			resolvedPickems = base;
			resolvedPickemsFingerprint = nextFingerprint;
		}

		const nextSelected = data.selectedTournamentId ?? null;
		if (selectedTournamentId !== nextSelected) selectedTournamentId = nextSelected;

		const nextVersion = templateState?.revision ?? resolvedPickems?.crystalBall?.version ?? 1;
		if (crystalVersion !== nextVersion) crystalVersion = nextVersion;
	});

	$effect(() => {
		const signature = buildSignature(selectedTournamentId, templateState, resolvedPickems);
		if (signature !== currentSignature) {
			currentSignature = signature;
			initializeState(resolvedPickems);
		}
	});

	$effect(() => {
		playerCatalog = buildPlayerCatalogFromTournament(selectedTournament);
		teamCatalog = buildTeamCatalogFromTournament(selectedTournament);
	});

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

	const getQuestionSummary = (question: CrystalBallQuestionTemplate) =>
		getCrystalQuestionSummary(crystalAnswers, question);

	const getQuestionArtwork = (question: CrystalBallQuestionTemplate) =>
		getCrystalQuestionArtwork({
			question,
			crystalAnswers,
			playerCatalog,
			teamCatalog
		});

	function openQuestion(question: CrystalBallQuestionTemplate) {
		if (!canEdit) return;
		picker = pickerForQuestion(question);
		activeQuestion = question;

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

	function persistModalAnswer(question: CrystalBallQuestionTemplate, value: CrystalAnswerState) {
		setCrystalAnswer(question.questionId, () => ({
			answerIds: [...(value.answerIds ?? [])],
			customAnswer:
				value.customAnswer !== undefined && value.customAnswer !== null ? value.customAnswer : null
		}));
		queueAutoSave();
	}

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
			resolvedPickemsFingerprint = pickemsFingerprint(body.pickems ?? null);
			saveError = null;
		} catch (error) {
			saveError = error instanceof Error ? error.message : 'Unable to save picks.';
		} finally {
			isSaving = false;
		}
	}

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

	function buildPayload() {
		return buildCrystalBallPayload({
			crystalAnswers,
			collectionId,
			selectedTournamentId,
			templateState,
			crystalVersion
		});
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

<PickemsHeader {isSaving} {saveError} closeAt={autoCloseAt} locked={isPickemsLocked} {navLinks} />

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
		{#if showLockedNotice}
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

		{#if showSignInNotice}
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
