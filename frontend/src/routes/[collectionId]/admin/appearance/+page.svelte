<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import CollectionBackgroundPickerModal from './_components/CollectionBackgroundPickerModal.svelte';
	import { treatmentForArtMode } from '$lib/types/collection-theme';
	import type { CollectionTheme } from '$lib/types/collection-theme';
	import type { PageData } from './$types';

	const props = $props<{ data: PageData }>();
	let collectionTheme = $state<CollectionTheme | null>(props.data.collectionTheme ?? null);
	let modalOpen = $state(false);
	let saveError = $state<string | null>(null);
	let pickerPreloadStarted = false;
	const currentTreatment = $derived(
		collectionTheme?.ambientTreatment ??
			(collectionTheme ? treatmentForArtMode(collectionTheme.artMode) : 'full-scene')
	);
	const collectionName = $derived(props.data.collectionName ?? props.data.collectionId);

	function cssImage(url: string | null | undefined): string {
		return url ? `url("${url}")` : 'none';
	}

	function preloadBackgroundPicker() {
		if (pickerPreloadStarted) return;
		pickerPreloadStarted = true;
		void fetch('/api/riot/champions').catch(() => {
			pickerPreloadStarted = false;
		});
	}

	function openBackgroundPicker() {
		preloadBackgroundPicker();
		modalOpen = true;
	}

	async function saveTheme(theme: CollectionTheme) {
		saveError = null;
		const response = await fetch(
			`/api/collections/${encodeURIComponent(props.data.collectionId)}/theme`,
			{
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(theme)
			}
		);
		const body = await response.json();
		if (!response.ok) {
			throw new Error(body?.error ?? 'Failed to save collection appearance.');
		}
		collectionTheme = body?.data?.collectionTheme ?? theme;
		await invalidateAll();
	}
</script>

<section class="ui-panel overflow-hidden">
	<div class="section-header border-b border-[var(--border-default)] px-5 py-4">
		<p class="accent-title text-sm">Collection Appearance</p>
		<p class="mt-1 text-sm text-[var(--text-muted)]">
			Choose League skin art for the dashboard hero and ambient background.
		</p>
	</div>

	<div class="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(24rem,32rem)]">
		<div>
			<h2 class="text-xl font-semibold text-[var(--text-default)]">
				{collectionTheme ? collectionTheme.skinName : 'Default dashboard'}
			</h2>
			<p class="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">
				The selected art is used as subdued grayscale atmosphere behind the dashboard shell, with
				dark overlays for readability.
			</p>
			<div class="mt-4 flex flex-wrap items-center gap-3">
				<button
					type="button"
					class="ui-button"
					onpointerenter={preloadBackgroundPicker}
					onfocus={preloadBackgroundPicker}
					onclick={openBackgroundPicker}
				>
					Change Background Art
				</button>
				{#if saveError}
					<span class="text-sm font-semibold text-rose-300">{saveError}</span>
				{/if}
			</div>
		</div>

		<div
			class={`appearance-preview ${
				collectionTheme
					? currentTreatment === 'side-ghosts'
						? 'appearance-preview--centered'
						: 'appearance-preview--full-scene'
					: 'appearance-preview--default'
			}`}
			style={collectionTheme
				? `--appearance-ambient: ${cssImage(collectionTheme.ambientImageUrl)};`
				: undefined}
			aria-hidden="true"
		>
			{#if collectionTheme}
				{#if currentTreatment === 'side-ghosts'}
					<div class="appearance-preview__ghost appearance-preview__ghost-left"></div>
					<div class="appearance-preview__ghost appearance-preview__ghost-right"></div>
				{:else}
					<div class="appearance-preview__ambient"></div>
				{/if}
			{/if}

			<div class="appearance-preview__wash"></div>
			<div class="appearance-preview__dashboard">
				<div class="appearance-preview__chrome">
					<h3>{collectionName} Dashboard</h3>
					<div class="appearance-preview__select">All Games</div>
				</div>

				<div class="appearance-preview__tabs">
					<span class="is-active">Overview</span>
					<span>Players</span>
					<span>Champions</span>
					<span>Matches</span>
					<span>Manage</span>
				</div>

				<div class="appearance-preview__panel">
					<div class="appearance-preview__panel-title">{collectionName} Overview</div>
					<div class="appearance-preview__stats">
						<div>
							<span>Games Played</span>
							<strong>27</strong>
						</div>
						<div>
							<span>Average KDA</span>
							<strong>3.1</strong>
						</div>
						<div>
							<span>Kill Spread</span>
							<strong>16.3</strong>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
</section>

<CollectionBackgroundPickerModal
	open={modalOpen}
	currentTheme={collectionTheme}
	onClose={() => {
		modalOpen = false;
	}}
	onSave={async (theme) => {
		try {
			await saveTheme(theme);
			modalOpen = false;
		} catch (error) {
			saveError = error instanceof Error ? error.message : 'Failed to save collection appearance.';
			throw error;
		}
	}}
/>

<style>
	.appearance-preview {
		position: relative;
		min-height: 16rem;
		isolation: isolate;
		overflow: hidden;
		border: 1px solid var(--border-default);
		border-radius: 8px;
		background: linear-gradient(135deg, rgba(156, 106, 255, 0.08), transparent 44%), #05070d;
	}

	.appearance-preview__ambient,
	.appearance-preview__ghost,
	.appearance-preview__wash {
		position: absolute;
		pointer-events: none;
	}

	.appearance-preview__ambient {
		inset: 0;
		background:
			linear-gradient(
				90deg,
				rgba(5, 7, 13, 0.48) 0%,
				rgba(5, 7, 13, 0.32) 16%,
				rgba(5, 7, 13, 0.46) 34%,
				rgba(5, 7, 13, 0.5) 66%,
				rgba(5, 7, 13, 0.32) 84%,
				rgba(5, 7, 13, 0.48) 100%
			),
			linear-gradient(180deg, rgba(5, 7, 13, 0.04), rgba(5, 7, 13, 0.64)), var(--appearance-ambient);
		background-position: center;
		background-size: cover;
		filter: grayscale(85%) saturate(45%) contrast(110%) blur(1px);
		opacity: 0.64;
	}

	.appearance-preview__ghost {
		top: 1rem;
		bottom: 0;
		width: 52%;
		background-image: var(--appearance-ambient);
		background-repeat: no-repeat;
		background-position: center top;
		background-size: auto 15rem;
		filter: grayscale(100%) saturate(35%) contrast(110%) blur(1px);
		opacity: 0.32;
	}

	.appearance-preview__ghost-left {
		left: -4rem;
		mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
		-webkit-mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
	}

	.appearance-preview__ghost-right {
		right: -4rem;
		transform: scaleX(-1);
		mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
		-webkit-mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
	}

	.appearance-preview__wash {
		inset: 0;
		z-index: 1;
		background:
			linear-gradient(180deg, rgba(5, 7, 13, 0.36), rgba(5, 7, 13, 0.18) 42%, rgba(5, 7, 13, 0.5)),
			radial-gradient(ellipse at 50% 0%, rgba(139, 92, 246, 0.08), transparent 42%);
	}

	.appearance-preview__dashboard {
		position: relative;
		z-index: 2;
		display: grid;
		gap: 0.75rem;
		padding: 0.9rem;
	}

	.appearance-preview__chrome {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.appearance-preview__chrome h3 {
		min-width: 0;
		overflow: hidden;
		color: var(--text-inverse);
		font-size: 0.96rem;
		font-weight: 850;
		line-height: 1.1;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.appearance-preview__select {
		flex: 0 0 auto;
		border: 1px solid rgba(156, 106, 255, 0.42);
		border-radius: 5px;
		background: rgba(41, 34, 56, 0.82);
		padding: 0.32rem 0.48rem;
		color: var(--text-inverse);
		font-size: 0.62rem;
		font-weight: 800;
	}

	.appearance-preview__tabs {
		display: flex;
		gap: 0.72rem;
		overflow: hidden;
		border-bottom: 1px solid rgba(205, 211, 248, 0.16);
		color: var(--text-muted);
		font-size: 0.6rem;
		font-weight: 850;
		line-height: 1;
		white-space: nowrap;
	}

	.appearance-preview__tabs span {
		padding-bottom: 0.45rem;
	}

	.appearance-preview__tabs .is-active {
		border-bottom: 2px solid var(--color-accent);
		color: var(--color-accent-soft);
	}

	.appearance-preview__panel {
		overflow: hidden;
		border: 1px solid var(--border-default);
		border-radius: 8px;
		background: rgba(15, 15, 15, 0.82);
		box-shadow: var(--shadow-panel);
	}

	.appearance-preview__panel-title {
		border-bottom: 1px solid var(--border-default);
		background: var(--gradient-section-header), rgba(20, 20, 20, 0.86);
		padding: 0.55rem 0.65rem;
		color: var(--color-accent);
		font-size: 0.66rem;
		font-weight: 850;
	}

	.appearance-preview__stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(5.75rem, 1fr));
		gap: 0.5rem;
		padding: 0.65rem;
	}

	.appearance-preview__stats div {
		display: grid;
		gap: 0.32rem;
		min-height: 3rem;
		align-content: center;
		border: 1px solid rgba(205, 211, 248, 0.16);
		border-radius: 6px;
		background:
			linear-gradient(135deg, rgba(255, 255, 255, 0.035), rgba(20, 20, 20, 0.04)),
			rgba(20, 20, 20, 0.64);
		padding: 0.55rem;
	}

	.appearance-preview__stats span {
		color: var(--text-muted);
		font-size: 0.58rem;
		line-height: 1;
	}

	.appearance-preview__stats strong {
		color: var(--text-inverse);
		font-size: 1rem;
		line-height: 1;
	}
</style>
