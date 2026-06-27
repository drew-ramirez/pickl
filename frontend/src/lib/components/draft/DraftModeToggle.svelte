<script lang="ts">
	import type { DraftMode } from '$lib/utils/inhouse-draft';

	const props = $props<{
		activeMode: DraftMode;
		onChange: (mode: DraftMode) => void;
		class?: string;
	}>();

	const activeMode = $derived(props.activeMode);
	const onChange = $derived(props.onChange);
	const className = $derived(props.class ?? '');
</script>

<div class={`draft-mode-toggle ${className}`} role="group" aria-label="Draft mode">
	<span class="draft-mode-toggle__label">Mode</span>
	<button
		type="button"
		class:active={activeMode === 'tournament'}
		aria-pressed={activeMode === 'tournament'}
		onclick={() => onChange('tournament')}
	>
		Tournament
	</button>
	<button
		type="button"
		class:active={activeMode === 'inhouse'}
		aria-pressed={activeMode === 'inhouse'}
		onclick={() => onChange('inhouse')}
	>
		Inhouse
	</button>
</div>

<style>
	.draft-mode-toggle {
		display: grid;
		grid-template-columns: auto 7.25rem 6.1rem;
		align-items: center;
		gap: 0.2rem;
		width: max-content;
		max-width: 100%;
		border: 1px solid rgba(156, 106, 255, 0.28);
		border-radius: var(--radius-md);
		background: rgba(10, 8, 17, 0.66);
		padding: 0.22rem;
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.045),
			0 8px 20px rgba(0, 0, 0, 0.14);
	}

	.draft-mode-toggle__label {
		padding-inline: 0.5rem 0.65rem;
		color: var(--text-muted);
		font-size: 0.68rem;
		font-weight: 900;
		line-height: 1;
		text-transform: uppercase;
	}

	.draft-mode-toggle button {
		display: inline-flex;
		min-width: 0;
		height: 1.95rem;
		align-items: center;
		justify-content: center;
		border: 1px solid transparent;
		border-radius: calc(var(--radius-md) - 2px);
		background: rgba(255, 255, 255, 0.04);
		padding: 0 0.65rem;
		color: rgba(232, 238, 247, 0.68);
		font-size: 0.82rem;
		font-weight: 900;
		line-height: 1;
		white-space: nowrap;
		transition:
			background-color 150ms ease,
			border-color 150ms ease,
			color 150ms ease,
			box-shadow 150ms ease;
	}

	.draft-mode-toggle button:hover {
		border-color: rgba(156, 106, 255, 0.38);
		background: rgba(156, 106, 255, 0.09);
		color: var(--text-inverse);
	}

	.draft-mode-toggle button.active {
		border-color: rgba(156, 106, 255, 0.62);
		background: rgba(156, 106, 255, 0.2);
		color: #f6f0ff;
		box-shadow:
			0 0 16px rgba(156, 106, 255, 0.2),
			inset 0 1px 0 rgba(255, 255, 255, 0.08);
	}

	@media (max-width: 640px) {
		.draft-mode-toggle {
			grid-template-columns: minmax(3.2rem, auto) repeat(2, minmax(0, 1fr));
			width: 100%;
		}

		.draft-mode-toggle button {
			padding: 0 0.55rem;
			font-size: 0.78rem;
		}
	}
</style>
