<script lang="ts">
	import { get } from 'svelte/store';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import type {
		CrystalBallQuestionTemplate,
		CrystalBallSectionTemplate,
		SaveUserPickemsInput,
		UserTournamentPickems
	} from '$lib/types/pickems';
	import type { PickemStanding } from '$lib/server/mongo/users-repository';

	interface CrystalAnswerState {
		answerIds: string[];
		customAnswer?: string | number | null;
	}

	type GenericOption = { id: string; label: string; imageUrl?: string | null };
	type TournamentInfo = NonNullable<PageData['tournaments']>[number];

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

const tournaments = $derived((data?.tournaments ?? []) as TournamentInfo[]);
const collectionId = $derived(data.collectionId);
const canEdit = $derived(Boolean(data.viewer));
const templateState = $derived(data.template);

let resolvedPickems = $state<UserTournamentPickems | null>(null);
let selectedTournamentId = $state<string | null>(null);
const standings = $derived((data.standings ?? []) as PickemStanding[]);
let crystalAnswers = $state<Record<string, CrystalAnswerState>>({});
let crystalVersion = $state(1);
let dirty = $state(false);
let isSaving = $state(false);
let saveError = $state<string | null>(null);
let saveSuccess = $state(false);
let currentSignature = $state('');
let activeQuestion = $state<CrystalBallQuestionTemplate | null>(null);
let modalAnswer = $state<CrystalAnswerState>({ answerIds: [], customAnswer: null });
let modalError = $state<string | null>(null);
let pendingSaveSuccess = false;

	const crystalSections = $derived(
		(templateState?.crystalBall?.sections ?? []) as CrystalBallSectionTemplate[]
	);
	const selectedTournament = $derived(
		selectedTournamentId
			? (tournaments.find((entry) => entry.tournamentId === selectedTournamentId) ?? null)
			: null
	);

	$effect(() => {
		const base = data.userPickems ?? null;
		if (resolvedPickems !== base) {
			resolvedPickems = base;
		}

		const nextSelected = data.selectedTournamentId ?? null;
		if (selectedTournamentId !== nextSelected) {
			selectedTournamentId = nextSelected;
		}

		const nextVersion = templateState?.revision ?? resolvedPickems?.crystalBall?.version ?? 1;
		if (crystalVersion !== nextVersion) {
			crystalVersion = nextVersion;
		}
	});

	$effect(() => {
		const signature = buildSignature(selectedTournamentId, templateState, resolvedPickems);
		if (signature !== currentSignature) {
			currentSignature = signature;
			initializeState(resolvedPickems);
			if (pendingSaveSuccess) {
				saveSuccess = true;
				pendingSaveSuccess = false;
			} else {
				saveSuccess = false;
			}
		}
	});

	function buildSignature(
		tournamentId: string | null,
		template: typeof templateState,
		picks: UserTournamentPickems | null
	) {
		const revision = template?.revision ?? 0;
		const answersKey = JSON.stringify(picks?.crystalBall?.answers ?? []);
		return `${tournamentId ?? 'none'}|${revision}|${answersKey}`;
	}

	function initializeState(picks: UserTournamentPickems | null) {
		activeQuestion = null;
		modalError = null;

		if (!templateState) {
			crystalAnswers = {};
			dirty = false;
			saveError = null;
			return;
		}

		crystalAnswers = buildInitialCrystalAnswers(crystalSections, picks);
		dirty = false;
		saveError = null;
	}

	function buildInitialCrystalAnswers(
		sections: CrystalBallSectionTemplate[],
		picks: UserTournamentPickems | null
	): Record<string, CrystalAnswerState> {
		const state: Record<string, CrystalAnswerState> = {};
		const answers = picks?.crystalBall?.answers ?? [];
		for (const section of sections) {
			for (const question of section.questions ?? []) {
				const record = answers.find((answer) => answer.questionId === question.questionId);
				state[question.questionId] = {
					answerIds: record?.answerIds ?? [],
					customAnswer: record?.customAnswer ?? null
				};
			}
		}
		return state;
	}

	function markDirty() {
		dirty = true;
		saveError = null;
		saveSuccess = false;
	}

	function setCrystalAnswer(
		questionId: string,
		updater: (state: CrystalAnswerState) => CrystalAnswerState
	) {
		const current = crystalAnswers[questionId] ?? { answerIds: [], customAnswer: null };
		crystalAnswers = {
			...crystalAnswers,
			[questionId]: updater({ ...current })
		};
		markDirty();
	}

	function getOptionLabel(question: CrystalBallQuestionTemplate, optionId: string): string {
		const option = question.options?.find((entry) => entry.optionId === optionId);
		return option?.label ?? optionId;
	}

	function getQuestionSummary(question: CrystalBallQuestionTemplate): string {
		const state = crystalAnswers[question.questionId];
		if (!state) return 'No prediction yet';

		if (question.answerFormat === 'single-choice') {
			if (!state.answerIds.length) return 'No prediction yet';
			return getOptionLabel(question, state.answerIds[0]);
		}

		if (state.customAnswer !== null && state.customAnswer !== undefined) {
			return String(state.customAnswer);
		}

		if (state.answerIds.length) {
			return state.answerIds.map((id) => getOptionLabel(question, id)).join(', ');
		}

		return 'No prediction yet';
	}

	function readOptions(question: CrystalBallQuestionTemplate): GenericOption[] {
		if (!question.options || !question.options.length) return [];
		return question.options.map((option) => ({
			id: option.optionId,
			label: option.label,
			imageUrl: option.metadata?.imageUrl as string | undefined
		}));
	}

	function getQuestionThumbnail(question: CrystalBallQuestionTemplate): string | null {
		const thumbnail = (question.metadata as Record<string, unknown> | undefined)?.thumbnail;
		return typeof thumbnail === 'string' ? thumbnail : null;
	}

	function openQuestion(question: CrystalBallQuestionTemplate) {
		if (!canEdit) return;
		activeQuestion = question;
		const current = crystalAnswers[question.questionId] ?? { answerIds: [], customAnswer: null };
		modalAnswer = {
			answerIds: [...(current.answerIds ?? [])],
			customAnswer: current.customAnswer ?? null
		};
		modalError = null;
	}

	function closeModal() {
		activeQuestion = null;
		modalAnswer = { answerIds: [], customAnswer: null };
		modalError = null;
	}

	function toggleModalOption(optionId: string) {
		if (!activeQuestion) return;
		const current = modalAnswer.answerIds ?? [];

		if (activeQuestion.answerFormat === 'single-choice') {
			modalAnswer = {
				...modalAnswer,
				answerIds: current.includes(optionId) ? [] : [optionId]
			};
			return;
		}

		if (current.includes(optionId)) {
			modalAnswer = {
				...modalAnswer,
				answerIds: current.filter((id) => id !== optionId)
			};
		} else {
			modalAnswer = {
				...modalAnswer,
				answerIds: [...current, optionId]
			};
		}
	}

	function updateModalCustomAnswer(value: string) {
		if (!activeQuestion) return;
		const trimmed = value.trim();

		if (activeQuestion.answerFormat === 'numeric') {
			const numericValue = trimmed.length ? Number(trimmed) : null;
			modalAnswer = {
				...modalAnswer,
				customAnswer: numericValue !== null && Number.isFinite(numericValue) ? numericValue : null
			};
		} else {
			modalAnswer = {
				...modalAnswer,
				customAnswer: trimmed.length ? trimmed : null
			};
		}
	}

	function clearModalSelection() {
		modalAnswer = { answerIds: [], customAnswer: null };
		modalError = null;
	}

	function modalMeetsRequirements(question: CrystalBallQuestionTemplate): boolean {
		const selections = modalAnswer.answerIds ?? [];
		const minSelections = question.minSelections ?? 0;
		const maxSelections =
			question.maxSelections ??
			(question.answerFormat === 'single-choice' ? 1 : Number.POSITIVE_INFINITY);

		if (selections.length < minSelections) return false;
		if (selections.length > maxSelections) return false;

		if (!selections.length && question.allowCustomAnswer) {
			return modalAnswer.customAnswer !== null && modalAnswer.customAnswer !== undefined;
		}

		if (!selections.length && !question.allowCustomAnswer) {
			return modalAnswer.customAnswer !== null && modalAnswer.customAnswer !== undefined;
		}

		return (
			selections.length > 0 ||
			modalAnswer.customAnswer !== null ||
			modalAnswer.customAnswer !== undefined
		);
	}

	function confirmModalSelection() {
		if (!activeQuestion) return;
		const question = activeQuestion;

		if (!modalMeetsRequirements(question)) {
			modalError = 'Please complete your selection before saving.';
			return;
		}

		setCrystalAnswer(question.questionId, () => ({
			answerIds: [...(modalAnswer.answerIds ?? [])],
			customAnswer:
				modalAnswer.customAnswer !== undefined && modalAnswer.customAnswer !== null
					? modalAnswer.customAnswer
					: null
		}));

		closeModal();
	}

	const gotoTournament = async (tournamentId: string | null) => {
		selectedTournamentId = tournamentId;
		const current = get(page);
		const searchParams = new URLSearchParams(current.url.search);

		if (tournamentId) {
			searchParams.set('tournamentId', tournamentId);
		} else {
			searchParams.delete('tournamentId');
		}

		const query = searchParams.toString();
		const target = `${current.url.pathname}${query.length ? `?${query}` : ''}`;
		await goto(target, { replaceState: true });
	};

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
				? {
						version: crystalVersion ?? templateState.revision ?? 1,
						answers
					}
				: undefined
		};
	}

	async function handleSave() {
		if (!templateState || !selectedTournamentId || !canEdit) return;

		isSaving = true;
		saveError = null;
		saveSuccess = false;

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
			pendingSaveSuccess = true;
			dirty = false;
			saveSuccess = true;
		} catch (error) {
			saveError = error instanceof Error ? error.message : 'Unable to save picks.';
		} finally {
			isSaving = false;
		}
	}

	function hasSelections(): boolean {
		return Object.values(crystalAnswers).some((state) => {
			const hasOptions = Boolean(state.answerIds?.length);
			const hasCustom = state.customAnswer !== null && state.customAnswer !== undefined;
			return hasOptions || hasCustom;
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

<section class="space-y-8">
	<header
		class="flex flex-col gap-4 border-b border-slate-900/60 pb-4 md:flex-row md:items-end md:justify-between"
	>
		<div class="space-y-2">
			<h2 class="text-2xl font-semibold text-slate-100">Pick&#39;Ems</h2>
			<p class="text-sm text-slate-400">
				{#if selectedTournament}
					Submit your predictions for {selectedTournament.name}. Changes are saved per collection
					and tournament.
				{:else}
					Select a tournament to start submitting your predictions.
				{/if}
			</p>
		</div>
		<div class="flex flex-col gap-3 md:flex-row md:items-center">
			<label class="flex flex-col text-xs tracking-wide text-slate-500 uppercase">
				<span class="mb-1">Tournament</span>
				<select
					class="min-w-[14rem] rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200"
					onchange={(event) => gotoTournament(event.currentTarget.value || null)}
					disabled={tournaments.length === 0}
					value={selectedTournamentId ?? ''}
				>
					{#if tournaments.length === 0}
						<option value="">No tournaments available</option>
					{:else}
						{#each tournaments as tournament}
							<option value={tournament.tournamentId}>{tournament.name}</option>
						{/each}
					{/if}
				</select>
			</label>
			<div class="flex flex-col items-start gap-2 md:items-end">
				<button
					class="rounded-md border border-emerald-500/50 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/40 disabled:text-slate-500"
					type="button"
					onclick={handleSave}
					disabled={!canEdit || !templateState || !selectedTournamentId || isSaving || !dirty}
				>
					{#if isSaving}
						Saving...
					{:else if saveSuccess && !dirty}
						Saved
					{:else}
						Save Picks
					{/if}
				</button>
				<div class="flex items-center gap-2 text-xs text-slate-500">
					{#if saveError}
						<span class="rounded-full bg-red-500/10 px-2 py-0.5 text-red-300">{saveError}</span>
					{:else if saveSuccess && !dirty}
						<span class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-300"
							>Picks saved</span
						>
					{:else if dirty}
						<span class="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-200"
							>Unsaved changes</span
						>
					{:else if hasSelections()}
						<span class="rounded-full bg-slate-800/70 px-2 py-0.5 text-slate-400"
							>All changes saved</span
						>
					{:else}
						<span class="rounded-full bg-slate-800/70 px-2 py-0.5 text-slate-400"
							>No predictions yet</span
						>
					{/if}
				</div>
			</div>
		</div>
	</header>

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
			<section class="space-y-5">
				<header>
					<h3 class="text-xl font-semibold text-slate-100">{section.title}</h3>
					{#if section.description}
						<p class="text-sm text-slate-400">{section.description}</p>
					{/if}
				</header>
				<div class="grid gap-6 lg:grid-cols-5">
					{#each section.questions ?? [] as question}
						<div
							class="flex flex-col gap-4 rounded-2xl border border-slate-900/70 bg-slate-900/40 p-6 shadow-[0_12px_35px_rgba(10,12,28,0.45)]"
						>
							<div
								class="relative h-36 overflow-hidden rounded-xl bg-gradient-to-br from-slate-800/60 via-slate-900/60 to-slate-950/80"
							>
								{#if getQuestionThumbnail(question)}
									<img
										src={getQuestionThumbnail(question)}
										alt=""
										class="h-full w-full object-cover opacity-80"
										loading="lazy"
										decoding="async"
									/>
								{/if}
								<div
									class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent"
								></div>
							</div>
							<div class="space-y-3">
								<div class="space-y-1">
									<p class="text-sm font-semibold text-slate-100">{question.prompt}</p>
									{#if question.subtitle}
										<p class="text-xs text-slate-500">{question.subtitle}</p>
									{/if}
								</div>
								<div class="flex items-center gap-2 text-xs text-slate-400">
									<span
										class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-emerald-200"
										>{question.points ?? 0} pts</span
									>
									<span class="rounded-full border border-slate-800/70 bg-slate-900/60 px-3 py-1"
										>{getQuestionSummary(question)}</span
									>
								</div>
								<button
									type="button"
									class="inline-flex items-center justify-center rounded-md border border-indigo-500/50 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-100 transition hover:border-indigo-400 hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/40 disabled:text-slate-500"
									onclick={() => openQuestion(question)}
									disabled={!canEdit}
								>
									{canEdit ? 'Make selection' : 'Sign in to pick'}
								</button>
							</div>
						</div>
					{/each}
				</div>
			</section>
		{/each}

		{#if standings.length}
			<section class="space-y-4">
				<header class="space-y-1">
					<h3 class="text-xl font-semibold text-slate-100">Pick&#39;Em Standings</h3>
					<p class="text-sm text-slate-400">
						Scores reflect awarded points across crystal ball entries. Updates refresh when admins
						grade predictions.
					</p>
				</header>
				<div class="overflow-x-auto rounded-xl border border-slate-900/70 bg-slate-900/30">
					<table class="min-w-full divide-y divide-slate-900/60 text-sm">
						<thead class="bg-slate-950/60 text-xs tracking-wide text-slate-500 uppercase">
							<tr>
								<th class="px-4 py-3 text-left">Rank</th>
								<th class="px-4 py-3 text-left">Player</th>
								<th class="px-4 py-3 text-left">Total</th>
								<th class="px-4 py-3 text-left">Crystal</th>
								<th class="px-4 py-3 text-left">Stage</th>
								<th class="px-4 py-3 text-left">Answers</th>
								<th class="px-4 py-3 text-left">Stage Picks</th>
								<th class="px-4 py-3 text-left">Last Updated</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-slate-900/50 bg-slate-950/30">
							{#each standings as entry, index}
								<tr class="hover:bg-slate-900/40">
									<th class="px-4 py-3 text-left font-medium text-slate-200">#{index + 1}</th>
									<td class="px-4 py-3 text-slate-300">
										<div class="flex flex-col">
											<span class="font-semibold text-slate-100">{entry.displayName}</span>
											<span class="text-xs text-slate-500">@{entry.username}</span>
										</div>
									</td>
									<td class="px-4 py-3 text-slate-300">{entry.totalPoints}</td>
									<td class="px-4 py-3 text-slate-300">{entry.crystalPoints}</td>
									<td class="px-4 py-3 text-slate-300">{entry.stagePoints}</td>
									<td class="px-4 py-3 text-slate-300">{entry.answersSubmitted}</td>
									<td class="px-4 py-3 text-slate-300">{entry.stagePicksSubmitted}</td>
									<td class="px-4 py-3 text-slate-300"
										>{entry.lastUpdatedAt
											? new Date(entry.lastUpdatedAt).toLocaleString()
											: '--'}</td
									>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{:else if templateState}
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
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 px-4">
		<div
			class="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-[0_30px_70px_rgba(10,12,28,0.7)]"
		>
			<header class="space-y-2">
				<p class="text-xs tracking-[0.3em] text-slate-500 uppercase">Prediction</p>
				<h3 class="text-2xl font-semibold text-slate-100">{activeQuestion.prompt}</h3>
				{#if activeQuestion.subtitle}
					<p class="text-sm text-slate-400">{activeQuestion.subtitle}</p>
				{/if}
			</header>
			<div class="mt-4 space-y-6 text-sm">
				{#if activeQuestion.options && activeQuestion.options.length}
					<div class="space-y-3">
						<p class="text-xs tracking-wide text-slate-500 uppercase">Select an option</p>
						<div class="grid gap-3 sm:grid-cols-2">
							{#each readOptions(activeQuestion) as option}
								<button
									type="button"
									class={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition hover:border-indigo-400 hover:bg-indigo-500/15 ${
										modalAnswer.answerIds?.includes(option.id)
											? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-100'
											: 'border-slate-800/70 bg-slate-950 text-slate-200'
									}`}
									onclick={() => toggleModalOption(option.id)}
								>
									<span>{option.label}</span>
									{#if modalAnswer.answerIds?.includes(option.id)}
										<span class="text-xs tracking-wide text-emerald-300 uppercase">Selected</span>
									{/if}
								</button>
							{/each}
						</div>
					</div>
				{/if}

				{#if activeQuestion.allowCustomAnswer || activeQuestion.answerFormat === 'numeric' || activeQuestion.answerFormat === 'text'}
					<div class="space-y-2">
						<p class="text-xs tracking-wide text-slate-500 uppercase">
							{activeQuestion.answerFormat === 'numeric' ? 'Enter a number' : 'Custom prediction'}
						</p>
						<input
							type={activeQuestion.answerFormat === 'numeric' ? 'number' : 'text'}
							class="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/40 focus:outline-none"
							value={typeof modalAnswer.customAnswer === 'number'
								? (modalAnswer.customAnswer ?? '')
								: ((modalAnswer.customAnswer as string | null) ?? '')}
							oninput={(event) => updateModalCustomAnswer(event.currentTarget.value)}
							placeholder={activeQuestion.answerFormat === 'numeric'
								? 'Enter a number'
								: 'Type your answer'}
						/>
					</div>
				{/if}

				{#if modalError}
					<div
						class="rounded-lg border border-red-500/60 bg-red-500/10 px-3 py-2 text-sm text-red-200"
					>
						{modalError}
					</div>
				{/if}
			</div>

			<footer class="mt-6 flex flex-wrap justify-between gap-3">
				<button
					type="button"
					class="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
					onclick={clearModalSelection}
				>
					Clear selection
				</button>
				<div class="flex gap-2">
					<button
						type="button"
						class="rounded-md border border-slate-800 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
						onclick={closeModal}
					>
						Cancel
					</button>
					<button
						type="button"
						class="rounded-md border border-emerald-500/60 bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
						onclick={confirmModalSelection}
					>
						Save selection
					</button>
				</div>
			</footer>
		</div>
	</div>
{/if}
