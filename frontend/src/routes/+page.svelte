<script lang="ts">
	import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
	import type { CollectionTheme } from '$lib/types/collection-theme';
	import type { PageData } from './$types';

	type LandingCollection = {
		collectionId: string;
		name: string;
		collectionTheme?: CollectionTheme | null;
	};

	type CollectionSlot =
		| {
				kind: 'collection';
				collection: LandingCollection;
				imageStyle: string | null;
				hasImage: boolean;
		  }
		| {
				kind: 'empty';
				key: string;
		  }
		| {
				kind: 'create';
				key: string;
		  };

	type FeatureTone = 'info' | 'success' | 'warning';

	let { data }: { data: PageData } = $props();

	const MAX_REAL_COLLECTIONS = 2;
	const collections = $derived((data.collections ?? []) as LandingCollection[]);
	const visibleCollections = $derived(collections.slice(0, MAX_REAL_COLLECTIONS));
	const collectionSlots = $derived.by((): CollectionSlot[] => {
		const slots = visibleCollections.map((collection): CollectionSlot => {
			const imageStyle = getThemeImageStyle(collection.collectionTheme);
			return {
				kind: 'collection',
				collection,
				imageStyle,
				hasImage: Boolean(imageStyle)
			};
		});

		for (let index = slots.length; index < MAX_REAL_COLLECTIONS; index += 1) {
			slots.push({ kind: 'empty', key: `empty-${index}` });
		}

		slots.push({ kind: 'create', key: 'create-collection' });
		return slots;
	});

	const features: Array<{ title: string; description: string; tone: FeatureTone }> = [
		{
			title: "Tournament Pick'Ems",
			description: "Pick'Em templates that score themselves off match results.",
			tone: 'info'
		},
		{
			title: 'Control Every Stage',
			description:
				'Draftboards, bracket simulators, and match logistics in one collection workspace.',
			tone: 'success'
		},
		{
			title: 'Showcase Your Community',
			description:
				'Share collections populated with stats from your community inhouses and tournaments.',
			tone: 'warning'
		}
	];

	function escapeCssUrl(value: string): string {
		return value.replace(/["\\]/g, '\\$&');
	}

	function getThemeImageStyle(theme: CollectionTheme | null | undefined): string | null {
		const imageUrl = theme?.heroImageUrl ?? theme?.ambientImageUrl ?? null;
		if (!imageUrl) return null;

		const position = theme?.heroImageUrl
			? (theme.heroPosition ?? 'center 36%')
			: (theme?.ambientPosition ?? 'center');
		return `--collection-card-image: url("${escapeCssUrl(imageUrl)}"); --collection-card-position: ${position};`;
	}

	function slotKey(slot: CollectionSlot): string {
		if (slot.kind === 'collection') return `collection-${slot.collection.collectionId}`;
		return slot.key;
	}
</script>

<CollectionWorkspaceShell contentClass="space-y-0">
	<div class="landing-command-center">
		<section class="landing-hero-grid" aria-labelledby="landing-title">
			<div class="identity-column">
				<h1
					id="landing-title"
					class="identity-title"
					aria-label="Predictions Insights Collection Kit for League of Legends"
				>
					<span><strong>P</strong>redictions</span>
					<span><strong>I</strong>nsights</span>
					<span><strong>C</strong>ollection</span>
					<span><strong>K</strong>it <em>for</em></span>
					<span class="title-league-line"><strong>L</strong>eague <em>of Legends</em></span>
				</h1>
				<p class="identity-copy">
					Cultivate your community through inhouses, season-long leagues, tournament Pick'Ems,
					curated brackets, and draft tools.
				</p>
			</div>

			<div class="hero-card-column">
				<section id="collections" class="collection-row" aria-labelledby="collections-title">
					<div class="row-heading">
						<div>
							<p class="section-kicker">Public Collections</p>
							<h2 id="collections-title">Open a collection's dashboard</h2>
						</div>
					</div>

					<div class="collection-grid">
						{#each collectionSlots as slot (slotKey(slot))}
							{#if slot.kind === 'collection'}
								<a
									class={`collection-card collection-card--collection ${
										slot.hasImage ? 'collection-card--image' : ''
									}`}
									href={`/${slot.collection.collectionId}/dashboard`}
									style={slot.imageStyle ?? undefined}
									aria-label={`Open dashboard for ${slot.collection.name}`}
								>
									<span class="collection-card__badge">{slot.collection.collectionId}</span>
									<span class="collection-card__body">
										<h3>{slot.collection.name}</h3>
										<span class="collection-card__action">Open dashboard</span>
									</span>
								</a>
							{:else if slot.kind === 'empty'}
								<article class="collection-card collection-card--empty">
									<span class="collection-card__badge">Slot open</span>
									<span class="collection-card__body">
										<h3>No collection published</h3>
										<p>Published community workspaces will appear here.</p>
									</span>
								</article>
							{:else}
								<article class="collection-card collection-card--create">
									<span class="collection-card__badge">Create</span>
									<span class="collection-card__body">
										<h3>Start a new collection</h3>
										<button class="placeholder-action" type="button" disabled>Coming soon</button>
									</span>
								</article>
							{/if}
						{/each}
					</div>
				</section>

				<section class="feature-row" aria-label="PickL features">
					<div class="feature-grid">
						{#each features as feature}
							<article class={`feature-card feature-card--${feature.tone}`}>
								<span class="feature-card__accent" aria-hidden="true"></span>
								<h3>{feature.title}</h3>
								<p>{feature.description}</p>
							</article>
						{/each}
					</div>
				</section>
			</div>
		</section>

		<section class="action-preview" aria-labelledby="action-preview-title">
			<div class="action-preview__copy">
				<p class="section-kicker">Product Preview</p>
				<h2 id="action-preview-title">See PickL in action</h2>
				<p>Dashboard showcase placeholder while the final sample workspace is prepared.</p>
			</div>
			<div class="preview-board" aria-hidden="true">
				<div class="preview-main">
					<span class="preview-bar preview-bar--wide"></span>
					<span class="preview-bar"></span>
					<span class="preview-track">
						<span></span>
					</span>
					<span class="preview-track preview-track--info">
						<span></span>
					</span>
					<span class="preview-track preview-track--success">
						<span></span>
					</span>
				</div>
				<div class="preview-side">
					<span></span>
					<span></span>
					<span></span>
				</div>
			</div>
		</section>
	</div>
</CollectionWorkspaceShell>

<style>
	.landing-command-center {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.command-stage {
		display: grid;
		gap: 1.25rem;
		align-items: stretch;
	}

	.hero-copy {
		position: relative;
		display: flex;
		min-height: 22rem;
		flex-direction: column;
		justify-content: center;
		overflow: hidden;
		border-radius: var(--radius-lg);
		padding: clamp(2rem, 7vw, 4.75rem) 0;
	}

	.hero-copy::before {
		position: absolute;
		inset: 5% -10% 0 34%;
		z-index: 0;
		border-radius: 999px;
		background:
			radial-gradient(
				circle at 24% 42%,
				color-mix(in srgb, var(--color-accent) 28%, transparent),
				transparent 34%
			),
			radial-gradient(
				circle at 72% 60%,
				color-mix(in srgb, var(--color-info) 18%, transparent),
				transparent 36%
			),
			linear-gradient(135deg, transparent, color-mix(in srgb, var(--color-success) 8%, transparent));
		content: '';
		filter: blur(18px);
		opacity: 0.72;
		pointer-events: none;
	}

	.hero-copy::after {
		position: absolute;
		inset: auto 0 0;
		z-index: 0;
		height: 1px;
		background: linear-gradient(90deg, var(--color-accent), var(--color-info), transparent);
		content: '';
		opacity: 0.6;
	}

	.hero-copy > * {
		position: relative;
		z-index: 1;
		max-width: 43rem;
	}

	.section-kicker {
		margin: 0;
		color: var(--color-accent);
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0;
	}

	h1,
	h2,
	h3,
	p {
		margin: 0;
	}

	h1 {
		margin-top: 0.45rem;
		display: grid;
		max-width: 12.8ch;
		color: var(--text-inverse);
		font-size: clamp(2.35rem, 6.25vw, 5.25rem);
		font-weight: 900;
		line-height: 0.92;
		letter-spacing: 0;
	}

	h1 strong {
		color: var(--color-accent);
		font-weight: 900;
		text-shadow: 0 0 18px color-mix(in srgb, var(--color-accent) 34%, transparent);
	}

	h1 em {
		color: var(--text-muted);
		font-size: 0.62em;
		font-style: normal;
		font-weight: 850;
	}

	.title-league-line {
		white-space: nowrap;
	}

	.title-league-line em {
		font-size: 0.48em;
	}

	.hero-description {
		margin-top: 1.2rem;
		max-width: 38rem;
		color: var(--text-muted);
		font-size: clamp(1rem, 2.1vw, 1.18rem);
		line-height: 1.55;
	}

	.collection-dock {
		display: flex;
		align-self: stretch;
		min-width: 0;
		min-height: 0;
		flex-direction: column;
		gap: 0.9rem;
	}

	.collection-dock__header,
	.feature-band {
		border-block: 1px solid var(--border-default);
	}

	.collection-dock__header {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.85rem;
	}

	.collection-dock__header h2,
	.feature-band__intro h2 {
		margin-top: 0.15rem;
		color: var(--text-inverse);
		font-size: 1.15rem;
		font-weight: 800;
		line-height: 1.15;
		letter-spacing: 0;
	}

	.collection-count,
	.collection-chip {
		display: inline-flex;
		max-width: 100%;
		align-items: center;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md);
		background: color-mix(in srgb, var(--surface-accent-muted) 82%, transparent);
		color: var(--color-accent-soft);
		font-size: 0.72rem;
		font-weight: 800;
		line-height: 1;
	}

	.collection-count {
		padding: 0.38rem 0.5rem;
		white-space: nowrap;
	}

	.collection-viewport {
		flex: 1 1 auto;
		min-height: 18rem;
		max-height: 34rem;
		overflow-x: hidden;
		overflow-y: auto;
		padding-right: 0.35rem;
		scrollbar-color: color-mix(in srgb, var(--color-accent) 48%, transparent) transparent;
		scrollbar-gutter: stable;
	}

	.collection-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
		gap: 0.9rem;
	}

	.collection-tile {
		position: relative;
		display: flex;
		min-height: 10rem;
		min-width: 0;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid var(--border-default);
		border-radius: var(--radius-lg);
		background:
			radial-gradient(
				circle at 12% 0,
				color-mix(in srgb, var(--color-accent) 16%, transparent),
				transparent 38%
			),
			linear-gradient(
				180deg,
				color-mix(in srgb, var(--surface-panel-strong) 82%, transparent),
				var(--surface-panel)
			);
		padding: 1.05rem;
		color: var(--text-default);
		box-shadow: var(--shadow-panel);
		transition:
			transform 150ms ease,
			border-color 150ms ease,
			box-shadow 150ms ease,
			background-color 150ms ease;
	}

	.collection-tile::before {
		position: absolute;
		inset: 0;
		background:
			linear-gradient(90deg, var(--color-accent), var(--color-info), var(--color-warning)) top /
				100% 2px no-repeat,
			linear-gradient(
				135deg,
				color-mix(in srgb, var(--color-accent) 10%, transparent),
				transparent 42%
			);
		content: '';
		opacity: 0.55;
		pointer-events: none;
	}

	.collection-tile > * {
		position: relative;
		z-index: 1;
	}

	.collection-tile:hover {
		transform: translateY(-3px);
		border-color: color-mix(in srgb, var(--color-accent) 64%, transparent);
		box-shadow:
			0 18px 34px rgba(0, 0, 0, 0.28),
			0 0 22px color-mix(in srgb, var(--color-accent) 18%, transparent),
			inset 0 1px 0 rgba(255, 255, 255, 0.04);
	}

	.collection-tile h3 {
		color: var(--text-inverse);
		font-size: 1.2rem;
		font-weight: 850;
		line-height: 1.15;
		letter-spacing: 0;
		overflow-wrap: anywhere;
	}

	.collection-chip {
		align-self: flex-start;
		margin-top: 0.65rem;
		padding: 0.36rem 0.48rem;
		font-family:
			ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New',
			monospace;
		overflow-wrap: anywhere;
	}

	.tile-action {
		margin-top: auto;
		display: inline-flex;
		width: fit-content;
		align-items: center;
		gap: 0.45rem;
		border-radius: var(--radius-md);
		background: var(--color-accent);
		padding: 0.58rem 0.7rem;
		color: #000000;
		font-size: 0.82rem;
		font-weight: 900;
		line-height: 1;
		box-shadow: var(--shadow-accent);
	}

	.tile-action__icon {
		height: 1rem;
		width: 1rem;
		flex: 0 0 auto;
	}

	.empty-collection {
		display: grid;
		min-height: 14.5rem;
		place-items: center;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-lg);
		background:
			radial-gradient(
				circle at top,
				color-mix(in srgb, var(--color-accent) 13%, transparent),
				transparent 42%
			),
			linear-gradient(
				180deg,
				color-mix(in srgb, var(--surface-panel-strong) 65%, transparent),
				var(--surface-panel)
			);
		padding: 1.5rem;
		text-align: center;
	}

	.empty-collection__title {
		color: var(--text-inverse);
		font-size: 1rem;
		font-weight: 850;
	}

	.empty-collection__body {
		margin-top: 0.45rem;
		color: var(--text-muted);
		font-size: 0.9rem;
		line-height: 1.45;
	}

	.create-collection-placeholder {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 1rem;
		margin-top: auto;
		border: 1px solid var(--border-default);
		border-radius: var(--radius-lg);
		background:
			linear-gradient(
				135deg,
				color-mix(in srgb, var(--color-info) 12%, transparent),
				transparent 36%
			),
			color-mix(in srgb, var(--surface-panel-strong) 78%, transparent);
		padding: 1rem;
	}

	.create-collection-placeholder h3 {
		margin-top: 0.15rem;
		color: var(--text-inverse);
		font-size: 1rem;
		font-weight: 850;
		line-height: 1.2;
		letter-spacing: 0;
	}

	.create-collection-placeholder p:not(.section-kicker) {
		margin-top: 0.4rem;
		color: var(--text-muted);
		font-size: 0.86rem;
		line-height: 1.45;
	}

	.placeholder-action {
		min-height: 2.25rem;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md);
		background: color-mix(in srgb, var(--surface-panel-muted) 78%, transparent);
		padding: 0.55rem 0.75rem;
		color: var(--text-muted);
		font-size: 0.8rem;
		font-weight: 850;
		line-height: 1;
		white-space: nowrap;
		cursor: not-allowed;
	}

	.feature-band {
		display: grid;
		gap: 1rem;
		background:
			linear-gradient(
				90deg,
				color-mix(in srgb, var(--surface-panel-muted) 72%, transparent),
				transparent
			),
			color-mix(in srgb, var(--surface-panel) 50%, transparent);
		padding: 1rem 0;
	}

	.feature-grid {
		display: grid;
		gap: 0;
	}

	.feature-card {
		position: relative;
		padding: 0.85rem 0;
	}

	.feature-card::before {
		display: block;
		height: 2px;
		width: 2.75rem;
		margin-bottom: 0.7rem;
		border-radius: 999px;
		background: var(--feature-accent, var(--color-accent));
		box-shadow: 0 0 14px color-mix(in srgb, var(--feature-accent, var(--color-accent)) 28%, transparent);
		content: '';
	}

	.feature-card + .feature-card {
		border-top: 1px solid var(--border-default);
	}

	.feature-card--info {
		--feature-accent: var(--color-info);
	}

	.feature-card--success {
		--feature-accent: var(--color-success);
	}

	.feature-card--warning {
		--feature-accent: var(--color-warning);
	}

	.feature-card h3 {
		color: var(--text-inverse);
		font-size: 0.95rem;
		font-weight: 850;
		line-height: 1.2;
		letter-spacing: 0;
	}

	.feature-card p {
		margin-top: 0.35rem;
		color: var(--text-muted);
		font-size: 0.86rem;
		line-height: 1.45;
	}

	@media (min-width: 768px) {
		.landing-command-center {
			gap: 1.5rem;
		}

		.hero-copy {
			min-height: 26rem;
			padding-block: 4rem;
		}

		.feature-band {
			grid-template-columns: 0.8fr 1.8fr;
			align-items: center;
			padding-block: 1.15rem;
		}

		.feature-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.feature-card {
			padding: 0.25rem 1rem;
		}

		.feature-card + .feature-card {
			border-top: 0;
			border-left: 1px solid var(--border-default);
		}
	}

	@media (min-width: 1024px) {
		.command-stage {
			grid-template-columns: minmax(0, 0.85fr) minmax(28rem, 1.15fr);
			min-height: min(44rem, calc(100vh - 9rem));
		}

		.hero-copy {
			min-height: auto;
			padding-block: 2.5rem;
		}

		.collection-dock {
			height: 100%;
			justify-content: flex-start;
			padding-block: 2.5rem;
		}

		.collection-viewport {
			min-height: 0;
			max-height: none;
		}
	}

	@media (max-width: 480px) {
		h1 {
			font-size: clamp(2.4rem, 14vw, 3.55rem);
		}

		.hero-copy {
			min-height: 20rem;
			padding-block: 2.25rem;
		}

		.collection-dock__header {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.6rem;
		}

		.create-collection-placeholder {
			grid-template-columns: 1fr;
		}

		.collection-viewport {
			max-height: 24rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.collection-tile {
			transition: none;
		}

		.collection-tile:hover {
			transform: none;
		}
	}
</style>
