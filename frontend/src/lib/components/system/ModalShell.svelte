<script lang="ts">
	import type { Snippet } from 'svelte';

	const props = $props<{
		open: boolean;
		title: string;
		description?: string | null;
		onClose: () => void;
		children?: Snippet;
		actions?: Snippet;
		class?: string;
	}>();

	const open = $derived(props.open);
	const title = $derived(props.title);
	const description = $derived(props.description ?? '');
	const onClose = $derived(props.onClose);
	const children = $derived(props.children);
	const actions = $derived(props.actions);
	const className = $derived(props.class ?? 'max-w-lg');

	function handleBackdropClick(event: MouseEvent) {
		if (event.target === event.currentTarget) onClose();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			onClose();
		}
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-[2000] flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
		role="presentation"
		tabindex="-1"
		onclick={handleBackdropClick}
		onkeydown={handleKeydown}
	>
		<div
			class={`w-full rounded-[8px] border border-[rgba(185,185,185,0.2)] bg-[var(--surface-card)] bg-gradient-to-b from-white/[0.045] to-[rgba(20,20,20,0.04)] shadow-[0_24px_80px_rgba(0,0,0,0.55)] ${className}`}
			role="dialog"
			aria-modal="true"
			aria-labelledby="modal-title"
		>
			<header
				class="section-header flex items-start justify-between gap-4 border-b border-[var(--border-default)] px-5 py-4"
			>
				<div>
					<h2 id="modal-title" class="text-lg font-semibold text-[var(--color-accent)]">
						{title}
					</h2>
					{#if description}
						<p class="mt-1 text-sm text-[var(--text-muted)]">{description}</p>
					{/if}
				</div>
				<button
					type="button"
					class="ui-button ui-button--ghost h-8 min-h-0 w-8 p-0"
					onclick={onClose}
					aria-label="Close"
				>
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
						<path
							d="M6 6L18 18M18 6L6 18"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
						/>
					</svg>
				</button>
			</header>

			<div class="min-h-0 overflow-auto px-5 py-5">
				{@render children?.()}
			</div>

			{#if actions}
				<footer
					class="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-default)] bg-black/25 px-5 py-4"
				>
					{@render actions()}
				</footer>
			{/if}
		</div>
	</div>
{/if}
