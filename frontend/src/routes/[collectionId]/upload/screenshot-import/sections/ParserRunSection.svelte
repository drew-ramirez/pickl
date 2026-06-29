<!-- src/routes/dev/screenshot-import/sections/ParserRunSection.svelte -->
<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import Panel from '$lib/components/system/Panel.svelte';

	const p = $props<{
		parserRunning: boolean;
		parserError: string | null;
	}>();

	const parserRunning = $derived(p.parserRunning);
	const parserError = $derived(p.parserError);

	const dispatch = createEventDispatcher();

	const runParser = () => dispatch('run');
</script>

<Panel
	title="Run screenshot parser"
	description="This uploads the four screenshots and the config above. Review and export the payload in Step 4."
	bodyClass="space-y-4"
>
	<div class="flex flex-wrap items-center justify-between gap-4">
		<p class="text-sm text-zinc-400">Progress updates while parsing are shown below.</p>
		<button type="button" class="ui-button" disabled={parserRunning} onclick={runParser}>
			{parserRunning ? 'Running parser...' : 'Run parser'}
		</button>
	</div>

	{#if parserRunning}
		<div class="space-y-2">
			<div class="relative h-2 overflow-hidden rounded-full bg-zinc-900">
				<div class="progress-bar"></div>
			</div>
			<p class="text-xs text-zinc-500">Uploading screenshots and executing the pipeline...</p>
		</div>
	{/if}

	{#if parserError}
		<p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
			{parserError}
		</p>
	{/if}
</Panel>

<style>
	@keyframes parser-progress {
		0% {
			transform: translateX(-100%);
		}
		60% {
			transform: translateX(20%);
		}
		100% {
			transform: translateX(120%);
		}
	}

	.progress-bar {
		position: absolute;
		inset: 0;
		width: 200%;
		background: linear-gradient(
			90deg,
			rgba(236, 72, 153, 0) 0%,
			rgba(236, 72, 153, 0.8) 50%,
			rgba(236, 72, 153, 0) 100%
		);
		animation: parser-progress 1.2s ease-in-out infinite;
	}
</style>
