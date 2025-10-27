<script lang="ts">
	import { get } from 'svelte/store';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
import { champions, championLoadscreen, resolveChampion } from '$lib/data/champions';
	import type {
		CrystalBallQuestionTemplate,
		CrystalBallSectionTemplate,
		SaveUserPickemsInput,
		UserTournamentPickems
	} from '$lib/types/pickems';
	import type { PickemStanding } from '$lib/server/mongo/users-repository';

	import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
	import CrystalSection from '$lib/components/pickems/CrystalSection.svelte';
	import StandingsTable from '$lib/components/pickems/StandingsTable.svelte';
	import QuestionModal from '$lib/components/pickems/QuestionModal.svelte';

import {
	buildSignature,
	buildInitialCrystalAnswers,
	getQuestionSummary as _getQuestionSummary,
	readOptions,
	hasSelections as _hasSelections,
	getQuestionThumbnail,
	type CrystalAnswerState
} from '$lib/utils/pickems';

	type TournamentInfo = NonNullable<PageData['tournaments']>[number];
	type Picker = 'champion' | 'player' | 'team' | 'options' | null;

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

	const tournaments = $derived((data?.tournaments ?? []) as TournamentInfo[]);
	const collectionId = $derived(data.collectionId);
	const canEdit = $derived(Boolean(data.viewer));
	const templateState = $derived(data.template);

let resolvedPickems = $state<UserTournamentPickems | null>(null);
let resolvedPickemsFingerprint = $state<string | null>(null);
	let selectedTournamentId = $state<string | null>(null);
	const standings = $derived((data.standings ?? []) as PickemStanding[]);
	let crystalAnswers = $state<Record<string, CrystalAnswerState>>({});
let crystalVersion = $state(1);
let isSaving = $state(false);
let saveError = $state<string | null>(null);
let currentSignature = $state('');
let activeQuestion = $state<CrystalBallQuestionTemplate | null>(null);
let modalAnswer = $state<CrystalAnswerState>({ answerIds: [], customAnswer: null });
let picker = $state<Picker>(null);
let saveTimer: ReturnType<typeof setTimeout> | null = null;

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

	$effect(() => {
		const signature = buildSignature(selectedTournamentId, templateState, resolvedPickems);
		if (signature !== currentSignature) {
			currentSignature = signature;
			initializeState(resolvedPickems);
		}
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
		const current = crystalAnswers[questionId] ?? { answerIds: [], customAnswer: null };
		const updated = updater({ ...current });
		if (typeof window !== 'undefined') {
			//console.log('[pickems] setCrystalAnswer', { questionId, current, updated });
		}
		crystalAnswers = { ...crystalAnswers, [questionId]: updated };
		saveError = null;
	}

	// Adapters to the utils that need current state:
	const getQuestionSummary = (q: CrystalBallQuestionTemplate) => {
		const state = crystalAnswers[q.questionId];
		if (!state) {
			return 'No prediction yet';
		}

		if (pickerForQuestion(q) === 'champion' && state.answerIds?.length) {
			const championId = state.answerIds[0];
			const champion = championId ? resolveChampion(championId) : null;
			const summary = champion?.displayName ?? championId ?? 'No prediction yet';
			if (typeof window !== 'undefined') {
				//console.log('[pickems] summary (champion)', q.questionId, {
				//	championId,
				//	summary,
				//	state
				//});
			}
			return summary;
		}

		const summary = _getQuestionSummary(crystalAnswers, q);
		if (typeof window !== 'undefined') {
			//console.log('[pickems] summary', q.questionId, { summary, state });
		}
		return summary;
	};

	const hasSelections = $derived(_hasSelections(crystalAnswers));

	function defaultPickerForCategory(category?: string): Picker {
		if (category === 'players') return 'player';
		if (category === 'teams') return 'team';
		if (category === 'champions') return 'champion';
		return 'options';
	}

	function pickerForQuestion(question: CrystalBallQuestionTemplate): Picker {
		const metaPicker = (question.metadata as any)?.picker as Picker | undefined;
		return metaPicker ?? defaultPickerForCategory(question.category);
	}

	function getQuestionArtwork(question: CrystalBallQuestionTemplate): string | null {
		const state = crystalAnswers[question.questionId];
		const pickerType = pickerForQuestion(question);
		const base = getQuestionThumbnail(question);

		if (pickerType === 'champion' && state?.answerIds?.length) {
			const championId = state.answerIds[0];
			if (championId) {
				const url = championLoadscreen(championId);
				/*console.log('[pickems] artwork', {
					questionId: question.questionId,
					championId,
					url
				});*/
				return url
			}
		}

		/*console.log('[pickems] artwork', {
			questionId: question.questionId,
			state,
			url: base ?? null
		});*/
		return base ?? null;
	}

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

	function persistModalAnswer(question: CrystalBallQuestionTemplate, value: CrystalAnswerState) {
		if (typeof window !== 'undefined') {
			/*console.log('[pickems] persistModalAnswer', {
				questionId: question.questionId,
				value
			});*/
		}

		setCrystalAnswer(question.questionId, () => ({
			answerIds: [...(value.answerIds ?? [])],
			customAnswer:
				value.customAnswer !== undefined && value.customAnswer !== null
					? value.customAnswer
					: null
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

<section class="space-y-8">
	<PickemsHeader
		selectedTournamentName={selectedTournament?.name ?? null}
		{isSaving}
		{saveError}
	/>

	{#if tournaments.length === 0}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
		>
			No tournaments are attached to this collection yet. Add a tournament to enable Pick&#39;Ems.
		</div>
	{:else if !selectedTournamentId}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
		>
			Choose a tournament from the dropdown above to configure Pick&#39;Ems.
		</div>
	{:else if !templateState}
		<div
			class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
		>
			No Pick&#39;Ems template is available for this tournament yet. Create one to unlock the
			dashboard.
		</div>
	{:else}
		{#if !canEdit}
			<div
				class="rounded-xl border border-slate-900/70 bg-amber-500/10 px-6 py-4 text-sm text-amber-200"
			>
				Sign in with Discord to save your predictions. You can browse the template in read-only
				mode.
			</div>
		{/if}

		{#each crystalSections as section}
        <CrystalSection
            section={section}
            getQuestionSummary={getQuestionSummary}
            canEdit={canEdit}
            getQuestionArtwork={getQuestionArtwork}
            onOpenQuestion={openQuestion}
        />
		{/each}

		{#if standings.length}
			<StandingsTable {standings} />
		{:else}
			<div
				class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-5 text-sm text-slate-400"
			>
				No standings have been recorded yet. Once admins award points, the leaderboard will refresh
				automatically.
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
		picker={picker}
		championCatalog={champions}
	/>
{/if}

