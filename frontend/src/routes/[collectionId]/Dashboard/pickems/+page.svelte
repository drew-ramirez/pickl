<script lang="ts">
	import { get } from 'svelte/store';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import type { PageData } from './$types';
	import type {
		CrystalBallQuestionTemplate,
		CrystalBallSectionTemplate,
		StageBucketTemplate,
		StagePickTemplate,
		StageSlotTemplate,
		SaveUserPickemsInput,
		UserTournamentPickems
	} from '$lib/types/pickems';
	import type { PickemStanding } from '$lib/server/mongo/users-repository';

	interface CrystalAnswerState {
		answerIds: string[];
		customAnswer?: string | number | null;
	}

	type StageSelectionsState = Record<string, Record<string, Record<string, string[]>>>;
	type GenericOption = { id: string; label: string; imageUrl?: string | null };

	const props = $props<{ data: PageData }>();
	const data = $derived(props.data);

	type TournamentInfo = NonNullable<PageData['tournaments']>[number];
	type StoredCrystalAnswer = NonNullable<
		NonNullable<UserTournamentPickems['crystalBall']>['answers']
	>[number];
	type StoredStagePick = NonNullable<UserTournamentPickems['stages']>[number];
	type StoredStageBucketPick = StoredStagePick['picks'] extends (infer P)[] ? P : never;

	const tournaments = $derived((data?.tournaments ?? []) as TournamentInfo[]);
	type TemplateState = PageData['template'];
	type UserPickemsState = PageData['userPickems'];

	let collectionId = $state<string>('');
	let canEdit = $state(false);
	let templateState = $state<TemplateState>(null as TemplateState);
	let userPickemsState = $state<UserPickemsState>(null as UserPickemsState);
	let selectedTournamentId = $state<string | null>(null);
	let standings = $state<PickemStanding[]>([]);
	let crystalAnswers = $state<Record<string, CrystalAnswerState>>({});
	let stageSelections = $state<StageSelectionsState>({});
	let crystalVersion = $state(1);

	let dirty = $state(false);
	let isSaving = $state(false);
	let saveError = $state<string | null>(null);
	let saveSuccess = $state(false);
	let currentSignature = $state('');

	$effect(() => {
		collectionId = data.collectionId;
		canEdit = Boolean(data.viewer);
		templateState = data.template;
		userPickemsState = data.userPickems;
		selectedTournamentId = data.selectedTournamentId ?? null;
		standings = (data.standings ?? []) as PickemStanding[];
		crystalVersion = userPickemsState?.crystalBall?.version ?? templateState?.revision ?? 1;
	});

	const crystalSections = $derived(
		(templateState?.crystalBall?.sections ?? []) as CrystalBallSectionTemplate[]
	);
	const stages = $derived((templateState?.stages ?? []) as StagePickTemplate[]);
	const selectedTournament = $derived(
		selectedTournamentId
			? (tournaments.find((entry) => entry.tournamentId === selectedTournamentId) ?? null)
			: null
	);

	$effect(() => {
		const signature = buildSignature(selectedTournamentId, templateState, userPickemsState);
		if (signature !== currentSignature) {
			currentSignature = signature;
			initializeState();
		}
	});

	const formatTimestamp = (value: string | null): string => {
		if (!value) return '--';
		const parsed = Date.parse(value);
		if (!Number.isFinite(parsed)) return '--';

		return new Intl.DateTimeFormat(undefined, {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		}).format(new Date(parsed));
	};

	function buildSignature(
		tournamentId: string | null,
		template: typeof templateState,
		pickems: typeof userPickemsState
	) {
		const revision = template?.revision ?? 0;
		const answersKey = JSON.stringify(pickems?.crystalBall?.answers ?? []);
		const stagesKey = JSON.stringify(pickems?.stages ?? []);
		return `${tournamentId ?? 'none'}|${revision}|${answersKey}|${stagesKey}`;
	}

	function initializeState() {
		crystalAnswers = buildInitialCrystalAnswers(crystalSections, userPickemsState);
		stageSelections = buildInitialStageSelections(stages, userPickemsState);
		crystalVersion = userPickemsState?.crystalBall?.version ?? templateState?.revision ?? 1;
		dirty = false;
		saveError = null;
		saveSuccess = false;
	}

	function buildInitialCrystalAnswers(
		sections: CrystalBallSectionTemplate[],
		picks: UserTournamentPickems | null
	): Record<string, CrystalAnswerState> {
		const state: Record<string, CrystalAnswerState> = {};
		const answers: StoredCrystalAnswer[] = picks?.crystalBall?.answers ?? [];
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

	function buildInitialStageSelections(
		stageTemplates: StagePickTemplate[],
		picks: UserTournamentPickems | null
	): StageSelectionsState {
		const state: StageSelectionsState = {};
		const stageEntries: StoredStagePick[] = picks?.stages ?? [];
		for (const stage of stageTemplates) {
			const bucketState: Record<string, Record<string, string[]>> = {};
			const stagePick: StoredStageBucketPick[] =
				stageEntries.find((entry) => entry.stageId === stage.stageId)?.picks ?? [];
			for (const bucket of stage.buckets ?? []) {
				const slotState: Record<string, string[]> = {};
				for (const slot of bucket.slots ?? []) {
					const selection =
						stagePick.find(
							(entry: StoredStageBucketPick) =>
								entry.bucketId === bucket.bucketId && entry.slotId === slot.slotId
						)?.selectionIds ?? [];
					slotState[slot.slotId] = [...selection];
				}
				bucketState[bucket.bucketId] = slotState;
			}
			state[stage.stageId] = bucketState;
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

	function toggleCrystalOption(question: CrystalBallQuestionTemplate, optionId: string) {
		if (!canEdit) return;

		const maxSelections =
			question.maxSelections ??
			(question.answerFormat === 'multi-choice' ? Number.POSITIVE_INFINITY : 1);
		const minSelections = question.minSelections ?? 0;

		setCrystalAnswer(question.questionId, (state) => {
			const present = state.answerIds.includes(optionId);

			if (question.answerFormat === 'multi-choice') {
				if (present) {
					const next = state.answerIds.filter((id) => id !== optionId);
					state.answerIds = next.length >= minSelections ? next : [];
				} else if (state.answerIds.length < maxSelections) {
					state.answerIds = [...state.answerIds, optionId];
				}
			} else {
				state.answerIds = present ? [] : [optionId];
			}

			return state;
		});
	}

	function updateCrystalCustomAnswer(question: CrystalBallQuestionTemplate, value: string) {
		if (!canEdit) return;

		const trimmed = value.trim();
		setCrystalAnswer(question.questionId, (state) => {
			if (question.answerFormat === 'numeric') {
				const numericValue = trimmed.length ? Number(trimmed) : null;
				state.customAnswer =
					numericValue !== null && Number.isFinite(numericValue) ? numericValue : null;
			} else {
				state.customAnswer = trimmed.length ? trimmed : null;
			}
			return state;
		});
	}

	function getStageSelection(stageId: string, bucketId: string, slotId: string): string[] {
		return stageSelections[stageId]?.[bucketId]?.[slotId] ?? [];
	}

	function updateStageSelection(
		stageId: string,
		bucketId: string,
		slotId: string,
		handler: (current: string[]) => string[]
	) {
		const stage = stageSelections[stageId] ? { ...stageSelections[stageId] } : {};
		const bucket = stage[bucketId] ? { ...stage[bucketId] } : {};
		const current = bucket[slotId] ? [...bucket[slotId]] : [];

		bucket[slotId] = handler(current);
		stage[bucketId] = bucket;

		stageSelections = {
			...stageSelections,
			[stageId]: stage
		};

		markDirty();
	}

	function toggleStageOption(
		stageId: string,
		bucket: StageBucketTemplate,
		slot: StageSlotTemplate,
		optionId: string
	) {
		if (!canEdit) return;

		const maxSelections = slot.maxSelections ?? 1;

		updateStageSelection(stageId, bucket.bucketId, slot.slotId, (current) => {
			if (current.includes(optionId)) {
				return current.filter((id) => id !== optionId);
			}

			if (maxSelections > 0 && current.length >= maxSelections) {
				return current;
			}

			return [...current, optionId];
		});
	}

	function setStageManualSelections(
		stageId: string,
		bucket: StageBucketTemplate,
		slot: StageSlotTemplate,
		rawValue: string
	) {
		if (!canEdit) return;

		const maxSelections = slot.maxSelections ?? 0;
		const entries = rawValue
			.split(',')
			.map((entry) => entry.trim())
			.filter((entry) => entry.length > 0);
		const unique = Array.from(new Set(entries));
		const constrained = maxSelections > 0 ? unique.slice(0, maxSelections) : unique;

		updateStageSelection(stageId, bucket.bucketId, slot.slotId, () => constrained);
	}

	function optionFromValue(value: unknown): GenericOption | null {
		if (!value) return null;
		if (typeof value === 'string') {
			return { id: value, label: value };
		}
		if (typeof value === 'object') {
			const record = value as Record<string, unknown>;
			const id =
				typeof record.id === 'string'
					? record.id
					: typeof record.optionId === 'string'
						? record.optionId
						: null;
			if (!id) return null;
			const label = typeof record.label === 'string' ? record.label : id;
			const imageUrl = typeof record.imageUrl === 'string' ? record.imageUrl : null;
			return { id, label, imageUrl };
		}
		return null;
	}

	function readOptions(metadata: Record<string, unknown> | undefined): GenericOption[] {
		if (!metadata) return [];
		const source = (metadata as { options?: unknown }).options;
		if (!source) return [];

		const options: GenericOption[] = [];
		if (Array.isArray(source)) {
			for (const entry of source) {
				const option = optionFromValue(entry);
				if (option) options.push(option);
			}
			return options;
		}

		if (typeof source === 'object') {
			for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
				if (typeof value === 'string') {
					options.push({ id: key, label: value });
				} else {
					const option = optionFromValue({ id: key, ...(value as Record<string, unknown>) });
					if (option) options.push(option);
				}
			}
		}

		return options;
	}

	function getSlotOptions(bucket: StageBucketTemplate, slot: StageSlotTemplate): GenericOption[] {
		const bucketOptions = readOptions(bucket.metadata as Record<string, unknown> | undefined);
		const slotOptions = readOptions(slot.metadata as Record<string, unknown> | undefined);
		const merged = [...bucketOptions];

		for (const option of slotOptions) {
			if (!merged.some((entry) => entry.id === option.id)) {
				merged.push(option);
			}
		}

		return merged;
	}

	function isOptionSelected(questionId: string, optionId: string): boolean {
		return crystalAnswers[questionId]?.answerIds.includes(optionId) ?? false;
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
			userPickemsState = body.pickems ?? null;
			currentSignature = buildSignature(selectedTournamentId, templateState, userPickemsState);
			initializeState();
			saveSuccess = true;
		} catch (error) {
			saveError = error instanceof Error ? error.message : 'Unable to save picks.';
		} finally {
			isSaving = false;
		}
	}

	function buildPayload(): SaveUserPickemsInput {
		const answers = Object.entries(crystalAnswers)
			.map(([questionId, state]) => ({
				questionId,
				answerIds: state.answerIds.filter((id) => id.trim().length > 0),
				customAnswer:
					typeof state.customAnswer === 'number'
						? state.customAnswer
						: typeof state.customAnswer === 'string'
							? state.customAnswer.trim()
							: null
			}))
			.filter(
				(entry) =>
					entry.answerIds.length > 0 ||
					(entry.customAnswer !== null &&
						entry.customAnswer !== undefined &&
						`${entry.customAnswer}`.length > 0)
			);

		const stagePayload = templateState
			? stages.map((stage) => {
					const buckets = stageSelections[stage.stageId] ?? {};
					const picks = Object.entries(buckets).flatMap(([bucketId, slots]) =>
						Object.entries(slots).map(([slotId, selectionIds]) => ({
							bucketId,
							slotId,
							selectionIds: selectionIds.filter((id) => id.trim().length > 0)
						}))
					);

					return {
						stageId: stage.stageId,
						picks
					};
				})
			: [];

		const payload: SaveUserPickemsInput = {
			collectionId,
			tournamentId: selectedTournamentId ?? '',
			crystalBall: templateState?.crystalBall
				? {
						version: crystalVersion ?? templateState.revision ?? 1,
						answers
					}
				: undefined,
			stages: stagePayload
		};

		return payload;
	}
</script>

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
							<option value={tournament.tournamentId}>
								{tournament.name}
							</option>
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
						<span class="rounded-full bg-red-500/10 px-2 py-0.5 text-red-300">
							{saveError}
						</span>
					{:else if saveSuccess && !dirty}
						<span class="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
							Picks saved
						</span>
					{:else if dirty}
						<span class="rounded-full bg-amber-500/10 px-2 py-0.5 text-amber-200">
							Unsaved changes
						</span>
					{:else}
						<span class="rounded-full bg-slate-800/70 px-2 py-0.5 text-slate-400">
							All changes saved
						</span>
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
				Log in to save your predictions. You can browse the template in read-only mode.
			</div>
		{/if}

		{#if crystalSections.length}
			<section class="space-y-6">
				<header class="space-y-1">
					<h3 class="text-xl font-semibold text-slate-100">Crystal Ball</h3>
					<p class="text-sm text-slate-400">
						Long-term predictions worth bonus points. Fill out as many or as few as you like.
					</p>
				</header>
				<div class="space-y-6">
					{#each crystalSections as section}
						<div class="space-y-4">
							<div>
								<h4 class="text-lg font-semibold text-slate-100">{section.title}</h4>
								{#if section.description}
									<p class="text-sm text-slate-400">{section.description}</p>
								{/if}
							</div>
							<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
								{#each section.questions ?? [] as question}
									<article
										class="flex h-full flex-col gap-4 rounded-xl border border-slate-900/70 bg-slate-900/40 p-4"
									>
										<div class="space-y-2">
											<div class="flex items-start justify-between gap-3">
												<div>
													<h5 class="text-base font-semibold text-slate-100">
														{question.prompt}
													</h5>
													{#if question.subtitle}
														<p class="text-xs text-slate-500">{question.subtitle}</p>
													{/if}
												</div>
												{#if question.points}
													<span
														class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200"
													>
														+{question.points} pts
													</span>
												{/if}
											</div>
										</div>

										{#if question.options && question.options.length}
											<div class="flex flex-wrap gap-2">
												{#each question.options as option}
													<button
														type="button"
														class={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition ${
															isOptionSelected(question.questionId, option.optionId)
																? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-100'
																: 'border-slate-800/80 bg-slate-950 text-slate-300 hover:border-slate-700'
														} ${!canEdit ? 'cursor-not-allowed opacity-60' : ''}`}
														onclick={() => toggleCrystalOption(question, option.optionId)}
														disabled={!canEdit}
														aria-pressed={isOptionSelected(question.questionId, option.optionId)}
													>
														{#if option.imageUrl}
															<img
																src={option.imageUrl}
																alt={option.label}
																class="h-6 w-6 rounded-full object-cover"
																loading="lazy"
																decoding="async"
															/>
														{/if}
														<span>{option.label}</span>
													</button>
												{/each}
											</div>
										{/if}

										{#if question.allowCustomAnswer || question.answerFormat === 'numeric' || question.answerFormat === 'text'}
											<label class="block space-y-1">
												<span class="text-xs tracking-wide text-slate-500 uppercase">
													{question.allowCustomAnswer ? 'Custom answer' : 'Prediction'}
												</span>
												<input
													type={question.answerFormat === 'numeric' ? 'number' : 'text'}
													class="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
													value={typeof crystalAnswers[question.questionId]?.customAnswer ===
													'number'
														? (crystalAnswers[question.questionId]?.customAnswer ?? '')
														: ((crystalAnswers[question.questionId]?.customAnswer as
																| string
																| undefined) ?? '')}
													oninput={(event) =>
														updateCrystalCustomAnswer(question, event.currentTarget.value)}
													placeholder={question.answerFormat === 'numeric'
														? 'Enter a number'
														: 'Type your prediction'}
													disabled={!canEdit}
												/>
											</label>
										{/if}
									</article>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</section>
		{/if}

		{#if stages.length}
			<section class="space-y-6">
				<header class="space-y-1">
					<h3 class="text-xl font-semibold text-slate-100">Stage Buckets</h3>
					<p class="text-sm text-slate-400">
						Lock in bracket predictions, role players, or matchup outcomes. Slots respect the
						template&#39;s per-stage rules.
					</p>
				</header>
				<div class="space-y-6">
					{#each stages as stage}
						<div class="space-y-4 rounded-xl border border-slate-900/70 bg-slate-900/30 p-5">
							<div class="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
								<div>
									<h4 class="text-lg font-semibold text-slate-100">{stage.name}</h4>
									{#if stage.description}
										<p class="text-sm text-slate-400">{stage.description}</p>
									{/if}
								</div>
								<div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
									{#if stage.format}
										<span class="rounded-full border border-slate-800 bg-slate-900/50 px-3 py-1">
											Format: {stage.format}
										</span>
									{/if}
									{#if typeof stage.pointsAvailable === 'number'}
										<span
											class="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-emerald-200"
										>
											{stage.pointsAvailable} pts available
										</span>
									{/if}
								</div>
							</div>

							<div class="grid gap-5 md:grid-cols-2">
								{#each stage.buckets ?? [] as bucket}
									<div class="space-y-3 rounded-lg border border-slate-900/70 bg-slate-950/40 p-4">
										<div class="space-y-1">
											<h5 class="text-base font-semibold text-slate-100">{bucket.title}</h5>
											{#if bucket.description}
												<p class="text-sm text-slate-400">{bucket.description}</p>
											{/if}
											<p class="text-xs tracking-wide text-slate-500 uppercase">
												Max entries: {bucket.maxEntries}
											</p>
										</div>

										<div class="space-y-4">
											{#each bucket.slots ?? [] as slot}
												<div class="space-y-2">
													<div class="flex items-start justify-between gap-2">
														<div>
															<p class="text-sm font-semibold text-slate-200">{slot.label}</p>
															{#if slot.description}
																<p class="text-xs text-slate-500">{slot.description}</p>
															{/if}
														</div>
														<p class="text-[11px] tracking-wide text-slate-500 uppercase">
															Max {slot.maxSelections ?? 1}
														</p>
													</div>
													{#if getSlotOptions(bucket, slot).length}
														<div class="flex flex-wrap gap-2">
															{#each getSlotOptions(bucket, slot) as option}
																<button
																	type="button"
																	class={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition ${
																		getStageSelection(
																			stage.stageId,
																			bucket.bucketId,
																			slot.slotId
																		).includes(option.id)
																			? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-100'
																			: 'border-slate-800/80 bg-slate-950 text-slate-300 hover:border-slate-700'
																	} ${!canEdit ? 'cursor-not-allowed opacity-60' : ''}`}
																	onclick={() =>
																		toggleStageOption(stage.stageId, bucket, slot, option.id)}
																	disabled={!canEdit}
																>
																	{#if option.imageUrl}
																		<img
																			src={option.imageUrl}
																			alt={option.label}
																			class="h-6 w-6 rounded-full object-cover"
																			loading="lazy"
																			decoding="async"
																		/>
																	{/if}
																	<span>{option.label}</span>
																</button>
															{/each}
														</div>
													{/if}
													<input
														type="text"
														class="w-full rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
														value={getStageSelection(
															stage.stageId,
															bucket.bucketId,
															slot.slotId
														).join(', ')}
														oninput={(event) =>
															setStageManualSelections(
																stage.stageId,
																bucket,
																slot,
																event.currentTarget.value
															)}
														placeholder="Enter selection IDs, separated by commas"
														disabled={!canEdit}
													/>
												</div>
											{/each}
										</div>
									</div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</section>
		{/if}

		{#if standings.length}
			<section class="space-y-4">
				<header class="space-y-1">
					<h3 class="text-xl font-semibold text-slate-100">Pick&#39;Em Standings</h3>
					<p class="text-sm text-slate-400">
						Scores reflect awarded points across crystal ball and stage buckets. Updates refresh
						when admins grade submissions.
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
									<td class="px-4 py-3 text-slate-300">{formatTimestamp(entry.lastUpdatedAt)}</td>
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

		{#if !crystalSections.length && !stages.length}
			<div
				class="rounded-xl border border-slate-900/70 bg-slate-900/30 px-6 py-8 text-sm text-slate-400"
			>
				This template does not include any crystal ball questions or stage buckets yet.
			</div>
		{/if}
	{/if}
</section>
