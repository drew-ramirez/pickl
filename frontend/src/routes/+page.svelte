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
	h1,
	h2,
	h3,
	p {
		margin: 0;
	}

	.landing-command-center {
		position: relative;
		isolation: isolate;
		min-width: 0;
		overflow: visible;
		--landing-ambient-image: url('/assets/riot/cdragon/assets/characters/amumu/skins/skin53/images/amumu_splash_uncentered_53.jpg');
	}

	.landing-command-center::before {
		position: absolute;
		top: -2rem;
		bottom: -4rem;
		left: 50%;
		width: 100vw;
		z-index: -2;
		background-image: var(--landing-ambient-image);
		background-position: 5% 66%;
		background-size: max(2100px, 118vw) auto;
		content: '';
		filter: grayscale(90%) saturate(100%) contrast(102%) brightness(0.94);
		transform: translateX(-50%) scaleX(-1);
	}

	.landing-command-center::after {
		position: absolute;
		top: -2rem;
		bottom: -4rem;
		left: 50%;
		width: 100vw;
		z-index: -1;
		background-image:
			linear-gradient(
				118deg,
				transparent 0%,
				transparent 42%,
				rgba(0, 0, 0, 0.46) 78%,
				rgba(0, 0, 0, 0.82) 100%
			),
			linear-gradient(
				180deg,
				rgba(0, 0, 0, 0) 42%,
				rgba(0, 0, 0, 0.4) 76%,
				rgba(0, 0, 0, 0.9) 100%
			),
			linear-gradient(
				90deg,
				rgba(5, 7, 13, 0.76) 0%,
				rgba(5, 7, 13, 0.5) 18%,
				rgba(5, 7, 13, 0.68) 48%,
				rgba(5, 7, 13, 0.84) 100%
			),
			linear-gradient(180deg, rgba(5, 7, 13, 0.38), rgba(0, 0, 0, 0.98) 76%),
			linear-gradient(rgba(205, 211, 248, 0.032) 1px, transparent 1px),
			linear-gradient(90deg, rgba(205, 211, 248, 0.02) 1px, transparent 1px);
		background-position: center, center, center, center, center, center;
		background-size:
			cover,
			cover,
			cover,
			cover,
			44px 44px,
			44px 44px;
		backdrop-filter: blur(0.75px);
		content: '';
		transform: translateX(-50%);
		opacity: 1;
	}

	.landing-hero-grid {
		position: relative;
		z-index: 1;
		display: grid;
		min-width: 0;
		gap: 1.25rem;
	}

	.identity-column {
		display: flex;
		min-width: 0;
		min-height: 22rem;
		flex-direction: column;
		justify-content: center;
		padding: 1rem 0 1.25rem;
	}

	.identity-title {
		display: grid;
		max-width: 48rem;
		color: var(--text-inverse);
		font-size: 3.05rem;
		font-weight: 950;
		line-height: 0.9;
		letter-spacing: 0;
	}

	.identity-title span {
		min-width: 0;
		overflow-wrap: normal;
	}

	.identity-title strong {
		color: var(--color-accent);
		font-weight: 950;
		text-shadow: 0 0 22px rgba(156, 106, 255, 0.34);
	}

	.identity-title em {
		color: #a4abc2;
		font-size: 0.48em;
		font-style: normal;
		font-weight: 850;
	}

	.title-league-line {
		white-space: nowrap;
	}

	.identity-copy {
		margin-top: 0.95rem;
		max-width: 31rem;
		color: var(--text-muted);
		font-size: 1rem;
		line-height: 1.55;
	}

	.hero-card-column {
		display: grid;
		min-width: 0;
		align-content: center;
		gap: 1rem;
	}

	.collection-row,
	.feature-row {
		min-width: 0;
	}

	.row-heading {
		display: flex;
		min-width: 0;
		align-items: end;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.75rem;
	}

	.section-kicker {
		color: var(--color-accent-soft);
		font-size: 0.72rem;
		font-weight: 850;
		line-height: 1;
		letter-spacing: 0;
		text-transform: uppercase;
	}

	.row-heading h2,
	.action-preview h2 {
		margin-top: 0.3rem;
		color: var(--text-inverse);
		font-size: 1.05rem;
		font-weight: 850;
		line-height: 1.2;
		letter-spacing: 0;
	}

	.collection-grid,
	.feature-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.8rem;
		min-width: 0;
	}

	@media (min-width: 640px) {
		.identity-title {
			font-size: 4.25rem;
		}

		.collection-grid,
		.feature-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 860px) {
		.identity-column {
			min-height: 25rem;
		}

		.identity-title {
			font-size: 5.35rem;
		}
	}

	@media (min-width: 1100px) {
		.landing-hero-grid {
			grid-template-columns: minmax(24rem, 0.78fr) minmax(0, 1.22fr);
			align-items: stretch;
			min-height: min(34.5rem, calc(100svh - 10rem));
		}

		.identity-column {
			min-height: 0;
			padding: 0.25rem 0 0;
		}

		.identity-title {
			font-size: 4.05rem;
			line-height: 0.91;
		}

		.collection-grid,
		.feature-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (min-width: 1280px) {
		.identity-title {
			font-size: 4.75rem;
			line-height: 0.9;
		}
	}

	@media (max-width: 520px) {
		.identity-column {
			min-height: 21rem;
			padding-top: 0.25rem;
		}

		.identity-title {
			font-size: 2.82rem;
			line-height: 0.92;
		}

		.row-heading {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.5rem;
		}
	}
</style>
