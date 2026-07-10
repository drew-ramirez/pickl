<script lang="ts">
  import type { Role } from '$lib/types/player';
  import { roleIconForRole } from '$lib/utils/draft-assets';

  const props = $props<{
    role: Role | string | null | undefined;
    label?: string;
    decorative?: boolean;
    class?: string;
  }>();

  const role = $derived(props.role);
  const decorative = $derived(props.decorative ?? true);
  const className = $derived(props.class ?? '');
  const icon = $derived(roleIconForRole(role));
  const label = $derived(props.label ?? `${role ?? 'Role'} icon`);
</script>

{#if icon}
  {#if decorative}
    <img
      class={`draft-role-icon ${className}`}
      src={icon}
      alt=""
      aria-hidden="true"
      draggable="false"
    />
  {:else}
    <img
      class={`draft-role-icon ${className}`}
      src={icon}
      alt={label}
      draggable="false"
    />
  {/if}
{:else if role}
  <span class={className}>{role}</span>
{/if}

<style>
  .draft-role-icon {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
  }
</style>
