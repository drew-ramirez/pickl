<script lang="ts">
  import type { Role } from '$lib/types/player';
  import MemberRegistryRow from './MemberRegistryRow.svelte';
  import MembersRegistryHeader from './MembersRegistryHeader.svelte';
  import {
    defaultDiscordGrantForm,
    defaultLinkForm,
    type CollectionRole,
    type DiscordGrantForm,
    type LinkForm,
    type PersonRow,
    type PreferencePatch,
  } from '../member-helpers';

  const p = $props<{
    people: PersonRow[];
    viewerRole: CollectionRole;
    canManageAccessRoles: boolean;
    canManagePlayerRegistry: boolean;
    savingKey: string | null;
    rowErrors: Record<string, string>;
    rowMessages: Record<string, string>;
    linkForms: Record<string, LinkForm>;
    discordForms: Record<string, DiscordGrantForm>;
    onLinkFormChange: (row: PersonRow, patch: Partial<LinkForm>) => void;
    onDiscordFormChange: (
      row: PersonRow,
      patch: Partial<DiscordGrantForm>,
    ) => void;
    onSetAccessRole: (row: PersonRow, role: CollectionRole) => void;
    onGrantDiscordAccess: (row: PersonRow) => void;
    onUpdatePreference: (row: PersonRow, patch: PreferencePatch) => void;
    onTogglePlayerRole: (row: PersonRow, role: Role) => void;
    onLinkPerson: (row: PersonRow) => void;
    onSyncPlayer: (row: PersonRow) => void;
  }>();
</script>

<section class="members-page" aria-label="Collection members">
  <h1 class="sr-only">Members</h1>

  <section class="member-registry" aria-label="Collection people registry">
    <MembersRegistryHeader />

    {#if p.people.length === 0}
      <div class="member-empty">No members or player names found.</div>
    {:else}
      <div class="member-list">
        {#each p.people as row (row.key)}
          <MemberRegistryRow
            {row}
            viewerRole={p.viewerRole}
            canManageAccessRoles={p.canManageAccessRoles}
            canManagePlayerRegistry={p.canManagePlayerRegistry}
            savingKey={p.savingKey}
            errorMessage={p.rowErrors[row.key] ?? ''}
            successMessage={p.rowMessages[row.key] ?? ''}
            linkForm={p.linkForms[row.key] ?? defaultLinkForm()}
            discordForm={p.discordForms[row.key] ??
              defaultDiscordGrantForm(row)}
            onLinkFormChange={(patch) => p.onLinkFormChange(row, patch)}
            onDiscordFormChange={(patch) => p.onDiscordFormChange(row, patch)}
            onSetAccessRole={(role) => p.onSetAccessRole(row, role)}
            onGrantDiscordAccess={() => p.onGrantDiscordAccess(row)}
            onUpdatePreference={(patch) => p.onUpdatePreference(row, patch)}
            onTogglePlayerRole={(role) => p.onTogglePlayerRole(row, role)}
            onLinkPerson={() => p.onLinkPerson(row)}
            onSyncPlayer={() => p.onSyncPlayer(row)}
          />
        {/each}
      </div>
    {/if}
  </section>
</section>

<style>
  .members-page,
  .member-list {
    display: grid;
  }

  .members-page {
    gap: 1rem;
  }

  .member-registry {
    overflow: hidden;
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    background:
      var(--gradient-card),
      color-mix(in srgb, var(--surface-panel) 78%, transparent);
    box-shadow: var(--shadow-panel);
  }

  .member-empty {
    padding: 2.5rem 1rem;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.9rem;
    font-weight: 750;
  }

  @media (max-width: 1380px) {
    .member-registry {
      overflow-x: auto;
    }
  }

  @media (max-width: 760px) {
    .member-registry {
      overflow: visible;
    }
  }
</style>
