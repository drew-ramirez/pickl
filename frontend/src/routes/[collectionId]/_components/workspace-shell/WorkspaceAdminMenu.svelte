<script lang="ts">
	import type { WorkspaceAdminItem } from './workspace-shell-helpers';

	const props = $props<{
		items: WorkspaceAdminItem[];
		active: boolean;
		enabled?: boolean;
		menuId?: string;
	}>();

	const items = $derived(props.items ?? []);
	const active = $derived(props.active);
	const enabled = $derived(props.enabled ?? items.length > 0);
	const menuId = $derived(props.menuId ?? 'workspace-admin-menu');

	let open = $state(false);

	function closeMenu() {
		open = false;
	}

	function toggleMenu(event: MouseEvent) {
		event.stopPropagation();
		open = !open;
	}

	function onButtonKey(event: KeyboardEvent) {
		if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			open = true;
		} else if (event.key === 'Escape') {
			event.preventDefault();
			closeMenu();
		}
	}

	function onMenuKey(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			closeMenu();
		}
	}
</script>

<svelte:window
	onclick={closeMenu}
	onkeydown={(event) => {
		if (event.key === 'Escape') closeMenu();
	}}
/>

{#if enabled}
	<div class="relative -mb-px">
		<button
			type="button"
			class={`inline-flex min-h-10 items-center gap-1 border-b-2 px-0.5 py-2 text-sm transition ${
				active || open
					? 'border-[var(--color-accent)] font-semibold text-[var(--text-default)]'
					: 'border-transparent text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-default)]'
			}`}
			aria-haspopup="menu"
			aria-expanded={open}
			aria-controls={menuId}
			onclick={toggleMenu}
			onkeydown={onButtonKey}
		>
			Admin
			<span aria-hidden="true" class="text-[10px]">v</span>
		</button>

		{#if open}
			<div
				id={menuId}
				role="menu"
				tabindex="-1"
				class="surface-card absolute right-0 z-[2100] mt-2 w-56 p-2 shadow-xl"
				onclick={(event) => event.stopPropagation()}
				onkeydown={onMenuKey}
			>
				{#each items as item}
					<a
						role="menuitem"
						href={item.href}
						class="block rounded-[5px] px-3 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-panel-muted)] hover:text-[var(--text-default)]"
						onclick={closeMenu}
					>
						{item.label}
					</a>
				{/each}
			</div>
		{/if}
	</div>
{/if}
