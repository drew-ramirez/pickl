<script lang="ts">
  import Notice from '$lib/components/system/Notice.svelte';

  const props = $props<{
    showLockedNotice: boolean;
    lockedAtLabel: string | null;
    showSignInNotice: boolean;
  }>();

  const showLockedNotice = $derived(props.showLockedNotice);
  const lockedAtLabel = $derived(props.lockedAtLabel);
  const showSignInNotice = $derived(props.showSignInNotice);
</script>

{#if showLockedNotice}
  <Notice tone="danger" role="status">
    Pick'Em submissions are locked
    {#if lockedAtLabel}
      <span> as of {lockedAtLabel}</span>
    {/if}
    .
  </Notice>
{/if}

{#if showSignInNotice}
  <Notice tone="warning" role="status">
    Sign in to participate in Pick'ems and submit your predictions!
  </Notice>
{/if}
