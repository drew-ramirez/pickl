<script lang="ts">
  import ModalShell from '$lib/components/system/ModalShell.svelte';
  import Notice from '$lib/components/system/Notice.svelte';

  const props = $props<{
    open: boolean;
    kind: 'unlinked' | 'import-failed';
    players: string[];
    collectionId: string;
    onClose: () => void;
    onConfirm?: () => void;
  }>();

  const title = $derived(
    props.kind === 'unlinked'
      ? 'Save match with unlinked players?'
      : 'Match saved, but some players weren’t added',
  );
  const description = $derived(
    props.kind === 'unlinked'
      ? 'These names don’t include a complete Riot ID and don’t match anyone in this collection.'
      : 'The match is safely in the collection.',
  );
  const membersUrl = $derived(
    `/${encodeURIComponent(props.collectionId)}/admin/members`,
  );
</script>

<ModalShell
  open={props.open}
  {title}
  {description}
  onClose={props.onClose}
  initialFocus={props.kind === 'unlinked' ? '[data-cancel]' : '[data-done]'}
>
  <div class="grid gap-4">
    <Notice tone="warning" role="status">
      {props.kind === 'unlinked'
        ? 'The match will still be saved, but these players’ stats may appear separately until you link them from Members.'
        : 'PickL couldn’t add these Riot accounts. You can add or link them later from Members.'}
    </Notice>

    <div>
      <p
        class="text-xs font-semibold tracking-wide text-[var(--text-subtle)] uppercase"
      >
        {props.kind === 'unlinked' ? 'Unlinked players' : 'Players not added'}
      </p>
      <ul class="mt-2 grid gap-2" aria-label="Affected players">
        {#each props.players as player (player)}
          <li
            class="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-black/20 px-3 py-2 text-sm font-medium text-[var(--text-default)]"
          >
            {player}
          </li>
        {/each}
      </ul>
    </div>
  </div>

  {#snippet actions()}
    {#if props.kind === 'unlinked'}
      <button
        type="button"
        class="ui-button ui-button--ghost"
        data-cancel
        onclick={props.onClose}
      >
        Go back
      </button>
      <button
        type="button"
        class="ui-button ui-button--success"
        onclick={() => props.onConfirm?.()}
      >
        Save match anyway
      </button>
    {:else}
      <a class="ui-button ui-button--ghost" href={membersUrl}>Review players</a>
      <button
        type="button"
        class="ui-button ui-button--success"
        data-done
        onclick={props.onClose}
      >
        Done
      </button>
    {/if}
  {/snippet}
</ModalShell>
