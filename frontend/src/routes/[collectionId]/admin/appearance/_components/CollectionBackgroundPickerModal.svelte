<script module lang="ts">
	type ChampionOption = {
		id: number;
		name: string;
		alias: string;
		squareUrl: string;
	};

	type SkinOption = {
		id: number;
		name: string;
		centeredSplashUrl: string | null;
		uncenteredSplashUrl: string | null;
		tileUrl: string | null;
		loadScreenUrl: string | null;
	};

	let cachedChampions: ChampionOption[] | null = null;
	const cachedSkins = new Map<number, SkinOption[]>();
</script>

<script lang="ts">
	import ModalShell from '$lib/components/system/ModalShell.svelte';
	import {
		resolveCollectionThemeImages,
		treatmentForArtMode,
		type CollectionArtMode,
		type CollectionTheme
	} from '$lib/types/collection-theme';

	const props = $props<{
		open: boolean;
		currentTheme: CollectionTheme | null;
		onClose: () => void;
		onSave: (theme: CollectionTheme) => Promise<void> | void;
	}>();

	const open = $derived(props.open);
	const currentTheme = $derived(props.currentTheme);
	const onClose = $derived(props.onClose);
	const onSave = $derived(props.onSave);

	let champions = $state<ChampionOption[]>(cachedChampions ?? []);
	let skins = $state<SkinOption[]>([]);
	let search = $state('');
	let selectedChampion = $state<ChampionOption | null>(null);
	let selectedSkin = $state<SkinOption | null>(null);
	let artMode = $state<CollectionArtMode>('full-scene');
	let loadingChampions = $state(false);
	let loadingSkins = $state(false);
	let saving = $state(false);
	let errorMessage = $state<string | null>(null);
	let initializedForOpen = $state(false);

	const step = $derived(!selectedChampion ? 1 : !selectedSkin ? 2 : 3);
	const filteredChampions = $derived(
		champions.filter((champion) => {
			const query = search.trim().toLowerCase();
			if (!query) return true;
			return (
				champion.name.toLowerCase().includes(query) || champion.alias.toLowerCase().includes(query)
			);
		})
	);
	const previewTheme = $derived(
		selectedChampion && selectedSkin ? buildTheme(selectedChampion, selectedSkin, artMode) : null
	);
	const artModeLabel = $derived(artMode === 'centered' ? 'Centered on Champion' : 'Full Scene Art');

	$effect(() => {
		if (!open) {
			initializedForOpen = false;
			return;
		}
		if (!initializedForOpen) {
			artMode = currentTheme?.artMode ?? 'full-scene';
			initializedForOpen = true;
		}
		if (!champions.length && !loadingChampions) {
			void loadChampions();
		}
	});

	async function loadChampions() {
		if (cachedChampions) {
			champions = cachedChampions;
			return;
		}
		loadingChampions = true;
		errorMessage = null;
		try {
			const response = await fetch('/api/riot/champions');
			const body = await response.json();
			if (!response.ok) throw new Error(body?.error ?? 'Failed to load champions.');
			cachedChampions = body?.data ?? [];
			champions = cachedChampions ?? [];
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : 'Failed to load champions.';
		} finally {
			loadingChampions = false;
		}
	}

	async function chooseChampion(champion: ChampionOption) {
		selectedChampion = champion;
		selectedSkin = null;
		skins = [];
		errorMessage = null;
		const cached = cachedSkins.get(champion.id);
		if (cached) {
			skins = cached;
			return;
		}

		loadingSkins = true;
		try {
			const response = await fetch(`/api/riot/champions/${champion.id}/skins`);
			const body = await response.json();
			if (!response.ok) throw new Error(body?.message ?? body?.error ?? 'Failed to load skins.');
			const loaded = body?.data?.skins ?? [];
			cachedSkins.set(champion.id, loaded);
			skins = loaded;
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : 'Failed to load skins.';
		} finally {
			loadingSkins = false;
		}
	}

	function buildTheme(
		champion: ChampionOption,
		skin: SkinOption,
		mode: CollectionArtMode
	): CollectionTheme | null {
		const centeredSplashUrl = skin.centeredSplashUrl;
		const uncenteredSplashUrl = skin.uncenteredSplashUrl;
		const tileUrl = skin.tileUrl;
		const { heroImageUrl, ambientImageUrl } = resolveCollectionThemeImages({
			artMode: mode,
			centeredSplashUrl,
			uncenteredSplashUrl,
			tileUrl
		});
		if (!heroImageUrl || !ambientImageUrl) return null;

		return {
			championId: champion.id,
			championAlias: champion.alias,
			championName: champion.name,
			skinId: skin.id,
			skinName: skin.name,
			artMode: mode,
			centeredSplashUrl,
			uncenteredSplashUrl,
			tileUrl,
			loadScreenUrl: skin.loadScreenUrl,
			heroImageUrl,
			ambientImageUrl,
			ambientTreatment: treatmentForArtMode(mode),
			ambientGrayscale: true,
			ambientOpacity: 0.38,
			heroPosition: mode === 'centered' ? 'center 30%' : 'center 36%',
			ambientPosition: 'center'
		};
	}

	function cssImage(url: string | null | undefined): string {
		return url ? `url("${url}")` : 'none';
	}

	async function save() {
		if (!previewTheme || saving) return;
		saving = true;
		errorMessage = null;
		try {
			await onSave(previewTheme);
		} catch (error) {
			errorMessage =
				error instanceof Error ? error.message : 'Failed to save collection appearance.';
		} finally {
			saving = false;
		}
	}
</script>

<ModalShell
	{open}
	title="Change Background Art"
	description="Choose a champion skin and art crop for this collection dashboard."
	{onClose}
	class="flex max-h-[calc(100dvh-2rem)] max-w-[64rem] flex-col overflow-hidden"
>
	<div class="space-y-4">
		<div class="flex flex-wrap gap-2" aria-label="Background picker steps">
			{#each ['Champion', 'Skin', 'Art Style'] as label, index}
				<span
					class={`rounded-[6px] border px-3 py-1.5 text-xs font-semibold ${
						step === index + 1
							? 'border-[var(--color-accent)] bg-[var(--surface-accent-muted)] text-[var(--text-default)]'
							: 'border-[var(--border-default)] text-[var(--text-muted)]'
					}`}
				>
					{index + 1}
					{label}
				</span>
			{/each}
		</div>

		{#if step === 1}
			<label class="ui-label">
				Champion search
				<input
					class="ui-input"
					type="search"
					placeholder="Lux, Ahri, Jinx..."
					bind:value={search}
				/>
			</label>

			{#if loadingChampions}
				<p class="text-sm text-[var(--text-muted)]">Loading champions...</p>
			{:else}
				<div
					class="grid max-h-[min(48dvh,24rem)] gap-2 overflow-auto pr-1 sm:grid-cols-2 lg:grid-cols-3"
				>
					{#each filteredChampions as champion}
						<button
							type="button"
							class="flex min-h-14 items-center gap-3 rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-panel-muted)] p-2.5 text-left transition hover:border-[var(--color-accent)]"
							onclick={() => chooseChampion(champion)}
						>
							<img
								src={champion.squareUrl}
								alt=""
								width="40"
								height="40"
								class="h-10 w-10 flex-none rounded-[6px] object-cover"
								loading="lazy"
								decoding="async"
								fetchpriority="low"
							/>
							<span>
								<span class="block text-sm font-semibold text-[var(--text-default)]">
									{champion.name}
								</span>
								<span class="text-xs text-[var(--text-subtle)]">{champion.alias}</span>
							</span>
						</button>
					{/each}
				</div>
			{/if}
		{:else if step === 2 && selectedChampion}
			<div class="flex items-center justify-between gap-3">
				<div>
					<p class="text-sm font-semibold text-[var(--text-default)]">
						{selectedChampion.name}
					</p>
					<p class="text-xs text-[var(--text-muted)]">Choose a skin.</p>
				</div>
				<button
					type="button"
					class="ui-button ui-button--ghost"
					onclick={() => (selectedChampion = null)}
				>
					Back
				</button>
			</div>

			{#if loadingSkins}
				<p class="text-sm text-[var(--text-muted)]">Loading skins...</p>
			{:else}
				<div
					class="grid max-h-[min(50dvh,26rem)] gap-3 overflow-auto pr-1 sm:grid-cols-2 lg:grid-cols-3"
				>
					{#each skins as skin}
						<button
							type="button"
							class="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--surface-panel-muted)] text-left transition hover:border-[var(--color-accent)]"
							onclick={() => (selectedSkin = skin)}
						>
							{#if skin.tileUrl}
								<img
									src={skin.tileUrl}
									alt=""
									width="308"
									height="168"
									class="h-28 w-full object-cover"
									loading="lazy"
									decoding="async"
									fetchpriority="low"
								/>
							{/if}
							<span class="block px-3 py-2 text-sm font-semibold text-[var(--text-default)]">
								{skin.name}
							</span>
						</button>
					{/each}
				</div>
			{/if}
		{:else if selectedChampion && selectedSkin}
			<div class="grid gap-4 lg:grid-cols-[17rem_1fr]">
				<div class="space-y-3">
					<button
						type="button"
						class="ui-button ui-button--ghost"
						onclick={() => (selectedSkin = null)}
					>
						Back to skins
					</button>
					<button
						type="button"
						class={`w-full rounded-[8px] border p-3 text-left ${
							artMode === 'centered'
								? 'border-[var(--color-accent)] bg-[var(--surface-accent-muted)]'
								: 'border-[var(--border-default)] bg-[var(--surface-panel-muted)]'
						}`}
						onclick={() => (artMode = 'centered')}
					>
						<span class="block font-semibold text-[var(--text-default)]">Centered on Champion</span>
						<span class="mt-1 block text-sm text-[var(--text-muted)]">
							Best when you want the selected champion to be the focus.
						</span>
					</button>
					<button
						type="button"
						class={`w-full rounded-[8px] border p-3 text-left ${
							artMode === 'full-scene'
								? 'border-[var(--color-accent)] bg-[var(--surface-accent-muted)]'
								: 'border-[var(--border-default)] bg-[var(--surface-panel-muted)]'
						}`}
						onclick={() => (artMode = 'full-scene')}
					>
						<span class="block font-semibold text-[var(--text-default)]">Full Scene Art</span>
						<span class="mt-1 block text-sm text-[var(--text-muted)]">
							Wider scene art that usually works better behind dashboards.
						</span>
					</button>
				</div>

				{#if previewTheme}
					<div
						class={`theme-preview ${
							previewTheme.ambientTreatment === 'side-ghosts'
								? 'theme-preview--centered'
								: 'theme-preview--full-scene'
						}`}
						style={`--preview-hero: ${cssImage(previewTheme.heroImageUrl)}; --preview-ambient: ${cssImage(previewTheme.ambientImageUrl)}; --preview-hero-position: ${previewTheme.heroPosition};`}
					>
						{#if previewTheme.ambientTreatment === 'side-ghosts'}
							<div class="theme-preview__ghost theme-preview__ghost-left"></div>
							<div class="theme-preview__ghost theme-preview__ghost-right"></div>
						{:else}
							<div class="theme-preview__ambient-full"></div>
						{/if}
						<div class="theme-preview__wash"></div>
						<div class="theme-preview__meta">
							{#if selectedSkin.tileUrl}
								<img
									src={selectedSkin.tileUrl}
									alt=""
									width="40"
									height="40"
									loading="lazy"
									decoding="async"
									fetchpriority="low"
								/>
							{/if}
							<div>
								<p>{selectedChampion.name} - {selectedSkin.name}</p>
								<span>{artModeLabel}</span>
							</div>
						</div>
						<div class="theme-preview__hero">
							<div class="theme-preview__hero-art theme-preview__hero-backdrop"></div>
							<div class="theme-preview__hero-art theme-preview__hero-focus"></div>
							<div class="theme-preview__hero-edge-wash"></div>
							<div class="theme-preview__hero-fade"></div>
							<div class="theme-preview__hero-copy">
								<p>{selectedChampion.name} Dashboard</p>
								<span>{artModeLabel}</span>
							</div>
						</div>
						<div class="theme-preview__panel"></div>
					</div>
				{/if}
			</div>
		{/if}

		{#if errorMessage}
			<p
				class="rounded-[8px] border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm text-rose-200"
			>
				{errorMessage}
			</p>
		{/if}
	</div>

	{#snippet actions()}
		<button type="button" class="ui-button ui-button--ghost" onclick={onClose}>Cancel</button>
		<button type="button" class="ui-button" disabled={!previewTheme || saving} onclick={save}>
			{saving ? 'Saving...' : 'Use this background'}
		</button>
	{/snippet}
</ModalShell>

<style>
	.theme-preview {
		position: relative;
		min-height: 20rem;
		overflow: hidden;
		border: 1px solid var(--border-default);
		border-radius: 8px;
		background: #05070d;
	}

	.theme-preview__ambient-full,
	.theme-preview__ghost,
	.theme-preview__wash {
		position: absolute;
		pointer-events: none;
	}

	.theme-preview__ambient-full {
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
			linear-gradient(180deg, rgba(5, 7, 13, 0.02), rgba(5, 7, 13, 0.58)), var(--preview-ambient);
		background-position: center;
		background-size: cover;
		filter: grayscale(85%) saturate(45%) contrast(110%) blur(1px);
		opacity: 0.74;
	}

	.theme-preview__ghost {
		top: 3rem;
		bottom: 0;
		width: 42%;
		background-image: var(--preview-ambient);
		background-repeat: no-repeat;
		background-position: center top;
		background-size: auto 18rem;
		filter: grayscale(100%) saturate(35%) contrast(110%) blur(1px);
		opacity: 0.42;
	}

	.theme-preview__ghost-left {
		left: -3rem;
		mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
		-webkit-mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
	}

	.theme-preview__ghost-right {
		right: -3rem;
		transform: scaleX(-1);
		mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
		-webkit-mask-image: linear-gradient(90deg, black 0%, black 58%, transparent 100%);
	}

	.theme-preview__wash {
		inset: 0;
		z-index: 1;
		background:
			radial-gradient(ellipse at 50% 4%, rgba(139, 92, 246, 0.08), transparent 42%),
			rgba(5, 7, 13, 0.1);
	}

	.theme-preview__meta {
		position: relative;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin: 1rem 1rem 0;
	}

	.theme-preview__meta img {
		height: 2.5rem;
		width: 2.5rem;
		border: 1px solid rgba(255, 255, 255, 0.16);
		border-radius: 6px;
		object-fit: cover;
	}

	.theme-preview__meta p {
		color: var(--text-default);
		font-size: 0.9rem;
		font-weight: 800;
	}

	.theme-preview__meta span {
		color: var(--text-muted);
		font-size: 0.75rem;
	}

	.theme-preview__hero,
	.theme-preview__panel {
		position: relative;
		z-index: 2;
		margin: 1rem;
		border: 1px solid rgba(255, 255, 255, 0.12);
		border-radius: 8px;
	}

	.theme-preview__hero {
		isolation: isolate;
		display: flex;
		min-height: 9.5rem;
		align-items: end;
		overflow: visible;
		padding: 1rem;
		background: #05070d;
	}

	.theme-preview__hero-art,
	.theme-preview__hero-edge-wash,
	.theme-preview__hero-fade {
		position: absolute;
		pointer-events: none;
	}

	.theme-preview__hero-art {
		top: 0;
		left: 50%;
		width: 100%;
		height: calc(100% + 4rem);
		transform: translateX(-50%);
		background-image: var(--preview-hero);
		background-repeat: no-repeat;
	}

	.theme-preview__hero-backdrop {
		z-index: -4;
		background-position: var(--preview-hero-position, center 36%);
		background-size: cover;
		filter: blur(8px) saturate(0.7) brightness(0.38);
		opacity: 0.12;
		transform: translateX(-50%) scale(1.08);
		mask-image: radial-gradient(
			ellipse 96% 80% at 50% 24%,
			rgba(0, 0, 0, 0.7) 0%,
			rgba(0, 0, 0, 0.38) 42%,
			rgba(0, 0, 0, 0.12) 64%,
			transparent 86%
		);
		-webkit-mask-image: radial-gradient(
			ellipse 96% 80% at 50% 24%,
			rgba(0, 0, 0, 0.7) 0%,
			rgba(0, 0, 0, 0.38) 42%,
			rgba(0, 0, 0, 0.12) 64%,
			transparent 86%
		);
	}

	.theme-preview__hero-focus {
		z-index: -3;
		background-position: center 26%;
		background-size: max(38rem, 108%) auto;
		filter: saturate(1.05) contrast(1.02);
		opacity: 0.96;
		mask-image: radial-gradient(
			ellipse 50% 62% at 50% 27%,
			black 0%,
			black 30%,
			rgba(0, 0, 0, 0.6) 44%,
			rgba(0, 0, 0, 0.22) 58%,
			transparent 74%
		);
		-webkit-mask-image: radial-gradient(
			ellipse 50% 62% at 50% 27%,
			black 0%,
			black 30%,
			rgba(0, 0, 0, 0.6) 44%,
			rgba(0, 0, 0, 0.22) 58%,
			transparent 74%
		);
	}

	.theme-preview--centered .theme-preview__hero-focus {
		background-position: center 25%;
		background-size: max(32rem, 92%) auto;
	}

	.theme-preview__hero-edge-wash {
		top: 0;
		left: 50%;
		z-index: -1;
		width: 100%;
		height: calc(100% + 2rem);
		transform: translateX(-50%);
		background:
			radial-gradient(
				ellipse 58% 50% at 50% 24%,
				rgba(5, 7, 13, 0) 0%,
				rgba(5, 7, 13, 0.04) 36%,
				rgba(5, 7, 13, 0.18) 64%,
				rgba(5, 7, 13, 0.32) 100%
			),
			linear-gradient(
				90deg,
				rgba(5, 7, 13, 0.48) 0%,
				rgba(5, 7, 13, 0.24) 10%,
				rgba(5, 7, 13, 0.08) 34%,
				rgba(5, 7, 13, 0.08) 66%,
				rgba(5, 7, 13, 0.24) 90%,
				rgba(5, 7, 13, 0.48) 100%
			),
			linear-gradient(
				180deg,
				rgba(5, 7, 13, 0.02) 0%,
				rgba(5, 7, 13, 0.06) 28%,
				rgba(5, 7, 13, 0.18) 78%,
				rgba(5, 7, 13, 0.24) 100%
			);
		mask-image: linear-gradient(180deg, black 0%, rgba(0, 0, 0, 0.78) 58%, transparent 100%);
		-webkit-mask-image: linear-gradient(
			180deg,
			black 0%,
			rgba(0, 0, 0, 0.78) 58%,
			transparent 100%
		);
	}

	.theme-preview__hero-fade {
		bottom: -2.25rem;
		left: 50%;
		z-index: -2;
		width: 100%;
		height: 4.5rem;
		transform: translateX(-50%);
		background:
			radial-gradient(
				ellipse 70% 55% at 50% 0%,
				rgba(5, 7, 13, 0) 0%,
				rgba(5, 7, 13, 0.18) 38%,
				rgba(5, 7, 13, 0.34) 68%,
				rgba(5, 7, 13, 0.42) 100%
			),
			linear-gradient(
				180deg,
				rgba(5, 7, 13, 0) 0%,
				rgba(5, 7, 13, 0.2) 54%,
				rgba(5, 7, 13, 0.34) 100%
			);
		mask-image: linear-gradient(180deg, black 0%, rgba(0, 0, 0, 0.7) 48%, transparent 100%);
		-webkit-mask-image: linear-gradient(180deg, black 0%, rgba(0, 0, 0, 0.7) 48%, transparent 100%);
	}

	.theme-preview__hero-copy {
		position: relative;
		z-index: 1;
	}

	.theme-preview__hero p {
		color: white;
		font-size: 1.1rem;
		font-weight: 800;
	}

	.theme-preview__hero span {
		color: var(--text-muted);
		font-size: 0.85rem;
	}

	.theme-preview__panel {
		height: 6.5rem;
		background: rgba(13, 17, 29, 0.78);
		backdrop-filter: blur(12px);
	}
</style>
