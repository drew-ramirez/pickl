<script lang="ts">
  import SettingsCog from '$lib/components/icons/SettingsCog.svelte';
  import ScopeDropdown from '$lib/components/layout/ScopeDropdown.svelte';
  import type {
    PickemsToolbarMeta,
    ScopeItem,
  } from './workspace-shell-helpers';

  const props = $props<{
    scopeItems: ScopeItem[];
    currentScope: string;
    pickemsMeta: PickemsToolbarMeta | null;
    canManagePickems: boolean;
    onChooseScope: (value: string) => void;
    onOpenPickemsSettings: () => void;
  }>();

  const scopeItems = $derived(props.scopeItems ?? []);
  const currentScope = $derived(props.currentScope);
  const pickemsMeta = $derived(props.pickemsMeta);
  const canManagePickems = $derived(props.canManagePickems);
  const onChooseScope = $derived(props.onChooseScope);
  const onOpenPickemsSettings = $derived(props.onOpenPickemsSettings);
</script>

<div class="flex min-w-0 flex-wrap items-center justify-end gap-2">
  <span class="text-sm font-medium text-[var(--text-muted)]">Category</span>
  <ScopeDropdown
    label="Category"
    items={scopeItems}
    value={currentScope}
    buttonClass="border-[var(--border-strong)] text-[var(--text-default)]"
    menuClass="border-[var(--border-default)] [&_div]:normal-case [&_div]:font-semibold [&_div]:text-[var(--text-subtle)] [&_button]:text-[var(--text-default)]"
    on:select={({ detail }) => onChooseScope(detail.value)}
  />

  {#if pickemsMeta && canManagePickems}
    <button
      type="button"
      class="ui-button gap-2"
      aria-label="Pick'Ems settings"
      onclick={() => {
        if (pickemsMeta?.tournamentId) {
          onOpenPickemsSettings();
        }
      }}
      disabled={!pickemsMeta?.tournamentId}
    >
      <SettingsCog class="h-3.5 w-3.5" />
      Settings
    </button>
  {/if}
</div>
