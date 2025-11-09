<script lang="ts">
	import type { CrystalBallQuestionTemplate, CrystalBallSectionTemplate } from '$lib/types/pickems';

	const props = $props<{
		section: CrystalBallSectionTemplate;
		getQuestionSummary: (q: CrystalBallQuestionTemplate) => string;
		canEdit: boolean;
		disabledLabel: string;
		getQuestionArtwork: (q: CrystalBallQuestionTemplate) => string | null;
		onOpenQuestion: (q: CrystalBallQuestionTemplate) => void;
	}>();

	// i keep local hover state here
	let openTipFor = $state<string | null>(null);

	function hasPick(question: CrystalBallQuestionTemplate) {
		return props.getQuestionSummary(question) !== 'No prediction yet';
	}

	function open(question: CrystalBallQuestionTemplate) {
		if (!props.canEdit) return;
		props.onOpenQuestion(question);
	}

	function togglePointsTip(questionId: string, event: MouseEvent) {
		event.stopPropagation();
		openTipFor = openTipFor === questionId ? null : questionId;
	}
</script>

<svelte:window onclick={() => (openTipFor = null)} />

<section class="space-y-5">
	<header>
		<h3 class="text-xl font-semibold text-slate-100">{props.section.title}</h3>
		{#if props.section.description}
			<p class="text-sm text-slate-400">{props.section.description}</p>
		{/if}
	</header>

	<div class="grid auto-rows-[378px] gap-6 lg:grid-cols-5">
		{#each props.section.questions ?? [] as question}
			{@const artwork = props.getQuestionArtwork(question)}
			<article
				class="h-[378px] rounded-2xl border border-slate-900/70 bg-slate-900/40 p-4 shadow-[0_12px_35px_rgba(10,12,28,0.45)]"
			>
				<div class="grid h-full grid-rows-[144px_1fr_auto_auto] gap-3">
					<!-- image -->
					<div class="relative overflow-hidden rounded-xl">
						{#if artwork}
							<img
								src={artwork}
								alt=""
								width="256"
								height="144"
								class="h-full w-full object-cover"
								loading="lazy"
								decoding="async"
								fetchpriority="low"
							/>
							<div
								class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent"
							></div>
						{:else}
							<div
								class="absolute inset-0 rounded-xl bg-gradient-to-br from-slate-800/60 via-slate-900/60 to-slate-950/80"
							></div>
						{/if}

						{#if hasPick(question)}
							<div
								class={`pointer-events-none absolute ${
									artwork
										? 'bottom-2 left-2 right-2 rounded-md bg-slate-950/70 px-2 py-1 text-center text-[11px] font-extrabold tracking-wider text-slate-100'
										: 'inset-3 flex items-center justify-center rounded-lg bg-slate-950/80 px-3 py-4 text-center text-lg font-semibold text-slate-100'
								}`}
							>
								{props.getQuestionSummary(question)}
							</div>
						{/if}
					</div>

					<!-- prompt -->
					<div class="space-y-0.5">
						<p
							class="min-h-[32px] overflow-hidden text-sm font-semibold leading-tight text-slate-100"
						>
							{question.prompt}
						</p>
					</div>

					<!-- points + tooltip + action -->
					<div class="relative">
						<!-- the pill -->
						<div class="mb-1 flex justify-center">
							<button
								type="button"
								class="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-[13px] font-bold text-amber-200 hover:border-amber-300 hover:bg-amber-400/15 focus:outline-none focus:ring-2 focus:ring-amber-400/40"
								aria-haspopup="dialog"
								aria-expanded={openTipFor === question.questionId}
								aria-controls={`points-tip-${question.questionId}`}
								onclick={(e) => togglePointsTip(question.questionId, e)}
							>
								<span>{question.points ?? 0} pts</span>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									viewBox="0 0 24 24"
									class="h-4 w-4 fill-current opacity-90"
									aria-hidden="true"
								>
									<path
										d="M12 2a10 10 0 1 0 .001 20.001A10 10 0 0 0 12 2Zm0 7.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Zm1.75 8h-3.5a.75.75 0 0 1 0-1.5h.75v-4h-.75a.75.75 0 0 1 0-1.5h2a.75.75 0 0 1 .75.75v4.75h.75a.75.75 0 0 1 0 1.5Z"
									/>
								</svg>
							</button>
						</div>

						{#if openTipFor === question.questionId}
							<!-- tooltip lives here, OUTSIDE the flex -->
							<div
								id={`points-tip-${question.questionId}`}
								role="tooltip"
								aria-hidden={openTipFor !== question.questionId}
								tabindex="-1"
								class="absolute bottom-full left-1/2 z-[2002] mb-3 w-64 -translate-x-1/2 rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm text-slate-50 shadow-2xl"
								onpointerdown={(e) => e.stopPropagation()}
							>
								<div class="mb-2 text-[13px] font-semibold text-slate-100">Potential Points</div>
								<ul class="space-y-1 text-[12px] text-slate-300">
									<li>1st place: {question.points ?? 50} points</li>
									<li>2nd place: {Math.round((question.points ?? 50) * 0.8)} points</li>
									<li>3rd place: {Math.round((question.points ?? 50) * 0.6)} points</li>
									<li>4th place: {Math.round((question.points ?? 50) * 0.4)} points</li>
									<li>5th place: {Math.round((question.points ?? 50) * 0.2)} points</li>
								</ul>
							</div>
						{/if}

						<!-- action -->
						<div>
							<button
								type="button"
								class="w-full rounded-md border border-indigo-500/50 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-100 transition hover:border-indigo-400 hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900/40 disabled:text-slate-500"
								onclick={() => open(question)}
								disabled={!props.canEdit}
							>
								{props.canEdit
									? hasPick(question)
										? 'Change Pick'
										: 'Make Selection'
									: props.disabledLabel}
							</button>
						</div>
					</div>
				</div>
			</article>
		{/each}
	</div>
</section>
