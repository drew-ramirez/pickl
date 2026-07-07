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
